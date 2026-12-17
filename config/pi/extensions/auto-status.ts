import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const STATUS_KEY = "pi-auto";
const LABEL = "auto";

type StatusUi = { setStatus: (key: string, text: string | undefined) => void };

function autoEnabledAtStartup(): boolean {
	const agentDir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
	try {
		const settings = JSON.parse(readFileSync(join(agentDir, "pi-auto.json"), "utf8"));
		return typeof settings === "object" && settings !== null && settings.defaultEnabled !== false;
	} catch {
		return false;
	}
}

/** pi-auto publishes "auto · provider/id"; the backend is fixed here, so keep only "auto". */
export default function (pi: ExtensionAPI): void {
	const patched = new WeakSet<object>();

	const patch = (ctx: ExtensionContext): boolean => {
		if (ctx.mode !== "tui" || patched.has(ctx.ui)) return false;
		const ui = ctx.ui as unknown as StatusUi;
		const setStatus = ui.setStatus.bind(ui);
		ui.setStatus = (key, text) => {
			setStatus(key, key === STATUS_KEY && text !== undefined ? LABEL : text);
		};
		patched.add(ctx.ui);
		return true;
	};

	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		const firstPatch = patch(ctx);
		// pi-auto may have published its status before this extension patched the UI.
		if (firstPatch && autoEnabledAtStartup()) ctx.ui.setStatus(STATUS_KEY, LABEL);
	});
}
