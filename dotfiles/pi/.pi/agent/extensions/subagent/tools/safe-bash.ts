/**
 * Outil `safe_bash`, réservé aux sous-agents (chargé par ../index.ts).
 *
 * Exécute une commande bash après avoir refusé quelques motifs dangereux.
 * ATTENTION : c'est un garde-fou contre les accidents, PAS un bac à sable.
 * `rm -rf src` ou `git push --force`, par exemple, ne sont pas bloqués.
 *
 * Based-on: https://github.com/amosblomqvist/pi-subagents (tools/safe-bash.ts)
 */

import { createBashTool, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const DANGEROUS_PATTERNS = [
	// `rm` sur un chemin absolu ou dans le dossier personnel. (L'original
	// laissait passer `rm -rf ~` en fin de commande.)
	/\brm\s+(-\S+\s+)*["']?(\/|~|\$HOME|\$\{HOME)/,
	/\bsudo\b/,
	/\bmkfs\b/,
	/\bdd\s+if=/,
	/:\(\)\s*\{\s*:\|:&\s*\}\s*;:/,
	/>\s*\/dev\/[sh]d[a-z]/,
	/\bchmod\s+(-[a-zA-Z]+\s+)?777\s+\//,
	/\bchown\s+(-[a-zA-Z]+\s+)?root/,
	/\bcurl\s.*\|\s*(ba)?sh/,
	/\bwget\s.*\|\s*(ba)?sh/,
	/\bshutdown\b/,
	/\breboot\b/,
	/\binit\s+0\b/,
	/\bkill\s+-9\s+1\b/,
	/\bkillall\b/,
	// Ajout : la commande `pi`, qui permettrait de lancer un autre agent avec
	// n'importe quel modèle ou outil. Seulement en position de commande, pour
	// ne pas bloquer `ls ~/.pi` ou `echo pi`.
	/(?:^|[;&|(`\n])\s*(?:(?:env|exec|nohup|command|timeout\s+\S+|\w+=\S*)\s+)*(?:\S*\/)?pi(?=$|[\s;&|)`])/,
];

export default function safeBashExtension(pi: ExtensionAPI) {
	const bash = createBashTool(process.cwd());

	pi.registerTool({
		name: "safe_bash",
		label: "Safe Bash",
		description:
			"Exécute une commande bash dans le dossier du projet (tests, build, git…). " +
			"Les commandes dangereuses (sudo, rm -rf /, mkfs…) sont refusées.",
		parameters: Type.Object({
			command: Type.String({ description: "La commande bash à exécuter." }),
			timeout: Type.Optional(Type.Number({ description: "Durée maximale en secondes." })),
		}),
		async execute(toolCallId, params, signal, onUpdate) {
			const command = params.command.replace(/\\\n/g, " ");
			const pattern = DANGEROUS_PATTERNS.find((p) => p.test(command));
			if (pattern) throw new Error(`Commande refusée par safe_bash (motif ${pattern}).`);
			return bash.execute(toolCallId, params, signal, onUpdate);
		},
	});
}
