#!/usr/bin/env bun
// Runs browser workers in the dedicated agent Chrome. See ../SKILL.md.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { homedir, hostname, platform, tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import type { Subprocess } from "bun";

const CHROME_DEVTOOLS_MCP = "chrome-devtools-mcp@1.14.0";
const SERVER = "chrome-devtools";
// Screenshots, select_page, and Lighthouse bring the minimized window to the front and take focus.
// Reading pages never needs upload_file.
const DISALLOWED_TOOLS = ["take_screenshot", "select_page", "lighthouse_audit", "upload_file"];
// The coordinator's Bash calls stop at 600 seconds. The slot wait gets whatever this budget leaves
// after the worker's timeout and two mutex waits; starting, minimizing, and closing Chrome take the rest.
const RUN_BUDGET_SECONDS = 525;
const MAX_TIMEOUT_SECONDS = 300;
const START_SECONDS = 20;
const CLOSE_SECONDS = 15;
const MUTEX_SECONDS = 30;
// A hold waits this long for a worker slot, then checks every HOLD_CHECK_SECONDS that its Chrome still
// answers. After HOLD_FAILURES misses in a row it asks the VM whether that Chrome still owns its debugging
// port, gives up at once if not, and otherwise reopens its tunnel once; after that many more misses it gives up.
const HOLD_SLOT_SECONDS = 120;
const HOLD_CHECK_SECONDS = 5;
const HOLD_FAILURES = 3;
const SCRIPT = import.meta.path;

const argv = process.argv.slice(2);
const PROFILE = argv[0] === "--profile" ? argv.splice(0, 2)[1] : "default";
const PROFILE_NAME = /^[a-z0-9][a-z0-9-]{0,31}$/;
if (argv[0]?.startsWith("--profile=")) {
  console.error("Write --profile <name> with a space, before the command.");
  process.exit(2);
}
if (!PROFILE || !PROFILE_NAME.test(PROFILE)) {
  console.error("--profile comes first and takes a name of lowercase letters, digits, and hyphens, such as marketplace.");
  process.exit(2);
}

// Each profile is its own Chrome with its own locks, so runs on different profiles do not wait for each other.
// Its mutex and worker-slot ports stay below 49152, because Windows reserves blocks of the dynamic range above
// it (one on the desktop covered 49871-49970) and binding there fails. Two names in the same bucket share
// the mutex and the worker slots, so they wait for each other and share MAX_WORKERS. Each worker slot tells
// a connecting client which profile holds it, so deciding whether to close Chrome counts only the
// profile's own workers, and a hold on one name does not keep the other name's Chrome open.
// Counting always probes every slot up to the hard limits, so runs started with different limits still see
// each other's workers.
const WORKERS_LIMIT = 5;
const TOTAL_LIMIT = 12;
const MAX_WORKERS = Number(process.env.AGENT_CHROME_MAX_WORKERS ?? 4);
if (!Number.isInteger(MAX_WORKERS) || MAX_WORKERS < 1 || MAX_WORKERS > WORKERS_LIMIT) {
  console.error(`AGENT_CHROME_MAX_WORKERS takes a whole number from 1 to ${WORKERS_LIMIT}.`);
  process.exit(2);
}
// Every worker also holds one of MAX_TOTAL machine-wide slots, which bounds the browser's load across
// profiles. Measured on the 4-vCPU, 8 GB VM: 9 workers across 3 profiles all finished with 2.1 GB free.
const MAX_TOTAL = Number(process.env.AGENT_CHROME_MAX_TOTAL ?? 8);
if (!Number.isInteger(MAX_TOTAL) || MAX_TOTAL < 1 || MAX_TOTAL > TOTAL_LIMIT) {
  console.error(`AGENT_CHROME_MAX_TOTAL takes a whole number from 1 to ${TOTAL_LIMIT}.`);
  process.exit(2);
}
const PROFILE_HASH = PROFILE === "default" ? 0 : 1 + [...PROFILE].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
// The lock ports span LOCK_BASE - 12 to LOCK_BASE + 1198. Below 1024 Linux refuses them without root.
const LOCK_BASE = Number(process.env.AGENT_CHROME_LOCK_PORT ?? 47913);
if (!Number.isInteger(LOCK_BASE) || LOCK_BASE - TOTAL_LIMIT < 1024 || LOCK_BASE + 199 + 200 * WORKERS_LIMIT >= 49152) {
  console.error(`AGENT_CHROME_LOCK_PORT takes a whole number from ${1024 + TOTAL_LIMIT} to ${49151 - 199 - 200 * WORKERS_LIMIT}.`);
  process.exit(2);
}
const LOCK_PORT = LOCK_BASE + (PROFILE_HASH % 199);
const slotPort = (slot: number) => LOCK_PORT + 200 * (slot + 1);
const totalSlotPort = (slot: number) => LOCK_BASE - 1 - slot;

// The signed-in agent Chrome lives on one machine. Elsewhere a fresh or stale profile would browse
// without the user's sign-ins, so runs there go to that machine through T3 instead. See ../SKILL.md.
// AGENT_CHROME_FALLBACK_HOST can name a fallback host that runs its own agent Chrome, with its own
// sign-ins, only when the main host cannot be reached. It is unset, so there is no fallback.
const AGENT_CHROME_HOST = process.env.AGENT_CHROME_HOST || "redwood";
const FALLBACK_HOST = process.env.AGENT_CHROME_FALLBACK_HOST ?? "";
const isHost = (name: string) => Boolean(name) && hostname().toLowerCase() === name.toLowerCase();
const onAgentChromeHost = isHost(AGENT_CHROME_HOST);
const fallback = FALLBACK_HOST && !onAgentChromeHost && FALLBACK_HOST.toLowerCase() !== AGENT_CHROME_HOST.toLowerCase() ? FALLBACK_HOST : undefined;
const handOff = {
  status: "hand_off",
  host: AGENT_CHROME_HOST,
  ...(fallback ? { fallback } : {}),
  detail: `The agent Chrome lives on ${AGENT_CHROME_HOST}, not ${hostname()}. Hand the run to ${AGENT_CHROME_HOST} through T3.${
    fallback ? ` When ${AGENT_CHROME_HOST} cannot be reached, run it on ${fallback} with --fallback.` : ""
  }`,
};

const onFallbackHost = !onAgentChromeHost && isHost(FALLBACK_HOST);

// A run on the fallback host needs --fallback, so it happens only after the main host could not be reached.
function mayRunHere(useFallback: boolean): boolean {
  if (!useFallback) return onAgentChromeHost;
  if (onAgentChromeHost || onFallbackHost) return true;
  throw new Error(`--fallback runs only on the fallback host${FALLBACK_HOST ? `, ${FALLBACK_HOST}` : ", which is turned off"}. This is ${hostname()}.`);
}

const os = platform();

// On redwood, Chrome runs in a Windows 11 VM (~/services/agent-chrome-win there), because Akamai's bot
// manager refused every Linux Chrome from that network that was tried, while it serves Windows Chrome.
// The script drives the VM over SSH with windows-vm/agent.ps1, and reaches each profile's fixed debugging
// port through an SSH tunnel on the same redwood loopback port. Two names whose hashes share a port cannot
// both run Chrome at once; the second one's start times out.
const VM_DIR = join(homedir(), "services", "agent-chrome-win");
const VM_KEY = join(VM_DIR, "secrets", "id_ed25519");
const inVm = os === "linux" && existsSync(VM_KEY);
const VM_PORT = 9300 + (PROFILE_HASH % 997);
const VM_VIEWER_PORT = 6080;
const VM_SSH_OPTIONS = [
  "-o", "BatchMode=yes", "-o", "LogLevel=ERROR", "-o", "IdentitiesOnly=yes", "-o", "ConnectTimeout=10",
  "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=2",
  "-o", `UserKnownHostsFile=${join(VM_DIR, "secrets", "known_hosts")}`, "-i", VM_KEY,
];
const VM_SSH = ["ssh", ...VM_SSH_OPTIONS, "-p", "2242"];
// A hung command in the VM must not hold the profile's mutex past the coordinator's limit.
const VM_COMMAND_SECONDS = 60;

