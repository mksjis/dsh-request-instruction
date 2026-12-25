# dsh-request-instruction

Per-session fixed instruction for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH).

## What it does

- Adds a compact **Instruction** (固定指令) button to the composer's left tool row.
- Opens a dialog to edit, enable, or disable a fixed instruction for the current session.
- Registers one system-prompt section on each live Agent. The section returns the instruction when enabled and non-empty, and an empty string otherwise, so turning the instruction off supersedes it from the next request onward.
- Stores settings per session id in a profile storage domain, so different sessions stay independent.
- Is disabled and empty by default. Earlier prompt text already stored in the conversation history is not deleted when the instruction is turned off.

## Install

```sh
dsh plugin --profile <profile> add dsh-request-instruction
```

Or install the local directory from **Plugins → Add plugin**.

Requires DSH `0.3.0-rc.5` or newer within the `0.3.x` line.

## Usage

1. Click **固定指令 / Instruction** in the composer's left tool row.
2. Enable the switch, enter the fixed instruction, and click **保存 / Save**.
3. From the next request onward, the instruction is part of that session's system prompt. The button's status dot and tooltip show whether it is active.

The plugin makes no network requests and adds no tools or model calls. Settings are stored only in the profile's storage domain.

## License

MIT
