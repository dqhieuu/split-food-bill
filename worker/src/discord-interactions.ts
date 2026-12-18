import type { Env } from './env';
import type { DataStore as Store } from './store';
import { activeGroupsForUser, requireGroup, userId } from './groups';
import { requireAvailableDatabase } from './database-reset';
import { DomainError } from '../../src/lib/domain/ledger';
import { memberBalanceMessage, memberBalancePaymentLink } from '../../src/lib/domain/notifications';
import type { LedgerEntry, Member } from '../../src/lib/domain/types';

export const InteractionType = {
	PING: 1,
	APPLICATION_COMMAND: 2,
	MESSAGE_COMPONENT: 3
} as const;

export const InteractionResponseType = {
	PONG: 1,
	CHANNEL_MESSAGE_WITH_SOURCE: 4,
	UPDATE_MESSAGE: 7
} as const;

export const MessageFlags = {
	EPHEMERAL: 64
} as const;

export const ComponentType = {
	ACTION_ROW: 1,
	BUTTON: 2,
	STRING_SELECT: 3
} as const;

export const ButtonStyle = {
	LINK: 5
} as const;

export const BALANCE_GROUP_SELECT_PREFIX = 'balance:group:';
const DISCORD_SELECT_MAX_OPTIONS = 25;
const DISCORD_SNOWFLAKE = /^\d{17,20}$/;

/** Slash command definitions registered with Discord's Application Commands API. */
export const DISCORD_COMMANDS = [
	{
		name: 'balance',
		type: 1,
		description: 'Xem thông tin nợ của bạn trong nhóm',
		contexts: [0, 1]
	}
] as const;

type DiscordInteraction = {
	type?: unknown;
	user?: { id?: unknown };
	member?: { user?: { id?: unknown } };
	data?: {
		name?: unknown;
		custom_id?: unknown;
		component_type?: unknown;
		values?: unknown;
	};
};

function optionLabel(name: string, fallback: string) {
	const clean = name.replace(/\s+/g, ' ').trim() || fallback;
	const characters = Array.from(clean);
	return characters.length > 100 ? characters.slice(0, 99).join('') + '…' : characters.join('');
}

function ephemeralMessage(content: string) {
	return Response.json({
		type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
		data: {
			content,
			flags: MessageFlags.EPHEMERAL,
			allowed_mentions: { parse: [] }
		}
	});
}

function updateMessage(data: { content: string; embeds?: unknown[]; components?: unknown[] }) {
	return Response.json({
		type: InteractionResponseType.UPDATE_MESSAGE,
		data: {
			embeds: [],
			components: [],
			allowed_mentions: { parse: [] },
			...data
		}
	});
}

function actorDiscordId(interaction: DiscordInteraction): string | null {
	const id = interaction.member?.user?.id ?? interaction.user?.id;
	return typeof id === 'string' && DISCORD_SNOWFLAKE.test(id) ? id : null;
}

/** Verifies Discord's Ed25519 request signature over `timestamp + rawBody`. */
export async function verifyDiscordSignature(
	publicKeyHex: string,
	signatureHex: string,
	timestamp: string,
	rawBody: string
): Promise<boolean> {
	if (!timestamp || !/^[0-9a-fA-F]{64}$/.test(publicKeyHex) || !/^[0-9a-fA-F]{128}$/.test(signatureHex))
		return false;
	try {
		const key = await crypto.subtle.importKey(
			'raw',
			Uint8Array.fromHex(publicKeyHex),
			{ name: 'Ed25519' },
			false,
			['verify']
		);
		return await crypto.subtle.verify(
			'Ed25519',
			key,
			Uint8Array.fromHex(signatureHex),
			new TextEncoder().encode(timestamp + rawBody)
		);
	} catch {
		return false;
	}
}

export async function handleDiscordInteraction(request: Request, env: Env, store: Store): Promise<Response> {
	const publicKey = env.DISCORD_PUBLIC_KEY?.trim();
	if (!publicKey) throw new DomainError('Chưa cấu hình public key Discord.', 503);

	const signature = request.headers.get('x-signature-ed25519') ?? '';
	const timestamp = request.headers.get('x-signature-timestamp') ?? '';
	const rawBody = await request.text();
	if (!(await verifyDiscordSignature(publicKey, signature, timestamp, rawBody)))
		return new Response('Invalid request signature', { status: 401 });

	return handleDiscordInteractionPayload(JSON.parse(rawBody), env, store);
}

