import type { Env } from './env';
import type { DataStore as Store } from './store';
import { activeGroupsForUser, groupCommand, requireGroup, userId } from './groups';
import { requireAvailableDatabase } from './database-reset';
import { currency, DomainError, pairBalance } from '../../src/lib/domain/ledger';
import {
	memberBalanceMessage,
	memberBalancePaymentLink,
	memberBalanceSummary,
	type MemberBalanceSummary
} from '../../src/lib/domain/notifications';
import { qrPaymentMessage, vietQrPayload } from '../../src/lib/domain/qr';
import type { Group, LedgerEntry, Member } from '../../src/lib/domain/types';
import { qrPngBytes } from './qr';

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
	PRIMARY: 1,
	SECONDARY: 2,
	LINK: 5
} as const;

export const BALANCE_GROUP_SELECT_PREFIX = 'balance:group:';
export const BALANCE_QR_SELECT_PREFIX = 'balance:qr:';
export const BALANCE_REVIEW_PREFIX = 'balance:review:';
export const BALANCE_CANCEL_PREFIX = 'balance:cancel:';
export const BALANCE_PAID_PREFIX = 'balance:paid:';

const DISCORD_SELECT_MAX_OPTIONS = 25;
const DISCORD_SNOWFLAKE = /^\d{17,20}$/;
const DISCORD_QR_FILENAME = 'vietqr.png';
const DISCORD_QR_PAYMENTS = 'discordQrPayments';
const DISCORD_BALANCE_SESSIONS = 'discordBalanceSessions';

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

type DiscordInteractionFile = {
	name: string;
	type: string;
	data: Uint8Array;
};

type DiscordInteractionResult = {
	body: {
		type: number;
		data?: {
			content?: string;
			embeds?: unknown[];
			components?: unknown[];
			attachments?: unknown[];
			allowed_mentions?: { parse: [] };
			flags?: number;
		};
	};
	files?: DiscordInteractionFile[];
};

type PendingQrPayment = {
	id: string;
	groupId: string;
	payerId: string;
	recipientId: string;
	amount: number;
	createdAt: string;
};

type BalanceSession = {
	id: string;
	groupId: string;
	payerId: string;
	createdAt: string;
};

type GroupBalanceData = {
	group: Group;
	members: Member[];
	ledger: LedgerEntry[];
	debtor: Member;
};

function optionLabel(name: string, fallback: string, max = 100) {
	const clean = name.replace(/\s+/g, ' ').trim() || fallback;
	const characters = Array.from(clean);
	return characters.length > max ? characters.slice(0, max - 1).join('') + '…' : characters.join('');
}

function ephemeralMessage(content: string): DiscordInteractionResult {
	return {
		body: {
			type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
			data: {
				content,
				flags: MessageFlags.EPHEMERAL,
				allowed_mentions: { parse: [] }
			}
		}
	};
}

function updateMessage(data: {
	content: string;
	embeds?: unknown[];
	components?: unknown[];
	attachments?: unknown[];
}): DiscordInteractionResult {
	return {
		body: {
			type: InteractionResponseType.UPDATE_MESSAGE,
			data: {
				embeds: [],
				components: [],
				allowed_mentions: { parse: [] },
				...data
			}
		}
	};
}

function actorDiscordId(interaction: DiscordInteraction): string | null {
	const id = interaction.member?.user?.id ?? interaction.user?.id;
	return typeof id === 'string' && DISCORD_SNOWFLAKE.test(id) ? id : null;
}

