// Codex PostToolUse adapter for hooks/blocked-fetch.ts. Codex reports every shell call as tool
// "Bash" with tool_input.command and the command's combined output as a string tool_response, and
// its matchers cannot pick out curl or wget the way Claude Code's `if` rules do. This picks the
// fetch program, reshapes the event the way the Claude Code hook reads it, and relays its output.
import path from "node:path";

type CodexEvent = { hook_event_name?: unknown; tool_name?: unknown; tool_input?: { command?: unknown }; tool_response?: unknown };

const HOOK = path.join(import.meta.dir, "..", "..", "hooks", "blocked-fetch.ts");
// In blocked-fetch.ts's PROGRAMS order, which decides which program a combined command belongs to.
const PROGRAMS: [string, RegExp][] = [
  ["curl", /\bcurl\b/i],
  ["wget", /\bwget\b/i],
  ["iwr", /\b(iwr|Invoke-WebRequest)\b/i],
  ["irm", /\b(irm|Invoke-RestMethod)\b/i],
];

export function claudeEvent(input: CodexEvent, platform: NodeJS.Platform): Record<string, unknown> | undefined {
  if (input.hook_event_name !== "PostToolUse" || input.tool_name !== "Bash") return undefined;
  const command = input.tool_input?.command;
  if (typeof command !== "string") return undefined;
  const output = typeof input.tool_response === "string" ? input.tool_response : JSON.stringify(input.tool_response ?? "");
  return {
    hook_event_name: "PostToolUse",
    // Codex runs Windows commands in PowerShell.
    tool_name: platform === "win32" ? "PowerShell" : "Bash",
    tool_input: { command },
    // Codex merges stderr into the output, and the hook trusts error wording only in stderr.
    tool_response: { stdout: output, stderr: "" },
  };
}

export function candidatePrograms(command: string): string[] {
  return PROGRAMS.filter(([, pattern]) => pattern.test(command)).map(([name]) => name);
}

if (import.meta.main) {
  try {
    const event = claudeEvent(JSON.parse(await Bun.stdin.text()) as CodexEvent, process.platform);
    if (event) {
      const stdin = new TextEncoder().encode(JSON.stringify(event));
      for (const program of candidatePrograms(String((event.tool_input as { command: string }).command))) {
        const result = Bun.spawnSync([process.execPath, "--no-env-file", HOOK, program], { stdin, stdout: "pipe", stderr: "ignore", timeout: 10_000 });
        const out = result.stdout.toString().trim();
        if (out) {
          console.log(out);
          break;
        }
      }
    }
  } catch {
    // A malformed event must never surface a hook error on every shell call.
  }
}
