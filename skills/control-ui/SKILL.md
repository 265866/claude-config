---
name: control-ui
description: Build or adapt a local browser/CDP harness to drive and inspect a web, IDE, or Electron UI. Use for local UI verification, screenshots, accessibility snapshots, perf profiles, visual diffs, or reproducing UI bugs, including when a host app's browser-preview tool is off. Use agent-chrome for sites that need the user's sign-in or block plain fetching.
---

# Control UI

Verify UI behavior with evidence from a real browser. Reuse the repo's own Playwright, browser, or Electron harness first. Otherwise use an available MCP browser tool that runs its own browser, or a local harness around the app's dev server or Chromium debug port. When a host app's browser-preview tool is off or missing, do not retry it. Use the repo's harness or the web harness below instead. Never point automation at the user's own browser profiles or at the agent Chrome's `agent-chrome` profile, which holds the user's sign-ins.

## Local verification

1. Start the app with the repo's documented dev command.
2. Look for existing harnesses: Playwright tests, Cypress specs, Storybook, browser scripts, Electron launch scripts, or snapshot tools.
3. For a web app, connect to the local URL. For Electron or Chromium, enable a remote debugging port when supported.
4. Select the page by stable app markers, not by tab order.
5. Prefer accessibility roles, labels, and stable `data-*` selectors over coordinates.

## Web harness

If the repo already has Playwright, a one-off probe looks like this:

```javascript
import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto("http://127.0.0.1:<port>");
await page.getByRole("button", { name: /submit/i }).click();
await page.screenshot({ path: "<absolute-evidence-dir>/ui-harness-after.png", fullPage: true });
await browser.close();
```

Add Playwright as a project dependency only when the project should keep the probe. Otherwise install `playwright-core` in a temporary directory outside the project, run the script from there, and change the import to `playwright-core`. Pass `channel: "chrome"` or `channel: "msedge"` to `chromium.launch` to use an installed browser with a temporary profile, and fall back to `executablePath` when the channel is not found. With no installed Chrome or Edge, set `PLAYWRIGHT_BROWSERS_PATH` to the temporary directory and install Chromium there.

Install system libraries only when the browser cannot start without them. Playwright's dependency install is Debian and Ubuntu only. Other Linux distributions use their own package manager. Never run it on Windows or macOS. Run `sudo -n apt-get update` first, because the dry run fails on empty package lists. Then, from the throwaway install's directory, run `bunx playwright-core install-deps --dry-run chromium`. It exits 1 both when packages are missing and when apt fails, so take packages only from its `Missing system dependencies (N):` list. Preview and install them with the Debian and Ubuntu steps in [references/installs.md](${CLAUDE_SKILL_DIR}/../../references/installs.md#package-installs), adding `--no-install-recommends` to both commands as Playwright does.

## CDP harness

For Electron or a Chromium app launched with `--remote-debugging-port=<port>`, connect over CDP:

```javascript
import { chromium } from "playwright";

const browser = await chromium.connectOverCDP("http://127.0.0.1:<debug-port>");
const pages = browser.contexts().flatMap((context) => context.pages());
let page;
for (const candidate of pages) {
  if (await candidate.locator("<app-root-selector>").count()) {
    page = candidate;
    break;
  }
}

if (!page) {
  console.log(await Promise.all(pages.map(async (p) => ({
    title: await p.title(),
    url: p.url(),
  }))));
  throw new Error("No matching app page found");
}

await page.screenshot({ path: "<absolute-evidence-dir>/ui-harness-cdp.png", fullPage: true });
await browser.close();
```

Replace `<app-root-selector>` with a stable marker from the current repo, such as a root app node, landmark, or product-specific `data-*` attribute. When several windows share the port, add a negative marker if needed to exclude the wrong surface.

Use raw CDP only when Playwright's APIs fall short, such as for CPU profiles, traces, heap snapshots with forced GC, or network throttling. Profiles explain where time goes. Take a reported number from untraced runs, and vet it with the **benchmark-checklist** skill.

## Interaction loop

1. Capture a snapshot or screenshot before acting.
2. Choose a target from the latest page structure. Do not reuse element references from before a navigation or structural change.
3. Perform exactly one action: click, type, keypress, drag, scroll, navigate, or resize. Click by coordinates only right after a fresh screenshot.
4. Capture a fresh snapshot or screenshot and verify the expected state change.
5. Save before/after artifacts when visual correctness matters, when the fix needs failing-before evidence, or when the user asked for proof. Capture the before state before you change anything. In a privacy-sensitive workspace, store no screenshots or heap snapshots unless the user explicitly agrees.

## Guardrails

- Keep test data local and disposable.
- Discover the current repo's selectors, ports, and script paths. Do not copy them from another repository.
- Bound every wait by an observable ready condition and a timeout. Supervise every background server or probe with an output or completion check.
- Clean up only the dev servers, debug sessions, and temporary profiles this run created. Keep evidence at its named path and confirm it survives teardown.
- Keep external navigation and interaction within the task.
