import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const STATUS_KEY = "model-thinking";
const LABELS: Record<string, string> = { off: "off", minimal: "min", low: "low", medium: "med", high: "high", xhigh: "xhigh", max: "max" };
const MODEL_ICON = "\uEC19";

function hasNerdFonts(): boolean {
	if (process.env.POWERLINE_NERD_FONTS === "1") return true;
	if (process.env.POWERLINE_NERD_FONTS === "0") return false;
	if (process.env.GHOSTTY_RESOURCES_DIR) return true;
	const term = (process.env.TERM_PROGRAM ?? process.env.TERM ?? "").toLowerCase();
	return ["iterm", "wezterm", "kitty", "ghostty", "alacritty", "kaku"].some((name) => term.includes(name));
}

export function thinkingStatus(level: string): string {
	return LABELS[level] ?? level;
}

export function modelThinkingStatus(modelName: string, level: string, nerdFonts = hasNerdFonts()): string {
	const name = modelName.startsWith("Claude ") ? modelName.slice(7) : modelName;
	return `${nerdFonts ? `${MODEL_ICON} ` : ""}${name} (${thinkingStatus(level)})`;
}

export default function (pi: ExtensionAPI): void {
	const update = (_event: unknown, ctx: ExtensionContext): void => {
		if (ctx.mode !== "tui") return;
		const modelName = ctx.model?.name || ctx.model?.id || "no-model";
		ctx.ui.setStatus(STATUS_KEY, modelThinkingStatus(modelName, pi.getThinkingLevel()));
	};
	pi.on("session_start", update);
	pi.on("model_select", update);
	pi.on("thinking_level_select", update);
	pi.on("session_shutdown", (_event, ctx) => {
		if (ctx.mode === "tui") ctx.ui.setStatus(STATUS_KEY, undefined);
	});
}
