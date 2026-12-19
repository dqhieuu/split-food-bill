import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DISCORD_COMMANDS } from '../worker/src/discord-interactions';

function loadSecretsFile(): Record<string, string> {
	const file = resolve('.dev.vars.production.json');
	if (!existsSync(file)) return {};
	try {
		return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
	} catch {
		return {};
	}
}

async function main() {
	const args = process.argv.slice(2);
	const guildFlag = args.indexOf('--guild');
	const guildId = guildFlag >= 0 ? args[guildFlag + 1] : undefined;
	if (guildFlag >= 0 && (!guildId || !/^\d{17,20}$/.test(guildId))) {
		console.error('Usage: pnpm discord:register-commands [--guild <guildId>]');
		process.exit(1);
	}

	const fileSecrets = loadSecretsFile();
	const clientId = process.env.DISCORD_CLIENT_ID ?? fileSecrets.DISCORD_CLIENT_ID;
	const botToken = process.env.DISCORD_BOT_TOKEN ?? fileSecrets.DISCORD_BOT_TOKEN;
	if (!clientId || !botToken) {
		console.error(
			'Missing DISCORD_CLIENT_ID or DISCORD_BOT_TOKEN (set env vars or .dev.vars.production.json).'
		);
		process.exit(1);
	}

	const path = guildId
		? `/applications/${clientId}/guilds/${guildId}/commands`
		: `/applications/${clientId}/commands`;
	const response = await fetch(`https://discord.com/api/v10${path}`, {
		method: 'PUT',
		headers: {
			authorization: `Bot ${botToken}`,
			'content-type': 'application/json',
			'user-agent': 'DiscordBot (https://github.com/dqhieuu/split-food-bill, 0.1.0)'
		},
		body: JSON.stringify(DISCORD_COMMANDS)
	});
	if (!response.ok) {
		console.error(`Discord command registration failed (${response.status}):`, await response.text());
		process.exit(1);
	}
	const registered = (await response.json()) as { id: string; name: string }[];
	const scope = guildId ? `guild ${guildId}` : 'global';
	console.log(
		`Registered ${registered.length} Discord slash command(s) (${scope}):`,
		registered.map((command) => `/${command.name}`).join(', ')
	);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