function vmShell(command: string): ReturnType<typeof Bun.spawnSync> {
  return Bun.spawnSync([...VM_SSH, "agent@127.0.0.1", command], { timeout: VM_COMMAND_SECONDS * 1000 });
}

let helperSynced = false;

function vm(command: "launch" | "running" | "owns-port" | "kill", port?: number): string {
  if (!helperSynced) {
    syncVmHelper();
    helperSynced = true;
  }
  const result = vmShell(
    `powershell -NoProfile -ExecutionPolicy Bypass -File C:\\agent-chrome\\agent.ps1 ${command} ${PROFILE}${port ? ` ${port}` : ""}`,
  );
  if (result.exitCode !== 0) {
    throw new Error(
      `The Windows VM did not run "${command}" (exit ${result.exitCode ?? "timeout"}): ${result.stderr?.toString().trim() || "no output"}. Check it with: systemctl --user status agent-chrome-win`,
    );
  }
  return result.stdout?.toString().trim() ?? "";
}

// Copies windows-vm/agent.ps1 into the VM when the copy there differs or is missing, so a fresh VM and a
// profile update both get it. It lands under a temporary name first, because two profiles can sync at once.
const VM_HELPER = join(import.meta.dir, "windows-vm", "agent.ps1");
function syncVmHelper(): void {
  const local = new Bun.CryptoHasher("sha256").update(readFileSync(VM_HELPER)).digest("hex");
  const remote = vmShell("certutil -hashfile C:\\agent-chrome\\agent.ps1 SHA256").stdout?.toString() ?? "";
  if (remote.toLowerCase().includes(local)) return;
  const temporary = `agent.ps1.${process.pid}`;
  const prepared = vmShell("if not exist C:\\agent-chrome\\profiles mkdir C:\\agent-chrome\\profiles");
  const copied = prepared.exitCode === 0
    ? Bun.spawnSync(["scp", ...VM_SSH_OPTIONS, "-P", "2242", VM_HELPER, `agent@127.0.0.1:C:/agent-chrome/${temporary}`], { timeout: VM_COMMAND_SECONDS * 1000 })
    : prepared;
  const moved = copied.exitCode === 0 ? vmShell(`move /y C:\\agent-chrome\\${temporary} C:\\agent-chrome\\agent.ps1`) : copied;
  if (moved.exitCode !== 0) {
    throw new Error(`Could not copy agent.ps1 into the Windows VM: ${moved.stderr?.toString().trim() || "timed out"}. Check it with: systemctl --user status agent-chrome-win`);
  }
}

// The tunnel lives as long as the profile's Chrome, which several workers may share, so it runs detached
// from the process that opens it. Only a caller that holds the profile's mutex opens or closes it, and
// closes it only with no worker running, because otherwise it can belong to a running worker.
async function openTunnel(): Promise<void> {
  if (await listening(VM_PORT)) return;
  Bun.spawnSync([
    "setsid", "-f", ...VM_SSH, "-o", "ExitOnForwardFailure=yes", "-N",
    "-L", `127.0.0.1:${VM_PORT}:127.0.0.1:${VM_PORT}`, "agent@127.0.0.1",
  ], { stdio: ["ignore", "ignore", "ignore"] });
  await poll(10, 200, async () => ((await listening(VM_PORT)) ? true : undefined));
}

function closeTunnels(): void {
  Bun.spawnSync(["pkill", "-f", "--", `-L 127.0.0.1:${VM_PORT}:127.0.0.1:${VM_PORT} `]);
}

// A hold reaches its Chrome through its own tunnel on HOLD_PORT instead of the shared one on VM_PORT. The
// shared tunnel runs detached but stays in the cgroup of whichever process opened it, so a systemd unit or
// T3 scope that ends kills it. With its own tunnel, a hold never depends on a tunnel in a run's cgroup,
// stopping a hold's unit never cuts a run's tunnel, and closeTunnels, which a failed start on a profile with a
// colliding VM port also calls, never reaches the hold's. The tunnel is the hold's child, so the hold's
// unit stops it with the hold, and the watchdog stops it by the pid in TUNNEL_PID_FILE otherwise.
const HOLD_PORT = 10300 + (PROFILE_HASH % 997);
const HOLD_BASE = `http://127.0.0.1:${HOLD_PORT}`;
const HOLD_FORWARD = `127.0.0.1:${HOLD_PORT}:127.0.0.1:${VM_PORT}`;
const TUNNEL_PID_FILE = "tunnel.pid";

class HoldTunnel {
  private ssh: Subprocess<"ignore", "ignore", "pipe"> | undefined;
  private exited = true;
  private log = "";

  constructor(private readonly pidFile: string) {}

  // The caller holds the mutex, so a second hold of this profile finds the first one's port taken.
  async open(): Promise<void> {
    if (await listening(HOLD_PORT)) {
      throw new Error(`127.0.0.1:${HOLD_PORT}, this profile's hold port, is in use, usually by another hold of this profile.`);
    }
    const ssh = Bun.spawn([...VM_SSH, "-o", "ExitOnForwardFailure=yes", "-N", "-L", HOLD_FORWARD, "agent@127.0.0.1"], {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "pipe",
    });
    this.ssh = ssh;
    this.exited = false;
    this.log = "";
    void ssh.exited.then(() => {
      if (this.ssh === ssh) this.exited = true;
    });
    // SSH logs each forwarded connection that fails, so its stderr is drained for as long as it runs.
    void (async () => {
      const decoder = new TextDecoder();
      for await (const chunk of ssh.stderr) this.log = (this.log + decoder.decode(chunk, { stream: true })).slice(-2000);
    })();
    writeFileSync(this.pidFile, String(ssh.pid));
    const up = await poll(10, 200, async () => (this.exited ? false : (await listening(HOLD_PORT)) ? true : undefined));
    if (!up) {
      await this.close();
      throw new Error(`Could not open the hold's SSH tunnel on 127.0.0.1:${HOLD_PORT}: ${this.log.trim() || "timed out"}`);
    }
  }

  async close(): Promise<void> {
    const ssh = this.ssh;
    if (!ssh) return;
    ssh.kill();
    await ssh.exited;
    this.ssh = undefined;
    this.exited = true;
  }

  async reopen(): Promise<void> {
    await this.close();
    await this.open();
  }
}

// Stops a dead hold's tunnel. The command line check keeps a reused pid safe.
function stopHoldTunnel(workDir: string): void {
  try {
    const pid = Number(readFileSync(join(workDir, TUNNEL_PID_FILE), "utf8"));
    if (pid > 0 && readFileSync(`/proc/${pid}/cmdline`, "utf8").includes(HOLD_FORWARD)) process.kill(pid, "SIGTERM");
  } catch {}
}

// Chrome in the VM that answers at base and owns this profile's debugging port.
async function vmEndpointAt(base: string): Promise<Chrome | undefined> {
  const browserSocket = await browserSocketAt(base);
  return browserSocket && vm("owns-port", VM_PORT) === "yes" ? { base, browserSocket } : undefined;
}

