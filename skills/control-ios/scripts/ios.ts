// Drive a physical iPhone or iPad plugged into this Mac through WebDriverAgent (WDA).
// Usage: bun ios.ts <command> [-d <name|udid>] [args]. Run with no command for help.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const WDA_DIR = process.env.WDA_DIR ?? join(homedir(), "Developer", "WebDriverAgent");
const DERIVED = join(WDA_DIR, "build");
const LOGS = join(WDA_DIR, "logs");
const PORT = 8100;

const HELP = `Usage: bun ios.ts <command> [-d <device name or UDID>] [args]

Setup and lifecycle
  devices                      List paired devices, Developer Mode, connection, runner state
  build                        Clone/patch WDA if needed and build it signed for the device
  start                        Build if missing, expired, or lacking the device; start; wait until ready
  stop                         Stop the runner for the device
  status                       Runner reachability, screen size, profile expiry

Seeing the screen
  shot [out.png] [--full]      Screenshot. Resized to screen points so pixel = tap coordinate
  source [--full|--xml]        Labeled on-screen elements with tap centers (--full: whole tree)
  find <text>                  Elements whose label, name, or value contains text, with rects

Acting (coordinates in points, 0,0 top left)
  tap <x> <y>                  Tap a point
  tap-text <text>              Tap the first visible element whose label or name equals text
  swipe <x1> <y1> <x2> <y2> [seconds]
  type <text>                  Type into the focused field
  button <home|volumeUp|volumeDown>
  launch <bundleId>            e.g. com.apple.Preferences, com.apple.MobileSMS, com.apple.mobilesafari
  home | lock | unlock         unlock works only without a passcode

-d may be omitted when exactly one device is connected.`;

type Device = {
  name: string;
  udid: string;
  model: string;
  /** Seen on USB right now. */
  usb: boolean;
  paired: boolean;
  connected: boolean;
  tunnelIp: string | null;
  developerMode: string;
};

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

function run(cmd: string[], opts: { quiet?: boolean } = {}): { code: number; out: string } {
  const p = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
  const out = p.stdout.toString() + p.stderr.toString();
  if (!opts.quiet && p.exitCode !== 0) console.error(out.trim());
  return { code: p.exitCode ?? 1, out };
}

/** iPhones and iPads on USB, keyed by UDID. Covers devices CoreDevice cannot see yet because they never trusted this Mac. */
function usbDevices(): Map<string, string> {
  const out = run(["ioreg", "-p", "IOUSB", "-l", "-w0"], { quiet: true }).out;
  const found = new Map<string, string>();
  for (const block of out.split("+-o ")) {
    const product = block.match(/"USB Product Name" = "(iPhone|iPad)"/)?.[1];
    const serial = block.match(/"USB Serial Number" = "([0-9A-Fa-f]{24}|[0-9A-Fa-f]{40})"/)?.[1];
    if (!product || !serial) continue;
    // 24-hex serials map to UDIDs as 8-16 with a dash; 40-hex serials are the UDID itself.
    found.set(serial.length === 24 ? `${serial.slice(0, 8)}-${serial.slice(8)}` : serial, product);
  }
  return found;
}

