/**
 * Read LiteLLM Skills Gateway skill bodies on demand.
 *
 * The gateway's prompt section lists skill names and descriptions only, so the
 * SKILL.md text stays in the proxy. This extension exposes it as a tool:
 * `get_skill({ name })` fetches `/skill-hub/skills/<name>/content`, and
 * `get_skill({ name, file })` reads a supporting file (references/, scripts/)
 * from the skill archive at `/skill-hub/skills/<name>/archive`. Archives are
 * unzipped in memory; nothing is cached on disk, so the proxy database remains
 * the only source.
 */
import { inflateRawSync } from "node:zlib";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_FILE_BYTES = 200 * 1024;

interface GatewayAuth {
	baseUrl: string;
	apiKey: string;
	headers?: Record<string, string>;
}

interface CachedText {
	text: string;
	fetchedAt: number;
}

interface SkillArchive {
	files: Map<string, Buffer>;
	fetchedAt: number;
}

const skillCache = new Map<string, CachedText>();
const archiveCache = new Map<string, SkillArchive>();

function normalizeBaseUrl(value: string): string {
	return value.trim().replace(/\/+$/, "");
}

function fresh(entry: { fetchedAt: number } | undefined, now: number): boolean {
	return entry !== undefined && now - entry.fetchedAt < CACHE_TTL_MS;
}