const profileDir = inVm
  ? `C:\\agent-chrome\\profiles\\${PROFILE}`
  : (PROFILE === "default" && process.env.AGENT_CHROME_PROFILE) || profileDirFor(PROFILE);

// An empty or relative base directory would put the profile under the current directory; the XDG spec says to ignore it.
function absoluteEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && isAbsolute(value) ? value : undefined;
}

// The default profile keeps the folder it always had, so its sign-ins carry over. Named profiles sit
// beside it, each a separate Chrome user data folder, so one profile's worker cannot reach another's cookies.
function profileDirFor(name: string): string {
  const base =
    os === "win32"
      ? (absoluteEnv("LOCALAPPDATA") ?? join(homedir(), "AppData", "Local"))
      : os === "darwin"
        ? join(homedir(), "Library", "Application Support")
        : (absoluteEnv("XDG_DATA_HOME") ?? join(homedir(), ".local", "share"));
  return name === "default" ? join(base, "agent-chrome") : join(base, "agent-chrome-profiles", name);
}

function chromePath(): string {
  const candidates =
    os === "win32"
      ? [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA]
          .filter((base): base is string => Boolean(base))
          .map((base) => join(base, "Google", "Chrome", "Application", "chrome.exe"))
      : os === "darwin"
        ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
        : ["/opt/google/chrome/chrome"];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error(`Google Chrome not found. Looked in: ${candidates.join(", ")}`);
  return found;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function poll<T>(seconds: number, interval: number, check: () => Promise<T | undefined> | T | undefined): Promise<T | undefined> {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    const result = await check();
    if (result !== undefined) return result;
    await Bun.sleep(interval);
  }
  return undefined;
}

type Chrome = { base: string; browserSocket: string };

// Chrome writes DevToolsActivePort into the profile it runs. Matching its WebSocket path against
// /json/version proves the listener is this profile's Chrome rather than another browser on that port.
// status passes openTunnel=false, because it holds no lock and so must not create a VM tunnel.
async function endpoint(openTunnelIfNeeded = true): Promise<Chrome | undefined> {
  if (inVm) return vmEndpoint(openTunnelIfNeeded);
  const file = join(profileDir, "DevToolsActivePort");
  if (!existsSync(file)) return undefined;
  const [port, path] = readFileSync(file, "utf8").split(/\r?\n/);
  if (!port || !path) return undefined;
  const base = `http://127.0.0.1:${port}`;
  const browserSocket = await browserSocketAt(base);
  return browserSocket?.endsWith(path) ? { base, browserSocket } : undefined;
}

// The browser WebSocket URL carries an id that is new for every Chrome start.
async function browserSocketAt(base: string): Promise<string | undefined> {
  try {
    const response = await fetch(`${base}/json/version`, { signal: AbortSignal.timeout(2000) });
    return ((await response.json()) as { webSocketDebuggerUrl?: string }).webSocketDebuggerUrl;
  } catch {
    return undefined;
  }
}

// Chrome in the VM writes no DevToolsActivePort for a fixed port, so the VM checks that this profile's
// browser process owns the listener instead. That check costs an SSH call, so it runs only once the port answers.
// A tunnel whose SSH connection died still listens, so the first lookup in a process that may open
// tunnels replaces one that answers nothing while this profile's Chrome holds its debugging port.
let tunnelChecked = false;

async function vmEndpoint(openTunnelIfNeeded: boolean): Promise<Chrome | undefined> {
  if (openTunnelIfNeeded) await openTunnel();
  else if (!(await listening(VM_PORT))) return undefined;
  const base = `http://127.0.0.1:${VM_PORT}`;
  const lookup = () => browserSocketAt(base);
  let browserSocket = await lookup();
  if (!browserSocket && openTunnelIfNeeded && !tunnelChecked) {
    tunnelChecked = true;
    if (vm("owns-port", VM_PORT) === "yes") {
      closeTunnels();
      await openTunnel();
      browserSocket = await lookup();
    }
  }
  tunnelChecked = true;
  if (!browserSocket) return undefined;
  return vm("owns-port", VM_PORT) === "yes" ? { base, browserSocket } : undefined;
}

// The path has to end where the argument ends, so a profile such as agent-chrome-old does not count.
const profileArgument = new RegExp(
  `--user-data-dir="?${profileDir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}("|\\s|$)`,
  os === "win32" ? "i" : "",
);

function profileProcessRunning(): boolean {
  if (inVm) return vm("running") === "yes";
  if (os === "win32") {
    return Bun.spawnSync([
      "powershell", "-NoProfile", "-Command",
      "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | ForEach-Object { $_.CommandLine }",
    ])
      .stdout.toString()
      .split("\n")
      .some((line) => profileArgument.test(line));
  }
  // Only Chrome's own processes count; a shell or editor can have the profile path in its command line too.
  const chromeBinary = os === "darwin" ? "/Google Chrome.app/Contents/" : "/opt/google/chrome/";
  return Bun.spawnSync(["ps", "-axww", "-o", "command="])
    .stdout.toString()
    .split("\n")
    .some((line) => line.includes(chromeBinary) && profileArgument.test(line));
}

function powershell(script: string): void {
  const result = Bun.spawnSync(["powershell", "-NoProfile", "-NonInteractive", "-Command", script]);
  if (result.exitCode !== 0) throw new Error(`PowerShell failed: ${result.stderr.toString().trim()}`);
}

const psQuote = (value: string) => `'${value.replaceAll("'", "''")}'`;
// Start-Process joins its argument list with spaces, so a value containing a space needs its own quotes.
const startProcessArgument = (arg: string) =>
  psQuote(!arg.includes(" ") ? arg : arg.startsWith("--") ? arg.replace(/=(.*)$/, '="$1"') : `"${arg}"`);
const startProcess = (file: string, args: string[]) =>
  `Start-Process -FilePath ${psQuote(file)} -ArgumentList @(${args.map(startProcessArgument).join(",")})`;

// debugging=false opens a normal, visible window for the user to sign in, with no debugging port that
// sign-in pages such as Google's may detect.
function launch(debugging: boolean): void {
  if (inVm) {
    syncVmHelper();
    vm("launch", debugging ? VM_PORT : undefined);
    return;
  }
  const args = [
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    ...(debugging
      ? [
          // Port 0 lets Chrome pick a free port and record it in DevToolsActivePort.
          "--remote-debugging-port=0",
          // With a debugging port open, Chrome otherwise reports navigator.webdriver, which sites use
          // to challenge or block automated browsers.
          "--disable-blink-features=AutomationControlled",
          // A minimized window otherwise throttles background tabs until navigations take tens of seconds.
          "--disable-renderer-backgrounding",
          "--disable-backgrounding-occluded-windows",
          "--disable-background-timer-throttling",
        ]
      : []),
    ...(debugging ? ["about:blank"] : []),
  ];
  if (os === "win32") {
    if (!debugging) return powershell(startProcess(chromePath(), args));
    // Chrome restores its last window state over a minimized start, and it activates either way,
    // so minimize what appears and hand focus back to the window the user had.
    powershell(`Add-Type -Namespace AgentChrome -Name User32 -MemberDefinition @'
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int c);
[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
'@
$prev = [AgentChrome.User32]::GetForegroundWindow()
$p = ${startProcess(chromePath(), args)} -WindowStyle Minimized -PassThru
$deadline = (Get-Date).AddSeconds(15)
while ((Get-Date) -lt $deadline) { $q = Get-Process -Id $p.Id -ErrorAction SilentlyContinue; if ($q -and $q.MainWindowHandle -ne 0) { break }; Start-Sleep -Milliseconds 50 }
$h = (Get-Process -Id $p.Id -ErrorAction SilentlyContinue).MainWindowHandle
if ($h) {
  if (-not [AgentChrome.User32]::IsIconic($h)) { [AgentChrome.User32]::ShowWindowAsync($h, 6) | Out-Null; Start-Sleep -Milliseconds 200 }
  if ($prev -ne [IntPtr]::Zero -and $prev -ne $h -and [AgentChrome.User32]::GetForegroundWindow() -eq $h) { [AgentChrome.User32]::SetForegroundWindow($prev) | Out-Null }
}`);
  } else if (os === "darwin") {
    const opened = Bun.spawnSync(["open", ...(debugging ? ["-g", "-j"] : []), "-na", "Google Chrome", "--args", ...args]);
    if (opened.exitCode !== 0) throw new Error(`open could not start Google Chrome: ${opened.stderr.toString().trim()}`);
  } else {
    // xdotool can minimize only X11 windows, so this Chrome runs under X11, or XWayland in a Wayland session.
    const minimize = debugging && Boolean(Bun.which("xdotool")) && Boolean(process.env.DISPLAY);
    const platformArgs = minimize ? ["--ozone-platform=x11"] : [];
    Bun.spawn(["setsid", "-f", chromePath(), ...platformArgs, ...args], { stdio: ["ignore", "ignore", "ignore"] });
    if (minimize) minimizeOnX11();
  }
}

