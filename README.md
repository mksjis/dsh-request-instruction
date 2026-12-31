# dsh-request-instruction

Per-session fixed instruction for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH).

## What it does

- Adds a compact **Instruction** (固定指令) control with a direct on/off switch to the composer's left tool row.
- Clicking the switch enables or disables the saved instruction immediately; clicking the label opens a dialog to edit the instruction text.
- Adds the instruction as hidden runtime prompt context for the model, wrapped in clear 【固定指令】 start/end markers. It is not shown in the chat transcript and is not a system-role prompt section.
- Subagents spawned from a conversation inherit that conversation's fixed instruction automatically through their `parentSession` ancestry.
- Stores settings per session id in a durable profile storage domain, so different sessions stay independent and settings survive DSH restarts.
- Is disabled and empty by default. Earlier prompt text already stored in the conversation history is not deleted when the instruction is turned off.

## Install

```sh
dsh plugin --profile <profile> add dsh-request-instruction
```

Or install the local directory from **Plugins → Add plugin**.

Requires DSH `0.3.0-rc.5` or newer within the `0.3.x` line.

## Usage

1. Click the switch beside **固定指令 / Instruction** in the composer's left tool row to toggle an existing instruction immediately.
2. Click the label to open the dialog, enter or edit the text, and click **保存 / Save**. If no text exists yet, using the switch opens the editor so you can fill it in.
3. From the next request onward, the fixed instruction block is delivered to the model as hidden runtime context in that session. The switch position and tooltip show whether it is active.

The plugin makes no network requests and adds no tools or model calls. Settings are stored only in the profile's storage domain.

## License

MIT
