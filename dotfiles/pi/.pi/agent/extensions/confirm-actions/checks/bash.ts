import { isSensitiveFile } from "./files.ts";
import { callsSuspiciousPath } from "./paths.ts";

const WRITE_COMMANDS = new Set([
	"rm", "rmdir", "mv", "cp", "touch", "dd", "truncate", "tee", "shred",
	"mkfifo", "ln", "install", "chmod", "chown", "mkdir",
]);

const READ_COMMANDS = new Set([
	"cat", "tac", "grep", "egrep", "fgrep", "rg", "ag", "head", "tail",
	"less", "more", "od", "xxd", "hexdump", "strings", "nl", "awk", "sed",
	"cut", "sort", "uniq", "wc", "find", "diff", "vi", "vim", "nano",
	"emacs", "xdg-open", "open",
]);

const PACKAGE_MANAGERS = new Set([
    "nix", "winget", "apt", "pacman", "yay", "dnf", "portage", "cargo", "uv",
    "pip",
]);

/** Nom de base d'une commande : `/usr/bin/rm` -> `rm`. */
function extractCmdName(token: string): string {
	const noQuotes = token.replace(/^["']|["']$/g, "");
	const parts = noQuotes.split("/");
	return parts[parts.length - 1];
}

/**
 * Expressions repérant un chemin à l'intérieur d'une commande.
 *
 * 1. Chemin complet : `/etc/x`, `~/x`, `../x`, `./x` ou `dossier/x`.
 *    Le « lookbehind » `(?<![…])` impose que le chemin ne soit pas précédé
 *    d'un caractère de chemin : on capture donc `examples/a/b` en entier,
 *    et pas seulement le morceau `/a/b` (qui ressemblerait à un chemin racine).
 *    Le préfixe ne commence jamais par `-` : `--file=/etc` donne bien `/etc`.
 * 2. Chemin collé à une option courte : `-I/usr/include` donne `/usr/include`.
 */
const PATH_REGEXES = [
	/(?<![A-Za-z0-9._~\/-])(?:~|[A-Za-z0-9._][A-Za-z0-9._-]*)?\/[A-Za-z0-9._\/~-]*/g,
	/(?<=(?:^|[\s"'])-[A-Za-z])\/[A-Za-z0-9._\/~-]*/g,
];

/**
 * Rassemble les chemins candidats d'une commande : les jetons bruts et, en
 * plus, toute sous-chaîne ressemblant à un chemin (utile pour des cas comme
 * `--file=/etc/passwd`). Les chemins relatifs sont gardés en entier : c'est
 * `callsSuspiciousPath` qui les résout depuis le dossier courant.
 */
function candidatePaths(command: string, tokens: string[]): string[] {
	const paths = new Set<string>(tokens);
	for (const re of PATH_REGEXES) {
		for (const m of command.matchAll(re)) paths.add(m[0]);
	}
	return [...paths];
}

function hasSudo(command: string): boolean {
    return /\bsudo\b/.test(command);
}

function hasFileDirection(command: string): boolean {
    return /(?:^|[^0-9&<>])>>?\s*[A-Za-z0-9._\/~"'-]/.test(command);
}

export function analyzeBashCommand(command: string): string | undefined {
	if (hasSudo(command))
        return "élévation de privilèges (sudo)";

	if (hasFileDirection(command))
		return "écriture de fichier par redirection (>)";

	// Jetons « mots » (sans les opérateurs shell), pour repérer les commandes.
	const tokens = command
		.replace(/[|;&()<>]/g, " ")
		.split(/\s+/)
		.filter(Boolean);
	const bases = tokens.map(extractCmdName);

	const writeCmd = bases.find((b) => WRITE_COMMANDS.has(b));
	if (writeCmd)
        return `commande modifiant/supprimant des fichiers (${writeCmd})`;

    const packageManager = tokens.some((token) => PACKAGE_MANAGERS.has(token));
    if (packageManager)
        return `appel d'un package manager (${packageManager})`;

	const paths = candidatePaths(command, tokens);

    const sensitivePaths = paths.filter(isSensitiveFile);
	if (sensitivePaths.length > 0)
        return `accès à un fichier sensible: ${sensitivePaths}`;

    const suspiciousPaths = paths.filter(callsSuspiciousPath);
	if (suspiciousPaths.length > 0) {
	    const hasReadCmd = bases.some((b) => READ_COMMANDS.has(b));
        const reason = hasReadCmd
			? "lecture d'un chemin hors du dossier de la session"
			: "accès à un chemin hors du dossier de la session";
        return `${reason}: ${suspiciousPaths}`;
	}

	return undefined;
}