// The VM's screen, through dockur's web viewer on redwood loopback, which tailscale serve publishes to the
// tailnet; the tailnet policy lets only the owner reach redwood's ports. It shows every profile's Chrome.
function viewerUrl(): string {
  try {
    const status = JSON.parse(Bun.spawnSync(["tailscale", "status", "--json"]).stdout.toString()) as { Self?: { DNSName?: string } };
    const name = status.Self?.DNSName?.replace(/\.$/, "");
    if (name) return `https://${name}:${VM_VIEWER_PORT}/`;
  } catch {}
  return `http://127.0.0.1:8007/ (tunnel port 8007 from ${hostname()})`;
}

function minimizeOnX11(): void {
  const chrome = chromePath();
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    // The browser process is the Chrome binary itself with this profile; its helpers carry --type=,
    // and the crash handler is a different binary.
    const browserPid = Bun.spawnSync(["ps", "-axww", "-o", "pid=,command="])
      .stdout.toString()
      .split("\n")
      .map((line) => line.trim().match(/^(\d+)\s+(.*)$/))
      .find((match) => match?.[2]?.startsWith(`${chrome} `) && profileArgument.test(match[2]) && !match[2].includes("--type="))?.[1];
    const windows = browserPid
      ? Bun.spawnSync(["xdotool", "search", "--onlyvisible", "--pid", browserPid]).stdout.toString().split("\n").filter(Boolean)
      : [];
    if (windows.length > 0) {
      for (const window of windows) Bun.spawnSync(["xdotool", "windowminimize", window]);
      return;
    }
    Bun.sleepSync(100);
  }
}

// The caller holds the mutex and has found no debugging endpoint.
async function startChrome(find: () => Promise<Chrome | undefined>): Promise<Chrome> {
  if (profileProcessRunning()) {
    throw new Error(
      `The agent Chrome (${profileDir}) is open without its debugging endpoint, usually for sign-in. Close that Chrome window when signing in is done, then run again.`,
    );
  }
  let failure: unknown;
  try {
    launch(true);
    const started = await poll(START_SECONDS, 250, find);
    if (started) return started;
  } catch (error) {
    failure = error;
  }
  // A Chrome that comes up after the deadline, or whose launch or check failed, would otherwise keep its
  // debugging port open, unwatched. The launch starts Chrome asynchronously, so a kill that found no
  // browser yet is repeated once Chrome appears. No other Chrome of this profile runs: the caller holds
  // the mutex and checked that above.
  if (inVm) {
    try {
      vm("kill");
      if (await poll(5, 1000, () => (vm("running") === "yes" ? true : undefined))) vm("kill");
    } catch {}
    closeTunnels();
  }
  throw failure ?? new Error(`The agent Chrome did not open its debugging endpoint within ${START_SECONDS} seconds.`);
}

// Chrome closes once no worker uses it, because any local process can use its unauthenticated debugging
// port to read every cookie while it is open.
async function closeChrome(chrome: Chrome): Promise<boolean> {
  try {
    const socket = new WebSocket(chrome.browserSocket);
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
      setTimeout(() => reject(new Error("timeout")), 5000);
    });
    socket.send(JSON.stringify({ id: 1, method: "Browser.close" }));
  } catch {
    // In the VM the process can still be stopped below.
    if (!inVm) return false;
  }
  // Wait for the process itself, so the next run does not find the profile still in use. In the VM each
  // check is an SSH call, so it checks less often, and a Chrome that ignores Browser.close is stopped.
  let closed = (await poll(CLOSE_SECONDS, inVm ? 1000 : 250, () => (profileProcessRunning() ? undefined : true))) ?? false;
  if (inVm && !closed) {
    vm("kill");
    closed = !profileProcessRunning();
  }
  return closed;
}

type Target = { id: string; type: string; url: string; title: string };

async function pages(base: string): Promise<Target[]> {
  const response = await fetch(`${base}/json/list`, { signal: AbortSignal.timeout(5000) });
  return ((await response.json()) as Target[]).filter((target) => target.type === "page");
}

// Up to MAX_WORKERS workers, a hold among them, share one profile's Chrome, each holding a worker slot.
// LOCK_PORT is the profile's mutex: starting Chrome, closing it, signing in, and close take it, so the last
// worker out closes Chrome only when no other worker of the profile holds a slot, and a worker that joins
// meanwhile waits and then starts a new one. A listening port is a lock because the OS releases it when the
// holder exits, however it exits.
type Lock = { stop(closeActiveConnections?: boolean): void };

// A profile slot answers each connection with this line, which says whose slot it is.
type SlotHolder = { agentChrome: 1; profile: string; hold?: true; pid: number };
const slotGreeting = (hold: boolean) => `${JSON.stringify({ agentChrome: 1, profile: PROFILE, ...(hold ? { hold: true } : {}), pid: process.pid })}\n`;

