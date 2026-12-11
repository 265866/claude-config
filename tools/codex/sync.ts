// Makes this Claude Code profile drive OpenAI Codex CLI: generates ~/.codex/AGENTS.md, custom
// agents, hooks.json, and the managed keys of config.toml, and links the skills into ~/.agents/skills.
// Usage: bun ~/.claude/tools/codex/sync.ts [--dry-run]
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const here = import.meta.dir;

// The parser lives in this folder's node_modules, so install it before the first import.
function ensureDependencies(): void {
  const manifest = JSON.parse(readFileSync(path.join(here, "package.json"), "utf8")) as { dependencies: Record<string, string> };
  const installed = Object.entries(manifest.dependencies).every(([name, version]) => {
    const pkg = path.join(here, "node_modules", name, "package.json");
    return existsSync(pkg) && (JSON.parse(readFileSync(pkg, "utf8")) as { version: string }).version === version;
  });
  if (installed) return;
  const result = Bun.spawnSync([process.execPath, "install", "--frozen-lockfile"], { cwd: here, stdout: "pipe", stderr: "pipe", timeout: 120_000 });
  if (result.exitCode !== 0) {
    process.stderr.write(result.stderr);
    throw new Error(`bun install --frozen-lockfile in ${here} exited with status ${result.exitCode}`);
  }
}

function findCodex(): string | undefined {
  const onPath = Bun.which("codex");
  if (onPath) return onPath;
  const candidates =
    process.platform === "win32"
      ? [path.join(process.env.LOCALAPPDATA ?? "", "Programs", "OpenAI", "Codex", "bin", "codex.exe")]
      : [path.join(process.env.CODEX_INSTALL_DIR ?? path.join(homedir(), ".local", "bin"), "codex")];
  return candidates.find((candidate) => existsSync(candidate));
}

function run(binary: string, args: string[]): string {
  const result = Bun.spawnSync([binary, ...args], { stdout: "pipe", stderr: "pipe", timeout: 60_000 });
  if (result.exitCode !== 0) throw new Error(`${binary} ${args.join(" ")} exited with status ${result.exitCode}: ${result.stderr.toString().trim()}`);
  return result.stdout.toString();
}

ensureDependencies();
const lib = await import("./sync-lib.ts");

const args = process.argv.slice(2);
const unknown = args.filter((arg) => arg !== "--dry-run");
if (unknown.length) {
  console.error(`Unknown argument: ${unknown.join(" ")}\nUsage: bun ${path.join(here, "sync.ts")} [--dry-run]`);
  process.exit(2);
}
const dryRun = args.includes("--dry-run");

let codex: import("./sync-lib.ts").CodexInfo | undefined;
const binary = findCodex();
if (binary) {
  const version = lib.parseCodexVersion(run(binary, ["--version"]));
  if (!version) throw new Error(`could not read a version from ${binary} --version`);
  codex = { version, bundled: JSON.parse(run(binary, ["debug", "models", "--bundled"])) };
}

const profileRoot = process.env.CLAUDE_CONFIG_DIR || path.resolve(here, "..", "..");
const actions = lib.sync({
  profileRoot,
  codexHome: process.env.CODEX_HOME || path.join(homedir(), ".codex"),
  agentsSkillsDir: path.join(homedir(), ".agents", "skills"),
  platform: process.platform,
  codex,
  dryRun,
});

// The trust hash copies Codex internals, so ask Codex whether it accepts it.
async function hookTrustStatus(codexBinary: string, hookKey: string): Promise<string> {
  const proc = Bun.spawn([codexBinary, "app-server"], { stdin: "pipe", stdout: "pipe", stderr: "ignore" });
  const timer = setTimeout(() => proc.kill(), 20_000);
  try {
    for (const message of [
      { id: 1, method: "initialize", params: { clientInfo: { name: "claude-profile-sync", version: "1" } } },
      { method: "initialized" },
      { id: 2, method: "hooks/list", params: {} },
    ]) proc.stdin.write(`${JSON.stringify(message)}\n`);
    await proc.stdin.flush();
    let buffer = "";
    for await (const chunk of proc.stdout) {
      buffer += new TextDecoder().decode(chunk);
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        const message = JSON.parse(line) as { id?: number; result?: { data: { hooks: { key: string; trustStatus: string }[] }[] } };
        if (message.id !== 2) continue;
        const hook = message.result?.data.flatMap((entry) => entry.hooks).find((h) => h.key === hookKey);
        return hook?.trustStatus ?? "missing";
      }
    }
    return "no answer";
  } finally {
    clearTimeout(timer);
    proc.kill();
  }
}

if (binary && !dryRun) {
  const hookKey = `${path.join(process.env.CODEX_HOME || path.join(homedir(), ".codex"), "hooks.json")}:post_tool_use:0:0`;
  const status = await hookTrustStatus(binary, hookKey).catch((error: Error) => `unknown (${error.message})`);
  if (status !== "trusted") {
    actions.push({ kind: "warn", path: hookKey, detail: `Codex reports the blocked-fetch hook as ${status}, so it will not run; trust it in Codex's /hooks` });
  }
}

const counts = new Map<string, number>();
for (const action of actions) {
  counts.set(action.kind, (counts.get(action.kind) ?? 0) + 1);
  if (action.kind === "unchanged") continue;
  console.log(`${action.kind.padEnd(9)} ${action.path}${action.detail ? `  (${action.detail})` : ""}`);
}
const summary = [...counts].map(([kind, n]) => `${n} ${kind}`).join(", ");
console.log(`${dryRun ? "Dry run, nothing written: " : ""}${summary}. codex ${codex?.version ?? "not found"}.`);
process.exit(counts.has("conflict") ? 1 : 0);
