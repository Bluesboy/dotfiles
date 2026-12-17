import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import thinkingExtension, { modelThinkingStatus, thinkingStatus } from "../extensions/thinking-status.ts";

test("thinking status formats every effort level", () => {
	for (const [level, label] of Object.entries({ off: "off", minimal: "min", low: "low", medium: "med", high: "high", xhigh: "xhigh", max: "max" })) {
		assert.equal(thinkingStatus(level), label);
	}
	assert.equal(thinkingStatus("future"), "future");
});

test("model status puts the effort in parentheses after the model name", () => {
	assert.equal(modelThinkingStatus("deepseek", "med", false), "deepseek (med)");
	assert.equal(modelThinkingStatus("Claude Opus", "low", false), "Opus (low)");
	assert.equal(modelThinkingStatus("deepseek", "xhigh", true), "\uEC19 deepseek (xhigh)");
});

test("status follows startup, model and effort changes; shutdown clears it", () => {
	process.env.POWERLINE_NERD_FONTS = "0";
	type Handler = (event: unknown, ctx: ExtensionContext) => void;
	const handlers = new Map<string, Handler>();
	const statuses = new Map<string, string | undefined>();
	let level: ReturnType<ExtensionAPI["getThinkingLevel"]> = "medium";
	let model: { id: string; name: string } = { id: "deepseek", name: "deepseek" };
	thinkingExtension({
		on: (event: string, handler: Handler) => handlers.set(event, handler),
		getThinkingLevel: () => level,
	} as unknown as ExtensionAPI);
	const ctx = {
		mode: "tui",
		model,
		ui: { setStatus: (key: string, value?: string) => statuses.set(key, value) },
	} as unknown as ExtensionContext;
	handlers.get("session_start")!({}, ctx);
	assert.equal(statuses.get("model-thinking"), "deepseek (med)");
	level = "low";
	handlers.get("model_select")!({}, ctx);
	assert.equal(statuses.get("model-thinking"), "deepseek (low)");
	model = { id: "chatgpt-gpt-6.1-terra", name: "chatgpt-gpt-6.1-terra" };
	ctx.model = model as ExtensionContext["model"];
	level = "high";
	handlers.get("thinking_level_select")!({}, ctx);
	assert.equal(statuses.get("model-thinking"), "chatgpt-gpt-6.1-terra (high)");
	handlers.get("session_shutdown")!({}, ctx);
	assert.equal(statuses.get("model-thinking"), undefined);
	statuses.clear();
	const nonInteractive = { mode: "print" } as ExtensionContext;
	for (const handler of handlers.values()) handler({}, nonInteractive);
	assert.equal(statuses.size, 0);
});