// A slot port the OS will not bind for another reason, such as a reserved range, is skipped like a held
// one; the mutex has no substitute, so that failure is reported.
function tryListen(port: number, required: boolean, greeting?: string): Lock | undefined {
  try {
    return Bun.listen({
      hostname: "127.0.0.1",
      port,
      socket: {
        open(socket) {
          if (greeting) socket.end(greeting);
        },
        data() {},
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "EADDRINUSE" || !required) return undefined;
    throw new Error(`Cannot take the agent-chrome lock on 127.0.0.1:${port}: ${message(error)}. Set AGENT_CHROME_LOCK_PORT to a port with a free range from 12 below it to 1198 above it.`);
  }
}

const tryLock = () => tryListen(LOCK_PORT, true);

async function takeMutex(seconds: number): Promise<Lock | undefined> {
  return poll(seconds, 250, tryLock);
}

function tryAny(ports: number[], greeting?: string): Lock | undefined {
  for (const port of ports) {
    const lock = tryListen(port, false, greeting);
    if (lock) return lock;
  }
  return undefined;
}

const profileSlots = (count: number) => Array.from({ length: count }, (_, slot) => slotPort(slot));
const totalSlots = (count: number) => Array.from({ length: count }, (_, slot) => totalSlotPort(slot));

// A worker takes a machine-wide slot and then a profile slot, and gives the machine-wide one back when the
// profile is full. Taking the profile slot last keeps a waiting run from ever holding one, because the last
// worker out closes Chrome only when no profile slot is held.
function trySlot(hold = false): Lock | undefined {
  const totalSlot = tryAny(totalSlots(MAX_TOTAL));
  if (!totalSlot) return undefined;
  const profileSlot = tryAny(profileSlots(MAX_WORKERS), slotGreeting(hold));
  if (!profileSlot) {
    totalSlot.stop(true);
    return undefined;
  }
  return {
    stop(closeActiveConnections) {
      profileSlot.stop(closeActiveConnections);
      totalSlot.stop(closeActiveConnections);
    },
  };
}

async function countListening(ports: number[]): Promise<number> {
  return (await Promise.all(ports.map(listening))).filter(Boolean).length;
}

// A listener that sends no greeting, such as a run from an older copy of this script or another program
// on the port, counts as one of this profile's workers, which keeps Chrome open as before.
async function slotHolder(port: number): Promise<SlotHolder | "unknown" | undefined> {
  let text = "";
  let settle: () => void = () => {};
  const settled = new Promise<void>((resolve) => (settle = resolve));
  let socket: Awaited<ReturnType<typeof Bun.connect>>;
  try {
    socket = await Bun.connect({
      hostname: "127.0.0.1",
      port,
      socket: {
        data(_socket, chunk) {
          text += chunk.toString();
          if (text.includes("\n")) settle();
        },
        close: () => settle(),
        end: () => settle(),
        error: () => settle(),
      },
    });
  } catch {
    return undefined;
  }
  const timer = setTimeout(settle, 500);
  await settled;
  clearTimeout(timer);
  socket.end();
  try {
    const holder = JSON.parse(text) as Partial<SlotHolder>;
    if (holder.agentChrome === 1 && typeof holder.profile === "string") return holder as SlotHolder;
  } catch {}
  return "unknown";
}

async function profileSlotHolders(): Promise<(SlotHolder | "unknown")[]> {
  const holders = await Promise.all(profileSlots(WORKERS_LIMIT).map(slotHolder));
  return holders.filter((holder): holder is SlotHolder | "unknown" => holder !== undefined && (holder === "unknown" || holder.profile === PROFILE));
}

const workersRunning = async () => (await profileSlotHolders()).length;
const workersAllProfiles = () => countListening(totalSlots(TOTAL_LIMIT));

async function listening(port: number): Promise<boolean> {
  try {
    const socket = await Bun.connect({ hostname: "127.0.0.1", port, socket: { data() {} } });
    socket.end();
    return true;
  } catch {
    return false;
  }
}

// On macOS and Linux this kills only the worker; its MCP server exits when the worker's pipe closes.
function stopWorker(pid: number): void {
  if (os === "win32") Bun.spawnSync(["taskkill", "/PID", String(pid), "/T", "/F"]);
  else process.kill(pid, "SIGKILL");
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

// Chrome and the watchdog start outside this script's process tree and process group, so they
// survive when the coordinator kills a run. The watchdog then stops the worker, closes Chrome, and
// removes the run's files. A hold passes workerPid 0, because it has no worker process, and ownUnit,
// because it usually runs as a systemd unit.
function startWatchdog(workerPid: number, workDir: string, ownUnit = false): void {
  const args = [SCRIPT, "--profile", PROFILE, "watchdog", String(process.pid), String(workerPid), workDir];
  if (os === "win32") powershell(`${startProcess(process.execPath, args)} -WindowStyle Hidden`);
  else if (ownUnit && startWatchdogUnit(args)) return;
  // A short-lived helper starts the watchdog in a new session and exits, so the watchdog is
  // neither a descendant of this run nor in its process group.
  else {
    const helper = Bun.spawnSync([process.execPath, SCRIPT, "detach", ...args]);
    if (helper.exitCode !== 0) throw new Error(`Could not start the watchdog: ${helper.stderr.toString().trim()}`);
  }
}

// Stopping or killing a systemd unit ends every process in its cgroup, a detached one too, and a T3 scope
// does the same when it ends. A transient user service of its own keeps the watchdog out of the caller's
// cgroup. Type=exec makes systemd-run fail unless the watchdog actually started.
function startWatchdogUnit(args: string[]): boolean {
  if (os !== "linux" || !Bun.which("systemd-run")) return false;
  const env = Object.entries(process.env).flatMap(([key, value]) => (key.startsWith("AGENT_CHROME_") && value !== undefined ? [`--setenv=${key}=${value}`] : []));
  const started = Bun.spawnSync(
    ["systemd-run", "--user", "--quiet", "--collect", "--property=Type=exec", `--unit=agent-chrome-watchdog-${PROFILE}-${process.pid}`, ...env, "--", process.execPath, ...args],
    { stdin: "ignore", stdout: "ignore", stderr: "pipe", timeout: 15_000 },
  );
  if (started.exitCode === 0) return true;
  console.error(
    `systemd-run did not start the watchdog as its own unit (${started.stderr.toString().trim() || "timed out"}), so it runs detached in this process's cgroup, and stopping a systemd unit that runs this also stops the watchdog.`,
  );
  return false;
}

async function watchdog(runPid: number, workerPid: number, workDir: string): Promise<void> {
  while (alive(runPid)) await Bun.sleep(1000);
  // process.kill(0) would signal the watchdog's own process group.
  if (workerPid > 0 && alive(workerPid)) stopWorker(workerPid);
  // A run that finished normally removed its folder after settling Chrome itself.
  if (!existsSync(workDir)) return;
  if (workerPid === 0 && inVm) stopHoldTunnel(workDir);
  rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  // The dead run's slot is free now. Its Chrome stays open while other workers share it.
  const mutex = await takeMutex(120);
  if (!mutex) return;
  if ((await workersRunning()) === 0) await closeIdleChrome();
  mutex.stop(true);
}

// Closes the profile's Chrome and, in the VM, its tunnel. The caller holds the mutex and has checked
// that no worker holds a slot.
async function closeIdleChrome(): Promise<boolean> {
  const chrome = await endpoint();
  const closed = chrome ? await closeChrome(chrome).catch(() => false) : true;
  if (inVm) closeTunnels();
  return closed;
}

function configuredModel(): string | undefined {
  try {
    const settings = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "settings.json");
    return (JSON.parse(readFileSync(settings, "utf8")) as { model?: string }).model;
  } catch {
    return undefined;
  }
}

// The worker reads untrusted pages, so it gets only what it needs to run and reach the model:
// nothing that ties it to the coordinator's session or carries other credentials.
const WORKER_ENV =
  /^(ANTHROPIC_\w+|API_TIMEOUT_MS|MCP_\w+|DISABLE_TELEMETRY|CLAUDE_CODE_(ENABLE_GATEWAY_MODEL_DISCOVERY|ATTRIBUTION_HEADER|DISABLE_\w+)|HTTPS?_PROXY|NO_PROXY|NODE_EXTRA_CA_CERTS|SSL_CERT_\w+|PATH|PATHEXT|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|USERPROFILE|HOMEDRIVE|HOMEPATH|HOME|USER|USERNAME|APPDATA|LOCALAPPDATA|PROGRAMDATA|PROGRAMFILES|PROGRAMFILES\(X86\)|PROGRAMW6432|COMMONPROGRAMFILES|TEMP|TMP|TMPDIR|LANG|LC_\w+|TERM|SHELL)$/i;

type Outcome = Record<string, unknown>;

async function runWorker(brief: string, timeoutSeconds: number): Promise<Outcome> {
  const slotWait = RUN_BUDGET_SECONDS - timeoutSeconds - 2 * MUTEX_SECONDS;
  const slot = await poll(slotWait, 1000, trySlot);
  if (!slot) {
    const machineFull = (await workersAllProfiles()) >= MAX_TOTAL;
    const slots = machineFull ? `${MAX_TOTAL} worker slots across all profiles` : `${MAX_WORKERS} worker slots for this profile's agent Chrome`;
    return { status: "busy", detail: `Other runs held all ${slots} for over ${slotWait} seconds.` };
  }
  const opened = await openSharedChrome();
  if (!("chrome" in opened)) return opened;
  let workDir: string | undefined;
  let outcome: Outcome;
  try {
    workDir = mkdtempSync(join(tmpdir(), "agent-chrome-worker-"));
    outcome = await runInChrome(opened.chrome.base, workDir, brief, timeoutSeconds);
  } catch (error) {
    outcome = { status: "error", detail: message(error) };
  }
  return { ...outcome, ...(await releaseSlot(slot, workDir)) };
}

type Opened = { chrome: Chrome } | { status: "busy" | "chrome_unavailable"; detail: string };

// The caller holds a worker slot. A hold passes its own way to find Chrome, and opens its tunnel in prepare.
async function openSharedChrome(find: () => Promise<Chrome | undefined> = endpoint, prepare?: () => Promise<void>): Promise<Opened> {
  const mutex = await takeMutex(MUTEX_SECONDS);
  if (!mutex) return { status: "busy", detail: `Starting or closing this profile's agent Chrome took over ${MUTEX_SECONDS} seconds.` };
  try {
    await prepare?.();
    const existing = await find();
    const chrome = existing ?? (await startChrome(find));
    // Tabs a session restored or a killed run left behind would otherwise sit beside the worker's. Only a
    // freshly started Chrome is cleaned, inside the mutex, because a shared one's tabs belong to its workers.
    if (!existing) {
      for (const page of (await pages(chrome.base)).slice(1)) {
        await fetch(`${chrome.base}/json/close/${page.id}`, { signal: AbortSignal.timeout(2000) }).catch(() => undefined);
      }
    }
    return { chrome };
  } catch (error) {
    return { status: "chrome_unavailable", detail: message(error) };
  } finally {
    mutex.stop(true);
  }
}

type Closing = { chromeClosed: boolean; chromeInUse?: number; closedByWatchdog?: boolean };

// The mutex is taken before the slot is released, so a worker that joins meanwhile is either counted
// here or waits for the mutex and then starts a new Chrome. Without the mutex, the caller's watchdog
// closes Chrome once no worker uses it, because the work folder still exists.
async function releaseSlot(slot: Lock, workDir: string | undefined, close: () => Promise<boolean> = closeIdleChrome): Promise<Closing> {
  const closeMutex = await takeMutex(MUTEX_SECONDS);
  slot.stop(true);
  const others = await workersRunning();
  let closing: Closing =
    others > 0 ? { chromeClosed: false, chromeInUse: others } : closeMutex ? { chromeClosed: await close().catch(() => false) } : { chromeClosed: false, closedByWatchdog: true };
  closeMutex?.stop(true);
  // A close that failed keeps the work folder, so the caller's watchdog tries once more.
  if (workDir && !closing.chromeClosed && !closing.chromeInUse) closing = { chromeClosed: false, closedByWatchdog: true };
  if (workDir && (closing.chromeClosed || closing.chromeInUse)) {
    try {
      rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {}
  }
  return closing;
}

// Keeps the profile's Chrome open for a long-running local program, such as the Marketplace connector,
// by holding one worker slot until a signal arrives. Holding a slot is what keeps every other path from
// closing Chrome: runs leave it open for the hold, and close and signin refuse. A watchdog closes Chrome
// once no worker uses it if the hold is killed outright.
async function hold(): Promise<void> {
  let stopSignal: string | undefined;
  // Each wait gets one timer that a signal can cut short, so a hold that runs for months keeps no
  // handlers from earlier waits.
  let wake = () => {};
  const nap = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) {
    process.on(signal, () => {
      stopSignal ??= signal;
      wake();
    });
  }
  const slot = await poll(HOLD_SLOT_SECONDS, 1000, () => (stopSignal ? false : trySlot(true)));
  if (!slot) {
    if (stopSignal) return;
    throw new Error(`Other runs held every worker slot for this profile or the machine for over ${HOLD_SLOT_SECONDS} seconds.`);
  }
  const workDir = mkdtempSync(join(tmpdir(), "agent-chrome-hold-"));
  const tunnel = inVm ? new HoldTunnel(join(workDir, TUNNEL_PID_FILE)) : undefined;
  let failure: string | undefined;
  try {
    startWatchdog(0, workDir, true);
    const opened = tunnel ? await openSharedChrome(() => vmEndpointAt(HOLD_BASE), () => tunnel.open()) : await openSharedChrome();
    if (!("chrome" in opened)) throw new Error(opened.detail);
    const { chrome } = opened;
    const spareTab = stopSignal ? undefined : await keepSpareTab(chrome, undefined);
    if (!stopSignal) {
      console.log(JSON.stringify({ status: "held", profile: PROFILE, endpoint: chrome.base, browserSocket: chrome.browserSocket, spareTab }));
      failure = await watchHeld(chrome, spareTab, tunnel, workDir, nap, () => stopSignal !== undefined);
    }
  } catch (error) {
    failure = message(error);
  }
  let alreadyClosed = false;
  const close = tunnel
    ? async () => {
        const state = await closeHeldChrome(tunnel);
        alreadyClosed = state === "already closed";
        return state !== "open";
      }
    : closeIdleChrome;
  const closing = await releaseSlot(slot, undefined, close);
  await tunnel?.close();
  // The watchdog closes Chrome when the hold could not, and it needs this folder to do so.
  if (closing.chromeClosed || closing.chromeInUse) rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  const outcome = closing.chromeInUse
    ? `The agent Chrome stays open for ${closing.chromeInUse} other worker(s).`
    : closing.closedByWatchdog
      ? "The watchdog closes the agent Chrome."
      : closing.chromeClosed
        ? alreadyClosed
          ? "The agent Chrome was already closed."
          : "The agent Chrome is closed."
        : "The agent Chrome did not close; the watchdog tries once more. If status still shows it open with no workers, run close.";
  const closed = closing.chromeClosed || closing.chromeInUse || closing.closedByWatchdog;
  // Ctrl-C, or a stop under KillMode=control-group, signals every process in the group or unit, so a VM
  // command or tunnel in flight fails with it.
  // That failure is part of the stop. releaseSlot waits on sockets, so the signal handler has run by now.
  if (!closed || (failure && !stopSignal)) throw new Error(`${failure ?? `Stopped on ${stopSignal}.`} Released the hold. ${outcome}`);
  console.error(`Released the hold on ${stopSignal}.${failure ? ` The stop interrupted: ${failure}` : ""} ${outcome}`);
}

// Chrome on Windows exits when its last tab closes. Chrome DevTools MCP refuses to close the last page, but
// raw CDP's Target.closeTarget does not, so the hold keeps a background about:blank tab of its own and opens
// a new one when a client closes it. Returns the tab's id, or undefined when it is missing and could not be opened.
async function keepSpareTab(chrome: Chrome, spare: string | undefined): Promise<string | undefined> {
  let open: Target[];
  try {
    open = await pages(chrome.base);
  } catch {
    return spare;
  }
  if (spare && open.some((page) => page.id === spare)) return spare;
  try {
    const { targetId } = (await browserCommand(chrome.browserSocket, "Target.createTarget", { url: "about:blank", background: true })) as { targetId: string };
    return targetId;
  } catch (error) {
    console.error(`Could not open the hold's spare tab: ${message(error)}`);
    return undefined;
  }
}

async function browserCommand(browserSocket: string, method: string, params: object): Promise<unknown> {
  const socket = new WebSocket(browserSocket);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`${method} timed out`)), 5000);
      socket.onopen = () => socket.send(JSON.stringify({ id: 1, method, params }));
      socket.onmessage = (event) => {
        const reply = JSON.parse(String(event.data)) as { id?: number; result?: unknown; error?: { message?: string } };
        if (reply.id !== 1) return;
        if (reply.error) reject(new Error(reply.error.message ?? `${method} failed`));
        else resolve(reply.result);
      };
      socket.onerror = () => reject(new Error(`${method} could not reach the browser`));
    });
  } finally {
    clearTimeout(timer);
    socket.close();
  }
}