/** Processes a Discord interaction without the webhook signature check, for the local QA REPL. */
export async function handleDiscordInteractionPayload(
	payload: unknown,
	env: Env,
	store: Store
): Promise<Response> {
	if (!payload || typeof payload !== 'object')
		throw new DomainError('Dữ liệu tương tác Discord không hợp lệ.', 400);
	const interaction = payload as DiscordInteraction;

	if (interaction.type === InteractionType.PING) return Response.json({ type: InteractionResponseType.PONG });

	if (env.DATABASE_MAINTENANCE === 'true')
		return ephemeralMessage('Đang bảo trì. Vui lòng thử lại sau ít phút.');
	try {
		await requireAvailableDatabase(env);
	} catch (error) {
		if (error instanceof DomainError) return ephemeralMessage(error.message);
		throw error;
	}

	if (interaction.type === InteractionType.APPLICATION_COMMAND) {
		if (interaction.data?.name !== 'balance') return ephemeralMessage('Lệnh không được hỗ trợ.');
		const discordUserId = actorDiscordId(interaction);
		if (!discordUserId) return ephemeralMessage('Không xác định được ID tài khoản Discord của bạn.');

		const groups = (await activeGroupsForUser(store, userId(discordUserId))).sort((a, b) =>
			a.name.localeCompare(b.name, 'vi')
		);
		if (!groups.length) return ephemeralMessage('Bạn đang không ở trong nhóm ăn uống nào.');

		return Response.json({
			type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
			data: {
				content: 'Chọn nhóm để xem thông tin nợ của bạn:',
				flags: MessageFlags.EPHEMERAL,
				allowed_mentions: { parse: [] },
				components: [
					{
						type: ComponentType.ACTION_ROW,
						components: [
							{
								type: ComponentType.STRING_SELECT,
								custom_id: `${BALANCE_GROUP_SELECT_PREFIX}${discordUserId}`,
								placeholder: 'Chọn một nhóm',
								min_values: 1,
								max_values: 1,
								options: groups.slice(0, DISCORD_SELECT_MAX_OPTIONS).map((group) => ({
									label: optionLabel(group.name, group.id),
									value: group.id
								}))
							}
						]
					}
				]
			}
		});
	}

	if (interaction.type === InteractionType.MESSAGE_COMPONENT) {
		const customId = interaction.data?.custom_id;
		if (
			interaction.data?.component_type !== ComponentType.STRING_SELECT ||
			typeof customId !== 'string' ||
			!customId.startsWith(BALANCE_GROUP_SELECT_PREFIX)
		)
			return ephemeralMessage('Thao tác không được hỗ trợ.');

		const discordUserId = actorDiscordId(interaction);
		if (!discordUserId) return ephemeralMessage('Không xác định được ID tài khoản Discord của bạn.');
		if (customId.slice(BALANCE_GROUP_SELECT_PREFIX.length) !== discordUserId)
			return ephemeralMessage('Bạn không thể thao tác với ID tài khoản của người khác.');

		const selectedGroupId =
			Array.isArray(interaction.data?.values) && typeof interaction.data.values[0] === 'string'
				? interaction.data.values[0]
				: '';
		if (!selectedGroupId) return updateMessage({ content: 'Nhóm không hợp lệ.' });

		const uid = userId(discordUserId);
		let group;
		try {
			({ group } = await requireGroup(store, selectedGroupId, uid));
		} catch (error) {
			if (error instanceof DomainError) return updateMessage({ content: error.message });
			throw error;
		}

		const [members, ledger] = await Promise.all([
			store.list<Member>(`groups/${selectedGroupId}/members`),
			store.list<LedgerEntry>(`groups/${selectedGroupId}/ledger`)
		]);
		const message = memberBalanceMessage(members, ledger, group, uid, env.FRONTEND_ORIGIN);
		const paymentLink = memberBalancePaymentLink(members, ledger, group, uid, env.FRONTEND_ORIGIN);
		const components = paymentLink.owes
			? [
					{
						type: ComponentType.ACTION_ROW,
						components: [
							{
								type: ComponentType.BUTTON,
								style: ButtonStyle.LINK,
								label: 'Thanh toán QR',
								url: paymentLink.url.href
							}
						]
					}
				]
			: [];
		return updateMessage({ content: '', embeds: message.embeds, components });
	}

	throw new DomainError('Loại tương tác Discord không được hỗ trợ.', 400);
}