function base64FromBytes(bytes: Uint8Array): string {
	const chunkSize = 0x8000;
	let result = '';
	for (let offset = 0; offset < bytes.length; offset += chunkSize)
		result += btoa(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
	return result;
}

function interactionResultToResponse(result: DiscordInteractionResult): Response {
	if (!result.files?.length) return Response.json(result.body);
	const form = new FormData();
	form.append('payload_json', JSON.stringify(result.body));
	result.files.forEach((file, index) =>
		form.append(`files[${index}]`, new Blob([new Uint8Array(file.data)], { type: file.type }), file.name)
	);
	return new Response(form);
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

	return interactionResultToResponse(await processDiscordInteractionPayload(JSON.parse(rawBody), env, store));
}

/** Processes a Discord interaction without the webhook signature check. */
export async function handleDiscordInteractionPayload(
	payload: unknown,
	env: Env,
	store: Store
): Promise<Response> {
	return interactionResultToResponse(await processDiscordInteractionPayload(payload, env, store));
}

/** Local QA variant: returns attachments as data URLs alongside the JSON callback body. */
export async function handleDiscordInteractionRepl(
	payload: unknown,
	env: Env,
	store: Store
): Promise<Response> {
	const result = await processDiscordInteractionPayload(payload, env, store);
	if (!result.files?.length) return Response.json(result.body);
	return Response.json({
		...result.body,
		files: result.files.map((file) => ({
			name: file.name,
			type: file.type,
			data: `data:${file.type};base64,${base64FromBytes(file.data)}`
		}))
	});
}

async function loadBalanceData(store: Store, groupId: string, uid: string): Promise<GroupBalanceData> {
	const { group } = await requireGroup(store, groupId, uid);
	const [members, ledger] = await Promise.all([
		store.list<Member>(`groups/${groupId}/members`),
		store.list<LedgerEntry>(`groups/${groupId}/ledger`)
	]);
	const debtor = members.find((member) => member.id === uid);
	if (!debtor) throw new DomainError('Không tìm thấy thành viên trong nhóm.', 404);
	return { group, members, ledger, debtor };
}

function payableCreditors(data: GroupBalanceData) {
	return data.members
		.filter(
			(member) =>
				member.id !== data.debtor.id &&
				member.active &&
				member.bankCode &&
				member.bankAccount &&
				pairBalance(data.ledger, data.debtor.id, member.id) > 0
		)
		.sort(
			(a, b) =>
				pairBalance(data.ledger, data.debtor.id, b.id) - pairBalance(data.ledger, data.debtor.id, a.id) ||
				a.name.localeCompare(b.name, 'vi')
		);
}

function paymentImpact(data: GroupBalanceData, recipient: Member, amount: number) {
	const summary: MemberBalanceSummary = memberBalanceSummary(data.members, data.ledger, data.debtor.id);
	const afterTotal = summary.owesOthers
		.filter((item) => item.id !== recipient.id)
		.reduce((sum, item) => sum + item.amount, 0);
	return {
		beforeLine: `**Trước khi ghi nhận:** còn nợ ${recipient.name} ${currency(amount)}; tổng còn phải trả ${currency(summary.owingTotal)}.`,
		afterLine: `**Sau khi ghi nhận:** khoản nợ với ${recipient.name} được tất toán; tổng còn phải trả ${currency(afterTotal)}.`
	};
}

async function buildQrScreenResult(
	env: Env,
	data: GroupBalanceData,
	payment: PendingQrPayment,
	recipient: Member
): Promise<DiscordInteractionResult> {
	if (!recipient.active || !recipient.bankCode || !recipient.bankAccount)
		throw new DomainError(
			'Không còn khoản nợ có thể thanh toán QR cho thành viên này. Hãy gửi lại /balance.'
		);
	const qrPng = await qrPngBytes(
		vietQrPayload(
			recipient.bankCode,
			recipient.bankAccount,
			payment.amount,
			qrPaymentMessage(data.debtor.name)
		)
	);
	const debtMessage = memberBalanceMessage(
		data.members,
		data.ledger,
		data.group,
		data.debtor.id,
		env.FRONTEND_ORIGIN
	);
	const impact = paymentImpact(data, recipient, payment.amount);
	const result = updateMessage({
		content:
			'⚠️ **Chưa chuyển khoản? Đừng bấm nút bên dưới.** Bạn sẽ có một bước xem lại trước khi ghi sổ nợ; bot không kiểm tra giao dịch ngân hàng.',
		embeds: [
			...debtMessage.embeds,
			{
				title: `Thanh toán QR · ${optionLabel(recipient.name, recipient.id)}`,
				color: 0x315e47,
				description: [
					`Quét mã VietQR để chuyển **${currency(payment.amount)}** cho **${recipient.name}**.`,
					'',
					impact.beforeLine,
					impact.afterLine,
					'',
					'Sau khi chuyển khoản thành công, bấm nút bên dưới để xem lại và xác nhận ghi sổ nợ.'
				].join('\n'),
				image: { url: `attachment://${DISCORD_QR_FILENAME}` }
			}
		],
		components: [
			{
				type: ComponentType.ACTION_ROW,
				components: [
					{
						type: ComponentType.BUTTON,
						style: ButtonStyle.SECONDARY,
						label: optionLabel(
							`Tôi đã chuyển ${currency(payment.amount)} cho ${recipient.name}`,
							'Xác nhận thanh toán',
							80
						),
						custom_id: `${BALANCE_REVIEW_PREFIX}${payment.id}`
					}
				]
			}
		],
		attachments: [{ id: 0, filename: DISCORD_QR_FILENAME, description: 'Mã VietQR thanh toán' }]
	});
	return {
		...result,
		files: [{ name: DISCORD_QR_FILENAME, type: 'image/png', data: qrPng }]
	};
}

async function createQrPaymentResult(
	store: Store,
	env: Env,
	data: GroupBalanceData,
	recipient: Member
): Promise<DiscordInteractionResult> {
	const amount = pairBalance(data.ledger, data.debtor.id, recipient.id);
	if (!recipient.active || !recipient.bankCode || !recipient.bankAccount || amount <= 0)
		throw new DomainError(
			'Không còn khoản nợ có thể thanh toán QR cho thành viên này. Hãy gửi lại /balance.'
		);
	const payment: PendingQrPayment = {
		id: crypto.randomUUID(),
		groupId: data.group.id,
		payerId: data.debtor.id,
		recipientId: recipient.id,
		amount,
		createdAt: new Date().toISOString()
	};
	const result = await buildQrScreenResult(env, data, payment, recipient);
	await store.commit([store.write(`${DISCORD_QR_PAYMENTS}/${payment.id}`, payment)]);
	return result;
}

async function createCreditorSelectionResult(
	store: Store,
	env: Env,
	data: GroupBalanceData,
	creditors: Member[],
	content = ''
): Promise<DiscordInteractionResult> {
	const session: BalanceSession = {
		id: crypto.randomUUID(),
		groupId: data.group.id,
		payerId: data.debtor.id,
		createdAt: new Date().toISOString()
	};
	await store.commit([store.write(`${DISCORD_BALANCE_SESSIONS}/${session.id}`, session)]);
	const debtMessage = memberBalanceMessage(
		data.members,
		data.ledger,
		data.group,
		data.debtor.id,
		env.FRONTEND_ORIGIN
	);
	return updateMessage({
		content,
		embeds: debtMessage.embeds,
		components: [
			{
				type: ComponentType.ACTION_ROW,
				components: [
					{
						type: ComponentType.STRING_SELECT,
						custom_id: `${BALANCE_QR_SELECT_PREFIX}${session.id}`,
						placeholder: 'Chọn người muốn thanh toán QR',
						min_values: 1,
						max_values: 1,
						options: creditors.slice(0, DISCORD_SELECT_MAX_OPTIONS).map((member) => ({
							label: optionLabel(
								`${member.name} · ${currency(pairBalance(data.ledger, data.debtor.id, member.id))}`,
								member.id
							),
							value: member.id
						}))
					}
				]
			}
		],
		attachments: []
	});
}

async function createBalanceContinuation(
	store: Store,
	env: Env,
	data: GroupBalanceData,
	content = ''
): Promise<DiscordInteractionResult> {
	const creditors = payableCreditors(data);
	if (creditors.length) return createCreditorSelectionResult(store, env, data, creditors, content);
	const message = memberBalanceMessage(
		data.members,
		data.ledger,
		data.group,
		data.debtor.id,
		env.FRONTEND_ORIGIN
	);
	const paymentLink = memberBalancePaymentLink(
		data.members,
		data.ledger,
		data.group,
		data.debtor.id,
		env.FRONTEND_ORIGIN
	);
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
	return updateMessage({ content, embeds: message.embeds, components, attachments: [] });
}

async function handleGroupSelect(
	interaction: DiscordInteraction,
	env: Env,
	store: Store,
	discordUserId: string
): Promise<DiscordInteractionResult> {
	if (interaction.data?.custom_id !== `${BALANCE_GROUP_SELECT_PREFIX}${discordUserId}`)
		return ephemeralMessage('Bạn không thể thao tác với ID tài khoản của người khác.');
	const selectedGroupId =
		Array.isArray(interaction.data?.values) && typeof interaction.data.values[0] === 'string'
			? interaction.data.values[0]
			: '';
	if (!selectedGroupId) return updateMessage({ content: 'Nhóm không hợp lệ.' });

	const uid = userId(discordUserId);
	let data: GroupBalanceData;
	try {
		data = await loadBalanceData(store, selectedGroupId, uid);
	} catch (error) {
		if (error instanceof DomainError) return updateMessage({ content: error.message });
		throw error;
	}
	try {
		return await createBalanceContinuation(store, env, data);
	} catch (error) {
		if (error instanceof DomainError) return updateMessage({ content: error.message });
		throw error;
	}
}

async function handleCreditorSelect(
	interaction: DiscordInteraction,
	env: Env,
	store: Store,
	discordUserId: string,
	customId: string
): Promise<DiscordInteractionResult> {
	const uid = userId(discordUserId);
	const sessionId = customId.slice(BALANCE_QR_SELECT_PREFIX.length);
	const session = sessionId
		? await store.get<BalanceSession>(`${DISCORD_BALANCE_SESSIONS}/${sessionId}`)
		: null;
	if (!session)
		return updateMessage({ content: 'Phiên chọn nhóm đã hết hạn. Hãy gửi lại /balance.', components: [] });
	if (session.payerId !== uid)
		return ephemeralMessage('Bạn không thể thao tác với ID tài khoản của người khác.');
	const selectedRecipientId =
		Array.isArray(interaction.data?.values) && typeof interaction.data.values[0] === 'string'
			? interaction.data.values[0]
			: '';
	if (!selectedRecipientId) return updateMessage({ content: 'Thành viên không hợp lệ.', components: [] });
	let data: GroupBalanceData;
	try {
		data = await loadBalanceData(store, session.groupId, uid);
	} catch (error) {
		if (error instanceof DomainError) return updateMessage({ content: error.message, components: [] });
		throw error;
	}
	const recipient = data.members.find((member) => member.id === selectedRecipientId);
	if (!recipient) return updateMessage({ content: 'Thành viên không hợp lệ.', components: [] });
	try {
		return await createQrPaymentResult(store, env, data, recipient);
	} catch (error) {
		if (error instanceof DomainError) return updateMessage({ content: error.message, components: [] });
		throw error;
	}
}

async function requireOwnedPendingPayment(
	store: Store,
	discordUserId: string,
	customId: string,
	prefix: string
) {
	const uid = userId(discordUserId);
	const paymentId = customId.slice(prefix.length);
	const pending = paymentId ? await store.get<PendingQrPayment>(`${DISCORD_QR_PAYMENTS}/${paymentId}`) : null;
	if (!pending) throw new DomainError('Phiên thanh toán đã hết hạn. Hãy gửi lại /balance.');
	if (pending.payerId !== uid) throw new DomainError('Bạn không thể xác nhận thanh toán của người khác.');
	return { pending, uid };
}

async function loadPendingForUpdate(store: Store, pending: PendingQrPayment, uid: string) {
	const data = await loadBalanceData(store, pending.groupId, uid);
	const recipient = data.members.find((member) => member.id === pending.recipientId);
	const currentBalance = pairBalance(data.ledger, uid, pending.recipientId);
	if (
		!recipient?.active ||
		!recipient.bankCode ||
		!recipient.bankAccount ||
		currentBalance !== pending.amount ||
		currentBalance <= 0
	)
		throw new DomainError(
			'Công nợ đã thay đổi hoặc người nhận không còn hoạt động. Hãy gửi lại /balance để tạo mã QR mới.'
		);
	return { data, recipient };
}

async function handleReviewPayment(
	env: Env,
	store: Store,
	discordUserId: string,
	customId: string
): Promise<DiscordInteractionResult> {
	const { pending, uid } = await requireOwnedPendingPayment(
		store,
		discordUserId,
		customId,
		BALANCE_REVIEW_PREFIX
	);
	const { data, recipient } = await loadPendingForUpdate(store, pending, uid);
	const impact = paymentImpact(data, recipient, pending.amount);
	return updateMessage({
		content:
			'⚠️ **Chỉ bấm Đúng, ghi nhận nếu ứng dụng ngân hàng đã báo chuyển tiền thành công.** Bot không kiểm tra giao dịch ngân hàng.',
		embeds: [
			{
				title: `Xác nhận thanh toán · ${optionLabel(recipient.name, recipient.id)}`,
				color: 0xf59e0b,
				description: [
					`Bạn sắp ghi thanh toán **${currency(pending.amount)}** cho **${recipient.name}** trong nhóm **${data.group.name}**.`,
					'',
					impact.beforeLine,
					impact.afterLine,
					'',
					'Nếu chưa chuyển khoản hoặc muốn quét lại mã, bấm **Hủy**.'
				].join('\n')
			}
		],
		components: [
			{
				type: ComponentType.ACTION_ROW,
				components: [
					{
						type: ComponentType.BUTTON,
						style: ButtonStyle.SECONDARY,
						label: 'Hủy',
						custom_id: `${BALANCE_CANCEL_PREFIX}${pending.id}`
					},
					{
						type: ComponentType.BUTTON,
						style: ButtonStyle.PRIMARY,
						label: 'Đúng, ghi nhận',
						custom_id: `${BALANCE_PAID_PREFIX}${pending.id}`
					}
				]
			}
		],
		attachments: []
	});
}

async function handleCancelPayment(
	env: Env,
	store: Store,
	discordUserId: string,
	customId: string
): Promise<DiscordInteractionResult> {
	const { pending, uid } = await requireOwnedPendingPayment(
		store,
		discordUserId,
		customId,
		BALANCE_CANCEL_PREFIX
	);
	const { data, recipient } = await loadPendingForUpdate(store, pending, uid);
	return buildQrScreenResult(env, data, pending, recipient);
}

async function handleConfirmPayment(
	env: Env,
	store: Store,
	discordUserId: string,
	customId: string
): Promise<DiscordInteractionResult> {
	const { pending, uid } = await requireOwnedPendingPayment(
		store,
		discordUserId,
		customId,
		BALANCE_PAID_PREFIX
	);
	let data = await loadBalanceData(store, pending.groupId, uid);
	const recipient = data.members.find((member) => member.id === pending.recipientId);
	const existing = data.ledger.find((entry) => entry.id === `qr-${pending.id}`);
	if (!existing) {
		const currentBalance = pairBalance(data.ledger, uid, pending.recipientId);
		if (!recipient?.active || currentBalance !== pending.amount || currentBalance <= 0)
			throw new DomainError(
				'Công nợ đã thay đổi hoặc người nhận không còn hoạt động. Hãy gửi lại /balance để tạo mã QR mới.'
			);
		await groupCommand(store, pending.groupId, uid, 'confirmQrPayment', {
			id: pending.id,
			to: pending.recipientId,
			amount: pending.amount
		});
		data = await loadBalanceData(store, pending.groupId, uid);
	}
	return createBalanceContinuation(
		store,
		env,
		data,
		`Đã ghi thanh toán ${currency(pending.amount)} cho ${recipient?.name ?? pending.recipientId}.`
	);
}

async function processDiscordInteractionPayload(
	payload: unknown,
	env: Env,
	store: Store
): Promise<DiscordInteractionResult> {
	if (!payload || typeof payload !== 'object')
		throw new DomainError('Dữ liệu tương tác Discord không hợp lệ.', 400);
	const interaction = payload as DiscordInteraction;

	if (interaction.type === InteractionType.PING) return { body: { type: InteractionResponseType.PONG } };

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

		return {
			body: {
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
			}
		};
	}

	if (interaction.type === InteractionType.MESSAGE_COMPONENT) {
		const customId = interaction.data?.custom_id;
		if (typeof customId !== 'string') return ephemeralMessage('Thao tác không được hỗ trợ.');
		const discordUserId = actorDiscordId(interaction);
		if (!discordUserId) return ephemeralMessage('Không xác định được ID tài khoản Discord của bạn.');
		const componentType = interaction.data?.component_type;
		try {
			if (componentType === ComponentType.STRING_SELECT && customId.startsWith(BALANCE_GROUP_SELECT_PREFIX))
				return await handleGroupSelect(interaction, env, store, discordUserId);
			if (componentType === ComponentType.STRING_SELECT && customId.startsWith(BALANCE_QR_SELECT_PREFIX))
				return await handleCreditorSelect(interaction, env, store, discordUserId, customId);
			if (componentType === ComponentType.BUTTON && customId.startsWith(BALANCE_REVIEW_PREFIX))
				return await handleReviewPayment(env, store, discordUserId, customId);
			if (componentType === ComponentType.BUTTON && customId.startsWith(BALANCE_CANCEL_PREFIX))
				return await handleCancelPayment(env, store, discordUserId, customId);
			if (componentType === ComponentType.BUTTON && customId.startsWith(BALANCE_PAID_PREFIX))
				return await handleConfirmPayment(env, store, discordUserId, customId);
			return ephemeralMessage('Thao tác không được hỗ trợ.');
		} catch (error) {
			if (error instanceof DomainError) return ephemeralMessage(error.message);
			throw error;
		}
	}

	throw new DomainError('Loại tương tác Discord không được hỗ trợ.', 400);
}