function listDevices(): Device[] {
  const dir = mkdtempSync(join(tmpdir(), "ios-"));
  try {
    const file = join(dir, "devices.json");
    const r = run(["xcrun", "devicectl", "list", "devices", "--json-output", file], { quiet: true });
    if (!existsSync(file)) fail(`devicectl failed. Is Xcode installed?\n${r.out}`);
    type Raw = {
      deviceProperties: { name: string; developerModeStatus?: string };
      hardwareProperties: { udid?: string; marketingName?: string; platform: string; reality?: string };
      connectionProperties: { pairingState?: string; tunnelState?: string; tunnelIPAddress?: string };
    };
    const raw = JSON.parse(readFileSync(file, "utf8")) as { result: { devices: Raw[] } };
    const usb = usbDevices();
    const devices: Device[] = raw.result.devices
      .filter((d) => d.hardwareProperties.platform === "iOS" && d.hardwareProperties.reality !== "virtual" && d.hardwareProperties.udid)
      .map((d) => ({
        name: d.deviceProperties.name,
        udid: d.hardwareProperties.udid!,
        model: d.hardwareProperties.marketingName ?? "",
        usb: usb.has(d.hardwareProperties.udid!),
        paired: d.connectionProperties.pairingState === "paired",
        connected: d.connectionProperties.tunnelState === "connected",
        tunnelIp: d.connectionProperties.tunnelIPAddress ?? null,
        developerMode: d.deviceProperties.developerModeStatus ?? "unknown",
      }));
    for (const [udid, product] of usb)
      if (!devices.some((d) => d.udid === udid))
        devices.push({ name: `${product} ${udid}`, udid, model: product, usb: true, paired: false, connected: false, tunnelIp: null, developerMode: "unknown" });
    return devices;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function describe(d: Device): string {
  if (!d.usb && !d.connected) return "not plugged in";
  if (!d.paired) return "plugged in, not trusted";
  return d.connected ? "connected" : "plugged in, tunnel down";
}

function pickDevice(selector: string | undefined, devices = listDevices()): Device {
  const norm = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'");
  if (selector) {
    const hits = devices.filter((d) => d.udid === selector || norm(d.name).includes(norm(selector)));
    if (hits.length === 1) return hits[0]!;
    fail(`${hits.length ? "ambiguous" : "no"} device matching "${selector}". Run: bun ios.ts devices`);
  }
  const present = devices.filter((d) => d.usb || d.connected);
  if (present.length === 1) return present[0]!;
  fail(
    present.length
      ? `several devices plugged in; pass -d <name>: ${present.map((d) => d.name).join(", ")}`
      : "no device plugged in. Connect it by USB and unlock it.",
  );
}

function openXcodeDevices(): void {
  // Xcode's Devices window makes iOS reveal the Developer Mode switch; best effort.
  run(["open", "-a", "Xcode"], { quiet: true });
  Bun.sleepSync(3000);
  run(["osascript", "-e", 'tell application "Xcode" to activate', "-e", 'tell application "System Events" to keystroke "2" using {command down, shift down}'], { quiet: true });
}

function refresh(d: Device): Device {
  return listDevices().find((x) => x.udid === d.udid) ?? d;
}

function liveState(udid: string): Pick<Device, "connected" | "tunnelIp" | "developerMode"> | Record<string, never> {
  const dir = mkdtempSync(join(tmpdir(), "ios-"));
  try {
    const file = join(dir, "details.json");
    run(["xcrun", "devicectl", "device", "info", "details", "--device", udid, "--json-output", file], { quiet: true });
    if (!existsSync(file)) return {};
    const r = (JSON.parse(readFileSync(file, "utf8")) as {
      result?: { deviceProperties?: { developerModeStatus?: string }; connectionProperties?: { tunnelState?: string; tunnelIPAddress?: string } };
    }).result;
    if (!r?.connectionProperties) return {};
    return {
      connected: r.connectionProperties.tunnelState === "connected",
      tunnelIp: r.connectionProperties.tunnelIPAddress ?? null,
      developerMode: r.deviceProperties?.developerModeStatus ?? "unknown",
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Walks the device through trust, Developer Mode, tunnel, and unlock, failing with the user's next step. */
function requireReady(device: Device, opts: { checkLock?: boolean } = {}): string {
  let d = device;
  if (!d.usb && !d.connected) fail(`${d.name} is not plugged in. Connect it by USB and unlock it.`);
  if (!d.paired) {
    console.error(`${d.name} has not trusted this Mac. Unlock it, tap Trust on the prompt, and enter its passcode (waiting up to 2 minutes).`);
    const r = run(["xcrun", "devicectl", "manage", "pair", "--device", d.udid, "--timeout", "120"], { quiet: true });
    d = refresh(d);
    if (!d.paired) fail(`pairing did not finish. Unlock the device, tap Trust, enter the passcode, and rerun.\n${r.out.trim().split("\n").slice(-3).join("\n")}`);
  }
  // The device list caches Developer Mode and the tunnel while the tunnel is down; ask the device itself.
  if (!d.connected || d.developerMode !== "enabled") d = { ...d, ...liveState(d.udid) };
  if (d.developerMode !== "enabled") {
    openXcodeDevices();
    fail(
      `${d.name}: Developer Mode is ${d.developerMode}. Xcode's Devices window is now open, which makes the switch appear. ` +
        "On the device: quit and reopen Settings, go to Privacy & Security, scroll to the bottom, turn on Developer Mode, tap Restart, " +
        "then after the restart unlock it, tap Turn On, and enter the passcode. Rerun when it is back up.",
    );
  }
  if (!d.connected || !d.tunnelIp) fail(`${d.name} is plugged in but its connection is down. Unlock it, replug the cable, and rerun.`);
  const lock = !opts.checkLock ? "" : run(["xcrun", "devicectl", "device", "info", "lockState", "--device", d.udid], { quiet: true }).out;
  if (/passcodeRequired: true/.test(lock)) fail(`${d.name} is locked. Unlock it, set Auto-Lock to Never while you work, and rerun.`);
  return `http://[${d.tunnelIp}]:${PORT}`;
}

function teamId(): string {
  if (process.env.WDA_TEAM) return process.env.WDA_TEAM;
  const r = run(["defaults", "read", "com.apple.dt.Xcode", "IDEProvisioningTeamByIdentifier"], { quiet: true });
  const ids = [...r.out.matchAll(/teamID = (\w+);/g)].map((m) => m[1]!);
  const unique = [...new Set(ids)];
  if (unique.length === 1) return unique[0]!;
  if (unique.length > 1) fail(`several signing teams (${unique.join(", ")}); set WDA_TEAM=<id>`);
  fail(
    "no signing team known to Xcode. Add an Apple ID in Xcode > Settings > Apple Accounts, then open " +
      `${WDA_DIR}/WebDriverAgent.xcodeproj, select target WebDriverAgentRunner > Signing & Capabilities, and pick the Personal Team once.`,
  );
}

function ensureSource(team: string): void {
  if (!existsSync(join(WDA_DIR, "WebDriverAgent.xcodeproj"))) {
    mkdirSync(join(WDA_DIR, ".."), { recursive: true });
    console.error(`Cloning WebDriverAgent into ${WDA_DIR}`);
    const r = run(["git", "clone", "--depth", "1", "-q", "https://github.com/appium/WebDriverAgent.git", WDA_DIR]);
    if (r.code !== 0) fail("git clone failed");
  }
  // Free teams cannot sign the stock com.facebook.* IDs, which another team already owns.
  const pbx = join(WDA_DIR, "WebDriverAgent.xcodeproj", "project.pbxproj");
  const text = readFileSync(pbx, "utf8");
  if (text.includes("com.facebook.WebDriverAgentRunner;")) {
    const prefix = `wda.${team.toLowerCase()}`;
    Bun.write(
      pbx,
      text
        .replaceAll("com.facebook.WebDriverAgentRunner;", `${prefix}.WebDriverAgentRunner;`)
        .replaceAll("com.facebook.WebDriverAgentLib;", `${prefix}.WebDriverAgentLib;`),
    );
  }
}

function xctestrun(): string | null {
  const dir = join(DERIVED, "Build", "Products");
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".xctestrun"))
    .map((f) => join(dir, f))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return files[0] ?? null;
}

type Profile = { expires: Date; devices: string[] };

function profile(): Profile | null {
  const app = join(DERIVED, "Build", "Products", "Debug-iphoneos", "WebDriverAgentRunner-Runner.app");
  const file = join(app, "embedded.mobileprovision");
  if (!existsSync(file)) return null;
  const r = run(["security", "cms", "-D", "-i", file], { quiet: true });
  const exp = r.out.match(/<key>ExpirationDate<\/key>\s*<date>([^<]+)<\/date>/)?.[1];
  const devs = r.out.match(/<key>ProvisionedDevices<\/key>\s*<array>([\s\S]*?)<\/array>/)?.[1] ?? "";
  if (!exp) return null;
  return { expires: new Date(exp), devices: [...devs.matchAll(/<string>([^<]+)<\/string>/g)].map((m) => m[1]!) };
}

const BUILD_HINTS: [RegExp, string][] = [
  [/PLA Update available|Program License Agreement/, "Accept the latest agreement at https://developer.apple.com/account (signed in with the Xcode Apple ID), then rerun."],
  [/requires a development team/, "No team selected. See the 'no signing team' fix: pick the Personal Team once in Xcode."],
  [/Developer Mode is turned off|Timed out waiting for all destinations/, "Turn on Developer Mode on the device, unlock it, and keep it plugged in."],
  [/maximum number of apps for free development profiles/, "Free accounts allow 3 sideloaded apps per device. Delete one from the device and rerun."],
  [/No Accounts|not signed in|Apple ID.*expired/i, "Sign in again under Xcode > Settings > Apple Accounts."],
];

function build(d: Device): void {
  requireReady(d, { checkLock: true });
  const team = teamId();
  ensureSource(team);
  mkdirSync(LOGS, { recursive: true });
  const log = join(LOGS, "build.log");
  console.error(`Building WebDriverAgent for ${d.name} (team ${team}). Takes 1-3 minutes.`);
  const r = run(
    [
      "xcodebuild", "build-for-testing",
      "-project", join(WDA_DIR, "WebDriverAgent.xcodeproj"),
      "-scheme", "WebDriverAgentRunner",
      "-destination", `id=${d.udid}`,
      "-derivedDataPath", DERIVED,
      "-allowProvisioningUpdates", "-allowProvisioningDeviceRegistration",
      `DEVELOPMENT_TEAM=${team}`, "CODE_SIGN_STYLE=Automatic",
    ],
    { quiet: true },
  );
  Bun.write(log, r.out);
  if (r.code === 0 && r.out.includes("** TEST BUILD SUCCEEDED **")) {
    const p = profile();
    console.log(`Built. Signing expires ${p?.expires.toLocaleString() ?? "unknown"}.`);
    return;
  }
  const errors = [...new Set(r.out.split("\n").filter((l) => / error: /.test(l)).map((l) => l.replace(/^.*? error: /, "")))];
  const hint = BUILD_HINTS.find(([re]) => re.test(r.out))?.[1];
  fail(`build failed (full log: ${log})\n${errors.slice(0, 5).join("\n")}${hint ? `\nFix: ${hint}` : ""}`);
}

const RUN_HINTS: [RegExp, string][] = [
  [/Timed out while enabling automation mode/, "iOS did not allow UI automation. Unlock the device, turn on Settings > Developer > Enable UI Automation if it is there, rerun start, and enter the passcode if the device asks."],
  [/Not authorized for performing UI testing actions/, "The device locked or revoked automation. Unlock it, set Auto-Lock to Never, and rerun start."],
  [/invalid code signature|profile has expired|untrusted developer|has not been explicitly trusted/i, "Signing is not accepted. Run build, then start; if it persists, trust the developer under Settings > General > VPN & Device Management."],
  [/Unable to launch|Failed to launch/, "The runner app would not launch. Unlock the device and rerun start."],
];

function runnerPids(udid: string): number[] {
  const r = run(["pgrep", "-f", `test-without-building.*id=${udid}`], { quiet: true });
  return r.out.split("\n").filter(Boolean).map(Number);
}

async function wdaStatus(base: string): Promise<{ ready: boolean; sessionId: string | null } | null> {
  try {
    const res = await fetch(`${base}/status`, { signal: AbortSignal.timeout(3000) });
    const j = (await res.json()) as { value?: { ready?: boolean }; sessionId?: string | null };
    return { ready: j.value?.ready === true, sessionId: j.sessionId ?? null };
  } catch {
    return null;
  }
}

async function start(d: Device): Promise<void> {
  const base = requireReady(d, { checkLock: true });
  if ((await wdaStatus(base))?.ready) {
    console.log(`Already running on ${d.name}: ${base}`);
    return;
  }
  for (const pid of runnerPids(d.udid)) process.kill(pid);
  const p = profile();
  const stale = !xctestrun() || !p || p.expires.getTime() < Date.now() + 3600_000 || !p.devices.includes(d.udid);
  if (stale) build(d);
  const testrun = xctestrun() ?? fail("no .xctestrun after build");
  mkdirSync(LOGS, { recursive: true });
  const log = join(LOGS, `${d.udid}.log`);
  // nohup + detached so the runner outlives this command and the agent session.
  Bun.spawn(
    ["/bin/sh", "-c", `nohup xcodebuild test-without-building -xctestrun "$0" -destination "id=$1" > "$2" 2>&1 &`, testrun, d.udid, log],
    { stdio: ["ignore", "ignore", "ignore"] },
  ).unref();
  console.error(`Starting on ${d.name}. If the device asks for its passcode to allow automation, enter it. Log: ${log}`);
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    await Bun.sleep(2000);
    if ((await wdaStatus(base))?.ready) {
      console.log(`Ready on ${d.name}: ${base}`);
      return;
    }
    const text = existsSync(log) ? readFileSync(log, "utf8") : "";
    const hint = RUN_HINTS.find(([re]) => re.test(text))?.[1];
    if (hint || /\*\* TEST (EXECUTE )?(FAILED|INTERRUPTED) \*\*/.test(text))
      fail(`runner stopped. ${hint ?? "Unlock the device and rerun start."} Log: ${log}`);
  }
  fail(`runner not ready after 120s. Is the device unlocked? Log: ${log}`);
}

async function wda(base: string, method: string, path: string, body?: unknown): Promise<unknown> {
  const res = await fetch(base + path, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  }).catch(() => fail(`cannot reach the runner at ${base}. Run: bun ios.ts start`));
  const j = (await res.json()) as { value?: unknown; sessionId?: string };
  const v = j.value as { error?: string; message?: string } | undefined;
  if (v && typeof v === "object" && "error" in v) fail(`${v.error}: ${v.message?.split("\n")[0]}`);
  return j;
}

async function session(base: string): Promise<string> {
  const s = await wdaStatus(base);
  if (s?.sessionId) return s.sessionId;
  const j = (await wda(base, "POST", "/session", { capabilities: {} })) as { sessionId: string };
  return j.sessionId;
}

async function screenPoints(base: string): Promise<{ width: number; height: number; scale: number }> {
  const j = (await wda(base, "GET", "/wda/screen")) as { value: { screenSize: { width: number; height: number }; scale: number } };
  return { ...j.value.screenSize, scale: j.value.scale };
}

type El = { type: string; label: string; name: string; value: string; rect: { x: number; y: number; width: number; height: number } };

async function findElements(base: string, sid: string, text: string): Promise<El[]> {
  const q = JSON.stringify(text);
  const pred = `(label CONTAINS[c] ${q} OR name CONTAINS[c] ${q} OR value CONTAINS[c] ${q}) AND visible == 1`;
  const j = (await wda(base, "POST", `/session/${sid}/elements`, { using: "predicate string", value: pred })) as {
    value: { ELEMENT: string }[];
  };
  const out: El[] = [];
  for (const { ELEMENT: id } of j.value.slice(0, 25)) {
    const attr = async (a: string) =>
      String(((await wda(base, "GET", `/session/${sid}/element/${id}/attribute/${a}`)) as { value: unknown }).value ?? "");
    const rect = ((await wda(base, "GET", `/session/${sid}/element/${id}/rect`)) as { value: El["rect"] }).value;
    out.push({ type: await attr("type"), label: await attr("label"), name: await attr("name"), value: await attr("value"), rect });
  }
  return out;
}

/** Keeps elements that carry a label, identifier, or value, one per line, with their tap center. */
function compactSource(tree: string): string {
  const out: string[] = [];
  for (const line of tree.split("\n")) {
    const m = line.match(/^\s*[→]?(\w+), 0x[0-9a-f]+, \{\{([\d.-]+), ([\d.-]+)\}, \{([\d.]+), ([\d.]+)\}\}(.*)$/);
    if (!m || !/label:|identifier:|value:/.test(m[6]!)) continue;
    const [x, y, w, h] = [m[2], m[3], m[4], m[5]].map(Number) as [number, number, number, number];
    if (w === 0 || h === 0) continue;
    const attrs = m[6]!.replace(/^,\s*/, "").replace(/, (Selected|Disabled|Enabled)\b/g, " $1");
    out.push(`${m[1]} @${Math.round(x + w / 2)},${Math.round(y + h / 2)}  ${attrs}`);
  }
  return out.join("\n") || "No labeled elements on screen. Try: source --full";
}

function num(s: string | undefined, what: string): number {
  const n = Number(s);
  if (s === undefined || Number.isNaN(n)) fail(`expected a number for ${what}`);
  return n;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const di = argv.findIndex((a) => a === "-d" || a === "--device");
  const selector = di >= 0 ? argv[di + 1] : undefined;
  if (di >= 0) argv.splice(di, 2);
  const [cmd, ...args] = argv;

  switch (cmd) {
    case undefined:
    case "help":
    case "--help":
    case "-h":
      console.log(HELP);
      return;
    case "devices": {
      const devs = listDevices().map((d) => (d.usb && d.paired && !d.connected ? { ...d, ...liveState(d.udid) } : d));
      if (!devs.length) console.log("No paired iOS devices. Plug one in, unlock it, and tap Trust.");
      for (const d of devs) {
        const running = d.tunnelIp ? (await wdaStatus(`http://[${d.tunnelIp}]:${PORT}`))?.ready : false;
        console.log(
          `${d.name}\t${d.model}\t${d.udid}\t${describe(d)}\tdeveloper mode: ${d.developerMode}\trunner: ${running ? "ready" : "stopped"}`,
        );
      }
      return;
    }
  }

  const commands = ["build", "start", "stop", "status", "shot", "source", "find", "tap", "tap-text", "swipe", "type", "button", "launch", "home", "lock", "unlock"];
  if (!commands.includes(cmd)) fail(`unknown command "${cmd}". Run with --help.`);
  const device = pickDevice(selector);
  switch (cmd) {
    case "build":
      return build(device);
    case "start":
      return start(device);
    case "stop": {
      const pids = runnerPids(device.udid);
      for (const pid of pids) process.kill(pid);
      console.log(pids.length ? `Stopped runner for ${device.name}.` : `No runner process for ${device.name}.`);
      return;
    }
  }

  const base = requireReady(device);
  switch (cmd) {
    case "status": {
      const s = await wdaStatus(base);
      const p = profile();
      console.log(`device: ${device.name} (${device.udid})`);
      console.log(`runner: ${s?.ready ? `ready at ${base}` : "not running"}`);
      if (s?.ready) {
        const sc = await screenPoints(base);
        console.log(`screen: ${sc.width} x ${sc.height} points, scale ${sc.scale}`);
      }
      console.log(
        `signing: ${p ? `expires ${p.expires.toLocaleString()}${p.devices.includes(device.udid) ? "" : " (this device not in profile; start will rebuild)"}` : "not built"}`,
      );
      return;
    }
    case "shot": {
      const full = args.includes("--full");
      const out = args.find((a) => !a.startsWith("--")) ?? join(mkdtempSync(join(tmpdir(), "ios-shot-")), "screen.png");
      const j = (await wda(base, "GET", "/screenshot")) as { value: string };
      await Bun.write(out, Buffer.from(j.value, "base64"));
      if (!full) {
        const sc = await screenPoints(base);
        const dims = run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", out], { quiet: true }).out;
        const pw = Number(dims.match(/pixelWidth: (\d+)/)?.[1]);
        const ph = Number(dims.match(/pixelHeight: (\d+)/)?.[1]);
        const [w, h] = (pw > ph) === (sc.width > sc.height) ? [sc.width, sc.height] : [sc.height, sc.width];
        run(["sips", "-z", String(h), String(w), out], { quiet: true });
        console.log(`${out}\t${w}x${h} (1 pixel = 1 point; tap coordinates match image pixels)`);
      } else console.log(out);
      return;
    }
    case "source": {
      const fmt = args.includes("--xml") ? "xml" : "description";
      const j = (await wda(base, "GET", `/source?format=${fmt}`)) as { value: string };
      console.log(fmt === "xml" || args.includes("--full") ? j.value : compactSource(j.value));
      return;
    }
    case "find": {
      const text = args.join(" ") || fail("find needs text");
      const els = await findElements(base, await session(base), text);
      if (!els.length) console.log("No visible matches.");
      for (const e of els) {
        const r = e.rect;
        console.log(
          `${e.type}\tlabel=${JSON.stringify(e.label)}\tname=${JSON.stringify(e.name)}${e.value ? `\tvalue=${JSON.stringify(e.value)}` : ""}\tcenter=${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}\trect=${r.x},${r.y},${r.width}x${r.height}`,
        );
      }
      return;
    }
    case "tap": {
      const sid = await session(base);
      await wda(base, "POST", `/session/${sid}/wda/tap`, { x: num(args[0], "x"), y: num(args[1], "y") });
      console.log("ok");
      return;
    }
    case "tap-text": {
      const text = args.join(" ") || fail("tap-text needs text");
      const sid = await session(base);
      const j = (await wda(base, "POST", `/session/${sid}/elements`, {
        using: "predicate string",
        value: `(label == ${JSON.stringify(text)} OR name == ${JSON.stringify(text)}) AND visible == 1`,
      })) as { value: { ELEMENT: string }[] };
      const id = j.value[0]?.ELEMENT ?? fail(`no visible element labeled ${JSON.stringify(text)}. Try: find ${text}`);
      await wda(base, "POST", `/session/${sid}/element/${id}/click`, {});
      console.log(`tapped ${JSON.stringify(text)}${j.value.length > 1 ? ` (first of ${j.value.length} matches)` : ""}`);
      return;
    }
    case "swipe": {
      const sid = await session(base);
      await wda(base, "POST", `/session/${sid}/wda/dragfromtoforduration`, {
        fromX: num(args[0], "x1"), fromY: num(args[1], "y1"), toX: num(args[2], "x2"), toY: num(args[3], "y2"),
        duration: args[4] === undefined ? 0.2 : num(args[4], "seconds"),
      });
      console.log("ok");
      return;
    }
    case "type": {
      const text = args.join(" ") || fail("type needs text");
      const sid = await session(base);
      await wda(base, "POST", `/session/${sid}/wda/keys`, { value: [text] });
      console.log("ok");
      return;
    }
    case "button": {
      const sid = await session(base);
      await wda(base, "POST", `/session/${sid}/wda/pressButton`, { name: args[0] ?? fail("button needs a name") });
      console.log("ok");
      return;
    }
    case "launch": {
      const sid = await session(base);
      await wda(base, "POST", `/session/${sid}/wda/apps/launch`, { bundleId: args[0] ?? fail("launch needs a bundle ID") });
      console.log("ok");
      return;
    }
    case "home":
    case "lock":
    case "unlock":
      await wda(base, "POST", `/wda/${cmd === "home" ? "homescreen" : cmd}`);
      console.log("ok");
      return;
    default:
      fail(`unknown command "${cmd}". Run with --help.`);
  }
}

await main();
