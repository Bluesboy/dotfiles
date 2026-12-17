import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import autoStatus from "../extensions/auto-status.ts";

test("auto status keeps only the label and other statuses pass through", () => {
	process.env.PI_CODING_AGENT_DIR = "/nonexistent";
	type Handler = (event: unknown, ctx: ExtensionContext) => void;
	const handlers = new Map<string, Handler>();
	autoStatus({ on: (event: string, handler: Handler) => handlers.set(event, handler) } as unknown as ExtensionAPI);
	const statuses = new Map<string, string | undefined>();
	const ui = { setStatus: (key: string, value?: string) => statuses.set(key, value) };
	const ctx = { mode: "tui", ui } as unknown as ExtensionContext;
	handlers.get("session_start")!({}, ctx);
	ui.setStatus("pi-auto", "\x1b[32mauto\x1b[0m · litellm/jev");
	assert.equal(statuses.get("pi-auto"), "auto");
	ui.setStatus("context-bar", "42%");
	assert.equal(statuses.get("context-bar"), "42%");
	ui.setStatus("pi-auto", undefined);
	assert.equal(statuses.get("pi-auto"), undefined);
});