// Returns why the hold must end, or undefined once a stop is requested. A different browser id on the
// port means the held Chrome died and another run started a new one. When the endpoint stops answering, the
// VM says whether the held Chrome still owns its debugging port: if not, it exited and the hold ends at once;
// if so, the tunnel is reopened once before the hold gives up, so a network blip does not restart Chrome.
async function watchHeld(
  chrome: Chrome,
  spareTab: string | undefined,
  tunnel: HoldTunnel | undefined,
  workDir: string,
  nap: (ms: number) => Promise<void>,
  stopping: () => boolean,
): Promise<string | undefined> {
  let misses = 0;
  let reopened = false;
  let spare = spareTab;
  while (true) {
    // A signal that arrives during a check finds no nap to cut short.
    if (stopping()) return undefined;
    await nap(HOLD_CHECK_SECONDS * 1000);
    if (stopping()) return undefined;
    // systemd-tmpfiles deletes /tmp entries left untouched for 10 days, and the watchdog needs this folder.
    const now = new Date();
    for (const path of [workDir, join(workDir, TUNNEL_PID_FILE)]) {
      try {
        utimesSync(path, now, now);
      } catch {}
    }
    const browserSocket = await browserSocketAt(chrome.base);
    if (browserSocket === chrome.browserSocket) {
      misses = 0;
      reopened = false;
      spare = await keepSpareTab(chrome, spare);
      continue;
    }
    if (browserSocket) return `The held agent Chrome closed, and another Chrome now answers on ${chrome.base}.`;
    misses += 1;
    if (misses < HOLD_FAILURES) continue;
    const silence = `${misses * HOLD_CHECK_SECONDS} seconds`;
    if (!tunnel) return `The held agent Chrome stopped answering on ${chrome.base} for ${silence}.`;
    let ownsPort: string | undefined;
    try {
      ownsPort = vm("owns-port", VM_PORT);
    } catch (error) {
      console.error(message(error));
    }
    if (ownsPort === "no") return `The held agent Chrome exited: in the VM, no Chrome of this profile owns its debugging port ${VM_PORT}.`;
    if (reopened) return `The held agent Chrome or its SSH tunnel stopped answering on ${chrome.base} for ${silence} after the hold reopened its tunnel.`;
    // Without the mutex a second hold of this profile could take the port while the tunnel is down.
    const mutex = await takeMutex(MUTEX_SECONDS);
    if (!mutex) {
      console.error(`Did not reopen the hold's SSH tunnel, because another run held this profile's lock for over ${MUTEX_SECONDS} seconds.`);
      continue;
    }
    reopened = true;
    misses = 0;
    try {
      await tunnel.reopen();
      console.error(`Reopened the hold's SSH tunnel after ${silence} without an answer.`);
    } catch (error) {
      console.error(message(error));
    } finally {
      mutex.stop(true);
    }
  }
}

