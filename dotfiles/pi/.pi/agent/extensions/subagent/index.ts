// Based-on: ✨ vibe coding ✨, Pi example subagent extension, github:amosblomqvist/pi-subagents

/**
 * Subagent Extension
 * ==================
 *
 * Ajoute l'outil `subagent` : il confie une tâche à un agent spécialisé, lancé
 * dans un processus `pi` séparé. Seule sa réponse finale revient dans la
 * session principale, ce qui économise le contexte.
 *
 * Chaque profil est un fichier `agents/*.md` : un en-tête (name, description,
 * tools, model, et `confirm: true` si besoin) suivi du prompt système.
 * Un projet peut ajouter les siens dans `.pi/agents/` ou `.agents/agents/`.
 *
 * Sécurité :
 *   - un sous-agent n'a QUE les outils de son profil ;
 *   - `confirm-actions` n'est PAS chargé dans les sous-agents : les profils
 *     qui peuvent modifier des fichiers (`confirm: true`) demandent donc une
 *     confirmation unique, à leur lancement ;
 *   - les agents d'un projet demandent TOUJOURS cette confirmation : un dépôt
 *     cloné peut contenir des agents malveillants ;
 *   - seuls les modèles de ALLOWED_MODELS sont acceptés ;
 *   - en cas de doute (outil ou modèle inconnu, pas d'interface), on refuse.
 *
 * Inspiré de l'exemple `subagent` de Pi et de
 * https://github.com/amosblomqvist/pi-subagents
 */

import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { StringEnum } from "@earendil-works/pi-ai";
import {
	type ExtensionAPI,
	type ExtensionContext,
	parseFrontmatter,
	truncateHead,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const EXTENSION_DIR = dirname(fileURLToPath(import.meta.url));
const AGENTS_DIR = join(EXTENSION_DIR, "agents");
/** Dossiers d'agents d'un projet, relatifs au dossier de la session. */
const PROJECT_AGENTS_DIRS = [join(".pi", "agents"), join(".agents", "agents")];
const WEB_SEARCH = join(EXTENSION_DIR, "..", "web-search.ts");
const SAFE_BASH = join(EXTENSION_DIR, "tools", "safe-bash.ts");

/**
 * Modèles acceptés dans les profils :
 *   - "anthropic/haiku" : ce nom exact (sans numéro de version, Pi prend le
 *     dernier modèle de la classe) ;
 *   - "llama-cpp/*"     : tous les modèles de ce fournisseur.
 */
const ALLOWED_MODELS = [
	"anthropic/haiku",
	"anthropic/sonnet",
	"anthropic/opus",
	"llama-cpp/*",
];

function isAllowedModel(model: string): boolean {
	return ALLOWED_MODELS.some((rule) =>
		// "llama-cpp/*" -> le modèle doit commencer par "llama-cpp/".
		rule.endsWith("/*") ? model.startsWith(rule.slice(0, -1)) : model === rule,
	);
}

/** Outils permis, et l'extension à charger pour ceux qui ne sont pas natifs. */
const TOOL_EXTENSIONS: Record<string, string | undefined> = {
	read: undefined,
	grep: undefined,
	find: undefined,
	ls: undefined,
	edit: undefined,
	write: undefined,
	web_search: WEB_SEARCH,
	web_fetch: WEB_SEARCH,
	safe_bash: SAFE_BASH,
};

interface Agent {
	name: string;
	description: string;
	tools: string[];
	model: string;
	confirm: boolean;
	prompt: string;
	file: string;
}

/** Lit et vérifie un profil. Un profil invalide provoque une erreur claire. */
function loadAgent(file: string): Agent {
	const { frontmatter, body } = parseFrontmatter<Record<string, unknown>>(
		readFileSync(file, "utf-8"),
	);
	const agent: Agent = {
		name: String(frontmatter.name ?? ""),
		description: String(frontmatter.description ?? ""),
		tools: String(frontmatter.tools ?? "").split(",").map((t) => t.trim()).filter(Boolean),
		model: String(frontmatter.model ?? ""),
		confirm: frontmatter.confirm === true,
		prompt: body.trim(),
		file,
	};

	if (!/^[\w-]+$/.test(agent.name)) {
		throw new Error(`Profil ${file} : "name" est obligatoire (lettres, chiffres, - et _).`);
	}
	if (agent.tools.length === 0) throw new Error(`Profil ${file} : "tools" est obligatoire.`);
	const unknownTool = agent.tools.find((t) => !Object.hasOwn(TOOL_EXTENSIONS, t));
	if (unknownTool) throw new Error(`Profil ${file} : outil non autorisé "${unknownTool}".`);
	if (!isAllowedModel(agent.model)) {
		throw new Error(`Profil ${file} : modèle non autorisé "${agent.model}".`);
	}
	// Oublier `confirm: true` ne doit pas ouvrir un accès en écriture.
	if (agent.tools.some((t) => ["edit", "write", "safe_bash"].includes(t))) agent.confirm = true;
	return agent;
}

/** Chemins des profils d'un dossier (aucun si le dossier n'existe pas). */
function listProfiles(dir: string): string[] {
	if (!existsSync(dir)) return [];
	return readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => join(dir, f));
}

