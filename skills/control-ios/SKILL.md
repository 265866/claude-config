---
name: control-ios
description: Control a physical iPhone or iPad plugged into this Mac by USB (screenshots, taps, typing, opening apps) through a WebDriverAgent runner signed with the user's Apple ID. Use when the user asks to control, automate, screenshot, or set up a real iPhone or iPad, including a family member's; for iOS Simulators use T3 Code's device tools.
---

# Control a physical iPhone or iPad

Every command goes through `bun "${CLAUDE_SKILL_DIR}/scripts/ios.ts" <command> [-d <name or UDID>]`; `--help` lists them all. `-d` may be omitted when one device is plugged in. The build, runner logs, and WebDriverAgent checkout live in `~/Developer/WebDriverAgent` (override with `WDA_DIR`).

## Connect

Run `devices`, then `start`. `start` takes the device as far as it can and stops with the user's next step when it needs them:

- Plugged in but never trusted: it starts pairing and waits two minutes for the user to unlock, tap Trust, and enter the passcode.
- Developer Mode off: it opens Xcode's Devices window, which makes the switch appear, and prints the steps.
- Locked: it says so. The runner also loses its permission when the device locks, so ask the user to set Auto-Lock to Never while you work.
- New device, expired signing, or no build: it rebuilds, registering the device to the user's team.
- First run on a device: iOS may ask for the passcode to allow automation. If it times out instead, the error names the fix.

Relay each printed step to the user word for word, wait for them, and rerun `start`. Run `start` again after a replug, a lock, or a "cannot reach the runner" error. The runner answers only over the USB tunnel, so the cable stays in. `stop` ends it.

## Steps only the user can do

Besides the device prompts above, a new Mac or Apple ID needs two one-time steps, and the build error names whichever is missing:

- Sign in under Xcode > Settings > Apple Accounts. If the script then reports no signing team, open `~/Developer/WebDriverAgent/WebDriverAgent.xcodeproj`, select target WebDriverAgentRunner > Signing & Capabilities, and have the user pick their team once.
- On a license (PLA) error, the user accepts the agreement at https://developer.apple.com/account. It is a legal agreement, so never accept it for them.

## Drive it

Loop: `shot`, read the image, act, `shot` again to confirm. `shot` scales the image to screen points, so a pixel position in it is a tap coordinate. Prefer `tap-text <label>`, or `source` and `find <text>`, which print each element's tap center, over guessing coordinates from the image. `type` writes into the focused field, so tap the field first.

The device usually belongs to someone else and shows their messages, photos, and accounts. Act only within the request, and do not quote or summarize private content the task does not need. Sending a message, placing a call, buying, deleting, or changing a passcode, Apple ID, or security setting on the device is ask-first under CLAUDE.md.

## Remove it

When the user wants it gone: `stop -d <device>`, then on the device delete the WebDriverAgentRunner app, turn Developer Mode off, and restore Auto-Lock. Delete `~/Developer/WebDriverAgent` only when no device needs it any more.