// At a stop, Ctrl-C or a unit under KillMode=control-group can signal the hold's tunnel along with the hold, so a Chrome that still owns
// its port gets one fresh tunnel, and one that owns the port but does not answer is stopped.
// The caller holds the mutex and has checked that no worker holds a slot.
async function closeHeldChrome(tunnel: HoldTunnel): Promise<"closed" | "already closed" | "open"> {
  try {
    let chrome = await vmEndpointAt(HOLD_BASE);
    if (!chrome) {
      if (vm("owns-port", VM_PORT) !== "yes") return "already closed";
      await tunnel.reopen().catch(() => undefined);
      const browserSocket = await browserSocketAt(HOLD_BASE);
      chrome = browserSocket ? { base: HOLD_BASE, browserSocket } : undefined;
    }
    if (chrome) return (await closeChrome(chrome)) ? "closed" : "open";
    vm("kill");
    return profileProcessRunning() ? "open" : "closed";
  } catch {
    return "open";
  } finally {
    closeTunnels();
  }
}

async function runInChrome(base: string, workDir: string, brief: string, timeoutSeconds: number): Promise<Outcome> {
  // The worker gets its own temp directory, which is also the only place the MCP server writes
  // files, and an empty config directory, so it loads none of the user's instructions or settings.
  const tempDir = join(workDir, "tmp");
  const configDir = join(workDir, "config");
  mkdirSync(tempDir);
  mkdirSync(configDir);
  const mcpConfig = join(workDir, "mcp.json");
  writeFileSync(
    mcpConfig,
    JSON.stringify({
      mcpServers: {
        [SERVER]: {
          command: process.execPath,
          args: [
            "x", "--bun", CHROME_DEVTOOLS_MCP,
            "--browserUrl", base,
            "--no-usage-statistics",
            "--no-performance-crux",
            "--no-javascript-evaluation",
            "--no-category-performance",
            "--no-category-network",
            "--no-category-emulation",
            "--no-category-memory",
          ],
          env: {
            CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS: "1",
            CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS: "1",
            TEMP: tempDir,
            TMP: tempDir,
            TMPDIR: tempDir,
          },
        },
      },
    }),
  );

  const claude = process.env.CLAUDE_CODE_EXECPATH ?? Bun.which("claude");
  if (!claude) throw new Error("The claude CLI is not on PATH.");
  const model = configuredModel();
  const env: Record<string, string> = { CLAUDE_CONFIG_DIR: configDir, MAX_MCP_OUTPUT_TOKENS: "60000" };
  for (const [key, value] of Object.entries(process.env)) if (value !== undefined && WORKER_ENV.test(key)) env[key] = value;

  const worker = Bun.spawn(
    [
      claude, "-p",
      "--no-session-persistence",
      "--restricted",
      "--strict-mcp-config", "--mcp-config", mcpConfig,
      // Claude Code saves a large page snapshot to a file in the run folder and returns its path, so the
      // worker reads it back with Read and Grep; restricted mode keeps those tools inside that folder.
      "--tools", "ToolSearch,Read,Grep",
      "--allowedTools", `mcp__${SERVER},Read,Grep`,
      "--disallowedTools", DISALLOWED_TOOLS.map((tool) => `mcp__${SERVER}__${tool}`).join(","),
      "--permission-prompts", "none",
      "--output-format", "json",
      ...(model ? ["--model", model] : []),
    ],
    { cwd: workDir, env, stdin: new Blob([brief]), stdout: "pipe", stderr: "pipe" },
  );
  try {
    startWatchdog(worker.pid, workDir);
  } catch (error) {
    stopWorker(worker.pid);
    throw error;
  }
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    stopWorker(worker.pid);
  }, timeoutSeconds * 1000);
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(worker.stdout).text(),
    new Response(worker.stderr).text(),
    worker.exited,
  ]);
  clearTimeout(timer);
  if (timedOut) return { status: "worker_timeout", timeoutSeconds };
  let report: unknown = stdout.trim();
  try {
    report = JSON.parse(stdout);
  } catch {}
  const failed = exitCode !== 0 || typeof report !== "object" || (report as { is_error?: boolean }).is_error === true;
  return {
    status: failed ? "worker_failed" : "finished",
    exitCode,
    worker: compactReport(report),
    ...(stderr.trim() ? { stderr: stderr.trim().slice(-2000) } : {}),
  };
}