/**
 * Ajoute les agents du projet à ceux de l'utilisateur. Un profil invalide ou
 * dont le nom est déjà pris est ignoré avec un avertissement : un projet ne
 * peut ni bloquer Pi, ni remplacer un agent de l'utilisateur.
 */
function addProjectAgents(userAgents: Agent[], ctx: ExtensionContext): Agent[] {
	const agents = [...userAgents];
	if (!ctx.isProjectTrusted()) return agents;

	for (const dir of PROJECT_AGENTS_DIRS) {
		try {
			for (const file of listProfiles(join(ctx.cwd, dir))) {
				try {
					const agent = loadAgent(file);
					if (agents.some((a) => a.name === agent.name)) {
						throw new Error(`Profil ${file} : le nom "${agent.name}" est déjà utilisé.`);
					}
					agents.push({ ...agent, confirm: true });
				} catch (err) {
					ctx.ui.notify(`Agent ignoré. ${err instanceof Error ? err.message : err}`, "warning");
				}
			}
		} catch (err) {
			ctx.ui.notify(`Dossier ${dir} illisible : ${err}`, "warning");
		}
	}
	return agents;
}

function buildArgs(agent: Agent, task: string): string[] {
	const extensions = new Set(agent.tools.map((t) => TOOL_EXTENSIONS[t]).filter((e) => e !== undefined));
	return [
		"-p", "--no-session", "--no-skills", "--no-extensions",
		"--tools", agent.tools.join(","),
		...[...extensions].flatMap((path) => ["--extension", path]),
		"--model", agent.model,
		"--append-system-prompt", agent.prompt,
		// Le préfixe évite qu'une tâche commençant par `-` ou `@` soit prise
		// pour une option ou un fichier.
		`Tâche : ${task}`,
	];
}

/** Lance `pi` et renvoie son texte final, ou lève une erreur. */
function runPi(args: string[], cwd: string, signal: AbortSignal | undefined): Promise<string> {
	return new Promise((resolve, reject) => {
		if (signal?.aborted) return reject(new Error("Sous-agent annulé."));

		// On relance le même `pi` que celui de la session en cours.
		const proc = spawn(process.execPath, [process.argv[1], ...args], {
			cwd,
			stdio: ["ignore", "pipe", "pipe"],
		});
		let stdout = "";
		let stderr = "";
		proc.stdout.setEncoding("utf-8").on("data", (text) => (stdout += text));
		proc.stderr.setEncoding("utf-8").on("data", (text) => (stderr += text));

		// Annulation : arrêt propre, puis forcé si rien ne se passe en 5 s.
		let killTimer: NodeJS.Timeout | undefined;
		const abort = () => {
			proc.kill("SIGTERM");
			killTimer = setTimeout(() => proc.kill("SIGKILL"), 5000);
		};
		signal?.addEventListener("abort", abort, { once: true });

		const cleanup = () => {
			clearTimeout(killTimer);
			signal?.removeEventListener("abort", abort);
		};
		proc.on("error", (err) => {
			cleanup();
			reject(err);
		});
		proc.on("close", (code) => {
			cleanup();
			if (signal?.aborted) reject(new Error("Sous-agent annulé."));
			else if (code !== 0) {
				const partial = stdout.trim() ? `\nRéponse partielle : ${truncateHead(stdout.trim()).content}` : "";
				reject(new Error(`Échec du sous-agent (code ${code}) : ${stderr.trim().slice(-2000)}${partial}`));
			} else resolve(stdout.trim());
		});
	});
}

