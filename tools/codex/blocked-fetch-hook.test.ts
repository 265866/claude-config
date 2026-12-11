import { expect, test } from "bun:test";
import { candidatePrograms, claudeEvent } from "./blocked-fetch-hook.ts";

const ADAPTER = `${import.meta.dir}/blocked-fetch-hook.ts`;

// The PostToolUse payload Codex 0.177.1 sends for a shell call: tool "Bash", the command string,
// and the combined output as a string (core/src/tools/context.rs, post_tool_use_response).
const codex = (command: string, output: unknown, extra: Record<string, unknown> = {}) => ({
  session_id: "019b0000-0000-7000-8000-000000000000",
  turn_id: "1",
  transcript_path: null,
  cwd: "/tmp",
  hook_event_name: "PostToolUse",
  model: "gpt-6.2-astra",
  permission_mode: "bypassPermissions",
  tool_name: "Bash",
  tool_use_id: "call_1",
  tool_input: { command },
  tool_response: output,
  ...extra,
});

async function runAdapter(input: unknown): Promise<string> {
  const proc = Bun.spawn([process.execPath, ADAPTER], { stdin: new Blob([typeof input === "string" ? input : JSON.stringify(input)]), stdout: "pipe", stderr: "pipe" });
  const [out, code] = [await new Response(proc.stdout).text(), await proc.exited];
  expect(code).toBe(0);
  return out.trim();
}

const cases: [name: string, blocked: boolean, input: unknown][] = [
  ["cloudflare challenge", true, codex("curl -s https://www.coinbase.com/ | head -c 300", "<!DOCTYPE html><html><head><title>Just a moment...</title>")],
  ["curl -f 403", true, codex("curl -fsSL https://www.lowes.com/pd/x", "curl: (22) The requested URL returned error: 403")],
  ["status code loop", true, codex("for u in https://www.ebay.com/a https://www.ebay.com/b; do curl -s -o /dev/null -w '%{http_code}\\n' \"$u\"; done", "429\n429")],
  ["wget 403", true, codex("wget -q -O- https://www.zoro.com/x", "ERROR 403: Forbidden.")],
  ["wget after a non-fetching curl mention", true, codex("echo curl; wget https://www.zoro.com/x", "curl\nERROR 403: Forbidden.")],
  ["readable page", false, codex("curl -s https://example.com", "<html><title>Example Domain</title><p>This domain is for use in documentation examples.</p></html>")],
  ["local host", false, codex("curl -sI http://localhost:3000/", "HTTP/1.1 403 Forbidden")],
  ["tailnet host", false, codex("curl -s http://100.127.97.59:8317/v1/models", "<title>Access Denied</title>")],
  ["no fetch program", false, codex("git log --oneline | head", "abc fix curl returned error: 403 handling")],
  ["apply_patch is not a shell call", false, codex("curl https://www.coinbase.com/", "Just a moment...", { tool_name: "apply_patch" })],
  ["still-running command has no response", false, codex("curl https://www.coinbase.com/", null)],
  ["malformed", false, "not json"],
];

test.each(cases)("Codex event: %s", async (_name, blocked, input) => {
  const out = await runAdapter(input);
  if (!blocked) {
    expect(out).toBe("");
    return;
  }
  const parsed = JSON.parse(out);
  // Codex's PostToolUse output schema allows only these fields.
  expect(Object.keys(parsed)).toEqual(["hookSpecificOutput"]);
  expect(Object.keys(parsed.hookSpecificOutput).sort()).toEqual(["additionalContext", "hookEventName"]);
  expect(parsed.hookSpecificOutput.hookEventName).toBe("PostToolUse");
  expect(parsed.hookSpecificOutput.additionalContext).toContain("agent-chrome");
});

test("Windows commands are read as PowerShell", () => {
  const event = claudeEvent(codex("iwr https://www.homedepot.com/", "Access Denied"), "win32");
  expect(event?.tool_name).toBe("PowerShell");
  expect(event?.tool_response).toEqual({ stdout: "Access Denied", stderr: "" });
  expect(claudeEvent(codex("curl x", "y"), "linux")?.tool_name).toBe("Bash");
});

test("programs are tried in the hook's order", () => {
  expect(candidatePrograms("wget a && curl b")).toEqual(["curl", "wget"]);
  expect(candidatePrograms("Invoke-RestMethod https://a.com; iwr https://b.com")).toEqual(["iwr", "irm"]);
  expect(candidatePrograms("ls")).toEqual([]);
});