// The worker's full output is mostly token accounting that coordinators never read and that a T3
// hand-off relays verbatim, so keep only the fields the skill uses.
function compactReport(report: unknown): unknown {
  if (typeof report !== "object" || report === null) return report;
  const { result, is_error, subtype, num_turns, duration_ms, total_cost_usd, permission_denials } = report as Record<string, unknown>;
  return { result, is_error, subtype, num_turns, duration_ms, total_cost_usd, permission_denials };
}

function parseRunOptions(args: string[]): { brief?: string; timeout: number; fallback: boolean } {
  const options = { brief: undefined as string | undefined, timeout: MAX_TIMEOUT_SECONDS, fallback: false };
  for (let i = 0; i < args.length; i += 2) {
    const [flag, value] = [args[i], args[i + 1]];
    if (flag === "--fallback") {
      options.fallback = true;
      i -= 1;
      continue;
    }
    if (value === undefined) throw new Error(`${flag} needs a value.`);
    if (flag === "--brief") options.brief = value;
    else if (flag === "--timeout") {
      options.timeout = Number(value);
      if (!Number.isInteger(options.timeout) || options.timeout < 1 || options.timeout > MAX_TIMEOUT_SECONDS) {
        throw new Error(`--timeout takes whole seconds from 1 to ${MAX_TIMEOUT_SECONDS}.`);
      }
    } else if (flag === "--profile") {
      throw new Error("--profile comes before the command: agent-chrome.ts --profile <name> run --brief <file>.");
    } else throw new Error(`Unknown option ${flag}.`);
  }
  return options;
}

const USAGE = `Usage: agent-chrome.ts [--profile <name>] <command>
  --profile names the Chrome profile, each with its own sign-ins. It defaults to "default".
  run --brief <file | -> [--timeout <seconds>] [--fallback]
            Run one browser worker and print its outcome as JSON. --brief - reads the brief from stdin. The timeout defaults to ${MAX_TIMEOUT_SECONDS} seconds.
            --fallback runs it on the fallback host (AGENT_CHROME_FALLBACK_HOST, unset by default) when the main host cannot be reached.
  signin
            Open the agent Chrome as a normal window, without debugging, for the user to sign in.
  hold      Keep the agent Chrome open with its debugging port for a long-running local program, holding one worker slot.
            Prints one JSON line with the endpoint once ready, then runs until SIGTERM, SIGINT, or SIGHUP and exits 0 once Chrome
            is closed or left to other workers. Exits 1 when that Chrome or its tunnel dies, when Chrome does not close, or when
            every worker slot stays taken for ${HOLD_SLOT_SECONDS} seconds.
  status    Report whether the agent Chrome is open, whether it has its debugging port, how many workers run, whether a hold
            keeps it open, and open tabs.
  close     Close an agent Chrome that a killed run left open with its debugging port.`;

async function main(command: string | undefined, rest: string[]): Promise<void> {
  switch (command) {
    case "run": {
      const options = parseRunOptions(rest);
      if (!options.brief) throw new Error("Pass the brief with --brief <file>.");
      // "-" reads the brief from stdin, which avoids paths that differ between Git Bash and Windows tools.
      if (options.brief === "-" && process.stdin.isTTY) throw new Error("--brief - reads the brief from stdin; pipe it in, such as with a quoted heredoc.");
      const brief = options.brief === "-" ? await Bun.stdin.text() : readFileSync(options.brief, "utf8");
      if (!brief.trim()) throw new Error(options.brief === "-" ? "The brief on stdin is empty." : `The brief file ${options.brief} is empty.`);
      console.log(JSON.stringify(mayRunHere(options.fallback) ? await runWorker(brief, options.timeout) : handOff, null, 2));
      return;
    }
    case "signin": {
      if (rest.length > 0) throw new Error(`signin takes no options. ${USAGE}`);
      // Signing in on the fallback host is the user's explicit request, so it needs no --fallback.
      if (!onAgentChromeHost && !onFallbackHost) throw new Error(`${handOff.detail} Sign in there.`);
      if (!tryLock() || (await workersRunning()) > 0) throw new Error("A worker or hold is using this profile. Run signin after it finishes.");
      const chrome = await endpoint();
      if (chrome) {
        if (!(await closeChrome(chrome))) throw new Error("The agent Chrome did not close.");
      } else if (profileProcessRunning()) {
        throw new Error("The agent Chrome is already open. Sign in there, then close its window.");
      }
      if (inVm) closeTunnels();
      launch(false);
      console.log(
        inVm
          ? `The agent Chrome (profile ${PROFILE}) is open for sign-in in ${hostname()}'s Windows VM. Open ${viewerUrl()} in a browser on the tailnet, sign in, then close that Chrome window.`
          : "The agent Chrome is open for sign-in. Sign in, then close its window.",
      );
      return;
    }
    case "hold": {
      if (rest.length > 0) throw new Error(`hold takes no options. ${USAGE}`);
      if (!mayRunHere(false)) throw new Error(`hold runs only on ${AGENT_CHROME_HOST}, where the agent Chrome lives. This is ${hostname()}.`);
      return hold();
    }
    case "status": {
      const holders = await profileSlotHolders();
      const workers = holders.length;
      const held = holders.some((holder) => holder !== "unknown" && holder.hold === true);
      // A hold's own tunnel also reaches Chrome when no run has the shared one open.
      const chrome = (await endpoint(false)) ?? (inVm && held ? await vmEndpointAt(HOLD_BASE) : undefined);
      const open = chrome ? (await pages(chrome.base).catch(() => [])).map(({ title, url }) => ({ title, url })) : [];
      // Without a tunnel the VM itself says whether this profile's Chrome holds its debugging port.
      const debugging = Boolean(chrome) || (inVm && vm("owns-port", VM_PORT) === "yes");
      const allProfiles = await workersAllProfiles();
      const holdFields = held ? { held, ...(inVm ? { holdEndpoint: HOLD_BASE } : {}) } : { held };
      console.log(JSON.stringify({ profile: PROFILE, profileDir, running: debugging || profileProcessRunning(), debugging, workerRunning: workers > 0, workers, ...holdFields, workersAllProfiles: allProfiles, pages: open }, null, 2));
      return;
    }
    case "close": {
      if (!tryLock() || (await workersRunning()) > 0) {
        throw new Error("A worker or hold is using this profile; the last worker closes Chrome when it finishes, and a hold when it stops.");
      }
      const debugging = Boolean(await endpoint());
      const closed = await closeIdleChrome();
      console.log(!debugging ? "The agent Chrome has no debugging port open." : closed ? "Closed the agent Chrome." : "The agent Chrome did not close.");
      return;
    }
    case "watchdog":
      return watchdog(Number(rest[0]), Number(rest[1]), String(rest[2]));
    case "detach":
      spawn(process.execPath, rest, { detached: true, stdio: "ignore" }).unref();
      return;
    default:
      console.error(USAGE);
      process.exit(2);
  }
}

const [command, ...rest] = argv;
try {
  await main(command, rest);
  process.exit(0);
} catch (error) {
  if (command === "run") console.log(JSON.stringify({ status: "error", detail: message(error) }, null, 2));
  else console.error(message(error));
  process.exit(1);
}