async function gatewayAuth(ctx: ExtensionContext): Promise<GatewayAuth | undefined> {
	const provider = ctx.model?.provider;
	if (!provider || !ctx.modelRegistry) return undefined;
	const auth = await ctx.modelRegistry.getProviderAuth(provider);
	if (!auth) return undefined;
	const apiKey = auth.auth.apiKey;
	const baseUrl = auth.auth.baseUrl ?? auth.env?.LITELLM_BASE_URL ?? ctx.modelRegistry.getProvider(provider)?.baseUrl;
	if (!baseUrl || !apiKey) return undefined;
	const headers = Object.fromEntries(
		Object.entries(auth.auth.headers ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
	);
	return {
		baseUrl: normalizeBaseUrl(baseUrl),
		apiKey,
		headers: Object.keys(headers) > 0 ? headers : undefined,
	};
}

async function gatewayFetch(auth: GatewayAuth, path: string, accept: string, signal?: AbortSignal): Promise<Response> {
	const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
	return fetch(`${auth.baseUrl}${path}`, {
		headers: { ...auth.headers, Authorization: `Bearer ${auth.apiKey}`, Accept: accept },
		signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
	});
}

async function listSkills(auth: GatewayAuth, signal?: AbortSignal): Promise<string> {
	const response = await gatewayFetch(auth, "/skill-hub/skills", "application/json", signal);
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const body = (await response.json()) as { skills?: Array<{ name?: string; description?: string }> };
	const skills = (body.skills ?? []).filter((skill) => typeof skill.name === "string");
	if (skills.length === 0) return "No LiteLLM skills are registered.";
	return skills.map((skill) => `- ${skill.name}: ${skill.description ?? ""}`.trimEnd()).join("\n");
}

async function readSkill(auth: GatewayAuth, name: string, signal?: AbortSignal): Promise<string> {
	const cached = skillCache.get(name);
	if (fresh(cached, Date.now())) return cached.text;
	const response = await gatewayFetch(auth, `/skill-hub/skills/${encodeURIComponent(name)}/content`, "text/markdown", signal);
	if (response.status === 404) {
		throw new Error(`LiteLLM has no skill body for "${name}" (the entry may carry metadata only)`);
	}
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const text = await response.text();
	if (!text.trim()) throw new Error(`LiteLLM returned an empty skill body for "${name}"`);
	skillCache.set(name, { text, fetchedAt: Date.now() });
	return text;
}

/**
 * Minimal ZIP reader: central directory walk plus stored/deflate entries.
 * Skill archives are small (10 MiB cap on the gateway), so ZIP64 is not handled.
 */
function parseZip(buffer: Buffer): Map<string, Buffer> {
	const files = new Map<string, Buffer>();
	const minimumEocd = 22;
	let eocd = -1;
	for (let offset = buffer.length - minimumEocd; offset >= 0 && offset >= buffer.length - 66 * 1024; offset--) {
		if (buffer.readUInt32LE(offset) === 0x06054b50) {
			eocd = offset;
			break;
		}
	}
	if (eocd < 0) throw new Error("skill archive is not a valid ZIP file");
	const entries = buffer.readUInt16LE(eocd + 10);
	let pointer = buffer.readUInt32LE(eocd + 16);
	for (let index = 0; index < entries; index++) {
		if (pointer + 46 > buffer.length || buffer.readUInt32LE(pointer) !== 0x02014b50) {
			throw new Error("skill archive has a corrupt central directory");
		}
		const method = buffer.readUInt16LE(pointer + 10);
		const compressedSize = buffer.readUInt32LE(pointer + 20);
		const nameLength = buffer.readUInt16LE(pointer + 28);
		const extraLength = buffer.readUInt16LE(pointer + 30);
		const commentLength = buffer.readUInt16LE(pointer + 32);
		const localOffset = buffer.readUInt32LE(pointer + 42);
		const name = buffer.toString("utf8", pointer + 46, pointer + 46 + nameLength);
		pointer += 46 + nameLength + extraLength + commentLength;
		if (name.endsWith("/")) continue;
		if (buffer.readUInt32LE(localOffset) !== 0x04034b50) {
			throw new Error(`skill archive has a corrupt local header for ${name}`);
		}
		const dataStart =
			localOffset + 30 + buffer.readUInt16LE(localOffset + 26) + buffer.readUInt16LE(localOffset + 28);
		const raw = buffer.subarray(dataStart, dataStart + compressedSize);
		if (method === 0) files.set(name, Buffer.from(raw));
		else if (method === 8) files.set(name, inflateRawSync(raw));
	}
	return files;
}

async function readArchive(auth: GatewayAuth, name: string, signal?: AbortSignal): Promise<SkillArchive> {
	const cached = archiveCache.get(name);
	if (fresh(cached, Date.now())) return cached as SkillArchive;
	const response = await gatewayFetch(auth, `/skill-hub/skills/${encodeURIComponent(name)}/archive`, "application/zip", signal);
	if (response.status === 404) {
		throw new Error(`LiteLLM has no archive for "${name}" (the skill was registered without files)`);
	}
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const archive: SkillArchive = {
		files: parseZip(Buffer.from(await response.arrayBuffer())),
		fetchedAt: Date.now(),
	};
	archiveCache.set(name, archive);
	return archive;
}

function normalizeEntryPath(value: string): string {
	const trimmed = value.trim().replace(/^\.\//, "");
	if (!trimmed || trimmed.startsWith("/") || trimmed.split("/").includes("..")) {
		throw new Error(`"${value}" is not a relative path inside the skill archive`);
	}
	return trimmed;
}

function renderArchiveListing(name: string, archive: SkillArchive): string {
	const entries = [...archive.files.keys()]
		.filter((entry) => entry !== "SKILL.md")
		.map((entry) => `- ${entry} (${archive.files.get(entry)?.length ?? 0} bytes)`)
		.sort();
	if (entries.length === 0) return `Skill "${name}" ships only SKILL.md.`;
	return [`Supporting files in "${name}":`, ...entries].join("\n");
}

export default function (pi: ExtensionAPI): void {
	if (process.env.LITELLM_SKILL_BODIES === "off") return;

	pi.registerTool({
		name: "get_skill",
		label: "Get Skill",
		description:
			"Read a LiteLLM Skills Gateway skill: its SKILL.md, one supporting file from the skill archive, or the list of registered skills.",
		promptSnippet: "Read a LiteLLM skill body or one of its supporting files, or list registered skills",
		promptGuidelines: [
			"Use get_skill with a skill name to read that skill's instructions before applying it, and get_skill without a name to see what skills exist.",
			"When a SKILL.md refers to a supporting file such as references/example.md, read it with get_skill and the same name plus file; pass listFiles to see what the archive contains.",
		],
		parameters: Type.Object({
			name: Type.Optional(Type.String({ description: "Skill name, for example ansible-validator" })),
			file: Type.Optional(
				Type.String({ description: "Supporting file path inside the skill archive, for example references/common_errors.md" }),
			),
			listFiles: Type.Optional(
				Type.Boolean({ description: "List the supporting files shipped with the skill instead of reading one" }),
			),
		}),

		async execute(_toolCallId, params, signal, _onUpdate, ctx) {
			const auth = await gatewayAuth(ctx);
			const name = params.name?.trim();
			if (!auth) {
				return {
					content: [{ type: "text" as const, text: "No LiteLLM gateway credentials for the current provider." }],
					details: { error: "no-auth" },
				};
			}
			if ((params.file || params.listFiles) && !name) {
				return {
					content: [{ type: "text" as const, text: "get_skill needs a skill name to read a supporting file." }],
					details: { error: "missing-name" },
				};
			}
			try {
				if (!name) {
					const text = await listSkills(auth, signal);
					return { content: [{ type: "text" as const, text }], details: { skill: null, bytes: text.length } };
				}
				if (params.listFiles) {
					const archive = await readArchive(auth, name, signal);
					const text = renderArchiveListing(name, archive);
					return { content: [{ type: "text" as const, text }], details: { skill: name, files: archive.files.size } };
				}
				if (params.file) {
					const entry = normalizeEntryPath(params.file);
					const archive = await readArchive(auth, name, signal);
					const data = archive.files.get(entry);
					if (!data) {
						throw new Error(`"${entry}" is not in the archive of "${name}"; ${renderArchiveListing(name, archive)}`);
					}
					if (data.length > MAX_FILE_BYTES) {
						throw new Error(`"${entry}" is ${data.length} bytes, above the ${MAX_FILE_BYTES}-byte limit`);
					}
					const text = data.toString("utf8");
					if (text.includes("\u0000")) throw new Error(`"${entry}" looks like a binary file`);
					return {
						content: [{ type: "text" as const, text }],
						details: { skill: name, file: entry, bytes: text.length },
					};
				}
				const text = await readSkill(auth, name, signal);
				return { content: [{ type: "text" as const, text }], details: { skill: name, bytes: text.length } };
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				return {
					content: [{ type: "text" as const, text: `get_skill failed for ${name ?? "list"}: ${message}` }],
					details: { skill: name ?? null, error: message },
				};
			}
		},
	});
}