/** File d'attente : les tâches passées à la fonction s'exécutent une par une. */
function createQueue() {
	let last: Promise<unknown> = Promise.resolve();
	return <T>(job: () => Promise<T>): Promise<T> => {
		const result = last.then(job);
		last = result.catch(() => {});
		return result;
	};
}

export default function (pi: ExtensionAPI) {
	const userAgents = listProfiles(AGENTS_DIR).map(loadAgent);
	const oneDialogAtATime = createQueue();
	const oneLocalAgentAtATime = createQueue(); // ménage la mémoire de la machine

	const registerSubagentTool = (agents: Agent[]) => pi.registerTool({
		name: "subagent",
		label: "Sous-agent",
		description:
			"Confie une tâche à un agent spécialisé et renvoie sa réponse. À utiliser pour une " +
			"exploration, une recherche ou une modification qui demande plusieurs étapes. " +
			"L'agent ne voit PAS la conversation : mets toutes les informations utiles dans `task`. " +
			"Pour travailler en parallèle, fais plusieurs appels. Agents disponibles :\n" +
			agents.map((a) => `- ${a.name} : ${a.description}`).join("\n"),
		parameters: Type.Object({
			agent: StringEnum(agents.map((a) => a.name), { description: "Le nom de l'agent." }),
			task: Type.String({ description: "La tâche complète, avec tout le contexte nécessaire." }),
		}),
		async execute(_toolCallId, params, signal, onUpdate, ctx) {
			const agent = agents.find((a) => a.name === params.agent);
			if (!agent) throw new Error(`Agent inconnu : ${params.agent}`);

			if (agent.confirm) {
				if (!ctx.hasUI) throw new Error(`Agent ${agent.name} bloqué : aucune interface pour confirmer.`);
				const accepted = await oneDialogAtATime(() =>
					ctx.ui.confirm(
						`⚠️ Lancer l'agent ${agent.name} ?`,
						`Il pourra agir SANS autre confirmation avec : ${agent.tools.join(", ")}\n` +
							`Profil : ${agent.file}${userAgents.includes(agent) ? "" : " (fourni par le PROJET)"}\n` +
							`Modèle : ${agent.model}\n` +
							`Dossier : ${ctx.cwd}\n\nTâche : ${params.task}`,
						{ signal },
					),
				);
				if (!accepted) throw new Error("Lancement refusé par l'utilisateur. Ne le retente pas.");
			}

			const details = { agent: agent.name, model: agent.model };
			onUpdate?.({ content: [{ type: "text", text: `${agent.name} (${agent.model}) travaille…` }], details });

			const run = () => runPi(buildArgs(agent, params.task), ctx.cwd, signal);
			const output = agent.model.startsWith("llama-cpp/") ? await oneLocalAgentAtATime(run) : await run();

			const { content, truncated } = truncateHead(output);
			const text = truncated ? `${content}\n\n[… réponse tronquée]` : content;
			return { content: [{ type: "text", text: text || "(réponse vide)" }], details };
		},
	});

	// Le dossier du projet n'est connu qu'au démarrage de la session : c'est donc
	// là qu'on enregistre l'outil, avec la liste complète des agents.
	pi.on("session_start", (_event, ctx) => registerSubagentTool(addProjectAgents(userAgents, ctx)));

}
