import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../worker/src/index';
import type { Env } from '../../worker/src/env';
import type { DataStore, Write } from '../../worker/src/store';
import { createStore } from '../../worker/src/database';
import { Discord } from '../../worker/src/discord';
import {
	BALANCE_CANCEL_PREFIX,
	BALANCE_GROUP_SELECT_PREFIX,
	BALANCE_PAID_PREFIX,
	BALANCE_QR_SELECT_PREFIX,
	BALANCE_REVIEW_PREFIX,
	ButtonStyle,
	ComponentType,
	DISCORD_COMMANDS,
	handleDiscordInteractionPayload,
	InteractionResponseType,
	InteractionType,
	MessageFlags,
	verifyDiscordSignature
} from '../../worker/src/discord-interactions';
import { memberBalanceMessage } from '../../src/lib/domain/notifications';
import type { Group, LedgerEntry, Member } from '../../src/lib/domain/types';

vi.mock('../../worker/src/database', () => ({ createStore: vi.fn() }));
vi.mock('../../worker/src/database-reset', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../worker/src/database-reset')>();
	return { ...actual, requireAvailableDatabase: vi.fn(async () => {}) };
});

const USER_DISCORD_ID = '100000000000000001';
const OTHER_DISCORD_ID = '100000000000000099';
const ME = `discord_${USER_DISCORD_ID}`;
const A = 'discord_100000000000000002';
const B = 'discord_100000000000000003';
const C = 'discord_100000000000000004';
const D = 'discord_100000000000000005';
const E = 'discord_100000000000000006';
const ORIGIN = 'https://app.example';

function member(id: string, name: string, active = true): Member {
	return {
		id,
		name,
		active,
		role: 'member',
		bankCode: '970436',
		bankAccount: '0123456789',
		color: '#315e47'
	};
}

function entry(
	id: string,
	from: string,
	to: string,
	amount: number,
	type: LedgerEntry['type'] = 'debt'
): LedgerEntry {
	return {
		id,
		from,
		to,
		type,
		amount,
		date: '2026-11-29T12:00:00.000Z',
		description: 'Bữa trưa',
		note: '',
		creator: to,
		source: 'bill',
		reference: 'bill-1'
	};
}

function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
	return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

let keyPair: CryptoKeyPair;
let publicKeyHex: string;

beforeAll(async () => {
	keyPair = (await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])) as CryptoKeyPair;
	publicKeyHex = bytesToHex(await crypto.subtle.exportKey('raw', keyPair.publicKey));
});

async function multipartInteraction(response: Response) {
	expect(response.headers.get('content-type')).toContain('multipart/form-data');
	const form = await response.formData();
	const payload = JSON.parse(String(form.get('payload_json'))) as {
		type: number;
		data: {
			content: string;
			embeds: { title: string; description: string; image?: { url: string } }[];
			components: {
				components: {
					type: number;
					style: number;
					label: string;
					custom_id: string;
				}[];
			}[];
			attachments: { id: number; filename: string; description?: string }[];
		};
	};
	const file = form.get('files[0]');
	expect(file).toBeInstanceOf(File);
	const bytes = new Uint8Array(await (file as File).arrayBuffer());
	return { payload, file: file as File, bytes };
}

async function signedInteractionRequest(payload: unknown, timestamp = '1764435600') {
	const body = JSON.stringify(payload);
	const signature = await crypto.subtle.sign(
		'Ed25519',
		keyPair.privateKey,
		new TextEncoder().encode(timestamp + body)
	);
	return new Request('http://127.0.0.1:8787/discord/interactions', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'x-signature-ed25519': bytesToHex(signature),
			'x-signature-timestamp': timestamp
		},
		body
	});
}

function makeEnv(overrides: Partial<Env> = {}): Env {
	return {
		APP_ENV: 'local',
		FRONTEND_ORIGIN: ORIGIN,
		FIREBASE_PROJECT_ID: 'demo-lunchroom',
		FIREBASE_API_KEY: 'demo-key',
		FIREBASE_AUTH_DOMAIN: 'localhost',
		FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
		FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
		DISCORD_PUBLIC_KEY: publicKeyHex,
		...overrides
	} as Env;
}

function memoryStore(records: Map<string, unknown>): DataStore {
	function apply(writes: Write[]) {
		for (const write of writes) {
			if ('delete' in write) records.delete(write.path);
			else records.set(write.path, structuredClone(write.value));
		}
	}
	return {
		async get<T>(path: string) {
			return (structuredClone(records.get(path)) as T | undefined) ?? null;
		},
		async getMany<T>(paths: string[]) {
			const map = new Map<string, T | null>();
			for (const path of paths) map.set(path, (structuredClone(records.get(path)) as T | undefined) ?? null);
			return map;
		},
		async list<T>(collectionPath: string) {
			const prefix = `${collectionPath}/`;
			const items: T[] = [];
			for (const [path, value] of records.entries()) {
				if (!path.startsWith(prefix)) continue;
				if (path.slice(prefix.length).includes('/')) continue;
				items.push(structuredClone(value) as T);
			}
			return items;
		},
		write(path: string, value: object, createOnly = false): Write {
			return { path, value, ...(createOnly ? { createOnly } : {}) };
		},
		delete(path: string): Write {
			return { path, delete: true };
		},
		async commit(writes: Write[]) {
			apply(writes);
		},
		async transaction<T>(operation: (transaction: string, writes: Write[]) => Promise<T>) {
			const writes: Write[] = [];
			const result = await operation('transaction', writes);
			apply(writes);
			return result;
		},
		collectionIds: vi.fn(),
		documentPaths: vi.fn(),
		close: vi.fn(async () => {})
	} as unknown as DataStore;
}

function fixtureRecords() {
	const groupA: Group = {
		id: 'group-a',
		name: 'Group A',
		discordGuildId: '300000000000000001',
		createdBy: ME,
		createdAt: '2026-10-01T00:00:00.000Z',
		version: 3
	};
	const groupB: Group = {
		id: 'group-b',
		name: 'Group B',
		discordGuildId: '300000000000000002',
		createdBy: ME,
		createdAt: '2026-10-02T00:00:00.000Z',
		version: 1
	};
	const inactiveGroup: Group = {
		id: 'group-inactive',
		name: 'Inactive Group',
		discordGuildId: '300000000000000003',
		createdBy: A,
		createdAt: '2026-10-03T00:00:00.000Z',
		version: 1
	};
	const otherGroup: Group = {
		id: 'group-other',
		name: 'Other Group',
		discordGuildId: '300000000000000004',
		createdBy: A,
		createdAt: '2026-10-04T00:00:00.000Z',
		version: 1
	};

	const records = new Map<string, unknown>([
		['groups/group-a', groupA],
		['groups/group-b', groupB],
		['groups/group-inactive', inactiveGroup],
		['groups/group-other', otherGroup],
		[`groups/group-a/members/${ME}`, member(ME, 'Me', true)],
		[`groups/group-a/members/${A}`, member(A, 'A', true)],
		[`groups/group-a/members/${B}`, member(B, 'B', true)],
		[`groups/group-a/members/${C}`, member(C, 'C', true)],
		[`groups/group-a/members/${D}`, member(D, 'D', true)],
		[`groups/group-a/members/${E}`, member(E, 'E', true)],
		['groups/group-a/ledger/l1', entry('l1', A, ME, 100000)],
		['groups/group-a/ledger/l2', entry('l2', B, ME, 88888)],
		['groups/group-a/ledger/l3', entry('l3', C, ME, 1000)],
		['groups/group-a/ledger/l4', entry('l4', ME, D, 100000)],
		['groups/group-a/ledger/l5', entry('l5', ME, E, 30000)],
		[`groups/group-b/members/${ME}`, member(ME, 'Me', true)],
		[`groups/group-b/members/${A}`, member(A, 'A', true)],
		[`groups/group-inactive/members/${ME}`, member(ME, 'Me', false)],
		[`groups/group-other/members/${A}`, member(A, 'A', true)]
	]);
	return records;
}

beforeEach(() => {
	vi.clearAllMocks();
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('memberBalanceMessage', () => {
	it('formats the debt book into a single embed with owed, owing, totals and payment link', () => {
		const members = [
			member(ME, 'Me'),
			member(A, 'A'),
			member(B, 'B'),
			member(C, 'C'),
			member(D, 'D'),
			member(E, 'E')
		];
		const ledger = [
			entry('e1', C, ME, 1000),
			entry('e2', A, ME, 100000),
			entry('e3', B, ME, 88888),
			entry('e4', ME, E, 30000),
			entry('e5', ME, D, 100000)
		];

		const message = memberBalanceMessage(members, ledger, { id: 'group-a', name: 'Group A' }, ME, ORIGIN);

		expect(message.embeds).toHaveLength(1);
		const [embed] = message.embeds;
		expect(embed.title).toBe('Nhóm: Group A');
		expect(embed.color).toBe(0x315e47);
		expect(embed.description).toBe(
			[
				'**Những người đang nợ bạn:**',
				'- A đang nợ bạn 100.000 ₫',
				'- B đang nợ bạn 88.888 ₫',
				'- C đang nợ bạn 1.000 ₫',
				'**Tổng cộng:** 189.888 ₫',
				'',
				'**Những người bạn đang nợ:**',
				'- Bạn phải trả D 100.000 ₫',
				'- Bạn phải trả E 30.000 ₫',
				'**Tổng cộng:** 130.000 ₫',
				'',
				'**Tổng công nợ:** 59.888 ₫',
				'',
				'[Link trả tiền](<https://app.example/balances?group=group-a>)'
			].join('\n')
		);
	});

	it('keeps the payment link on the group balance page even with one creditor', () => {
		const members = [member(ME, 'Me'), member(D, 'D')];
		const ledger = [entry('e1', ME, D, 45000)];

		const message = memberBalanceMessage(members, ledger, { id: 'group-a', name: 'Group A' }, ME, ORIGIN);
		const [embed] = message.embeds;

		expect(embed.description).toContain('**Những người đang nợ bạn:**\nKhông có.');
		expect(embed.description).not.toContain('**Tổng cộng:** 0 ₫');
		expect(embed.description).toContain(
			'**Những người bạn đang nợ:**\n- Bạn phải trả D 45.000 ₫\n**Tổng cộng:** 45.000 ₫'
		);
		expect(embed.description).not.toContain('**Tổng công nợ:**');
		expect(embed.description).toContain('[Link trả tiền](<https://app.example/balances?group=group-a>)');
		expect(embed.description).not.toContain('&to=');
	});

	it('reflects payments, settled pairs, and inactive members with outstanding balances', () => {
		const members = [member(ME, 'Me'), member(A, 'A', false), member(B, 'B', true)];
		const ledger = [
			entry('e1', A, ME, 50000, 'debt'),
			entry('e2', A, ME, 20000, 'payment'),
			entry('e3', ME, B, 40000, 'debt'),
			entry('e4', ME, B, 40000, 'payment')
		];

		const message = memberBalanceMessage(members, ledger, { id: 'g1', name: 'Lunch' }, ME, ORIGIN);
		const description = message.embeds[0].description!;

		expect(description).toContain('- A đang nợ bạn 30.000 ₫');
		expect(description).toContain('**Tổng cộng:** 30.000 ₫');
		expect(description).not.toContain('B');
		expect(description).toContain('**Những người bạn đang nợ:**\nKhông có.');
		expect(description).not.toContain('**Tổng cộng:** 0 ₫');
		expect(description).not.toContain('**Tổng công nợ:**');
	});

	it('escapes Discord markdown in member names and respects Discord embed limits for large groups', () => {
		const members = [
			member(ME, 'Me'),
			...Array.from({ length: 180 }, (_, i) =>
				member(`discord_${100000000000001000n + BigInt(i)}`, `*Member_${i}_[test]*`.padEnd(60, 'x'))
			)
		];
		const ledger = members
			.slice(1)
			.map((other, i) =>
				i % 2 === 0 ? entry(`d-${i}`, other.id, ME, 10000 + i) : entry(`o-${i}`, ME, other.id, 5000 + i)
			);

		const message = memberBalanceMessage(members, ledger, { id: 'big', name: 'G'.repeat(150) }, ME, ORIGIN);
		const [embed] = message.embeds;

		expect(embed.title!.length).toBeLessThanOrEqual(256);
		expect(embed.description!.length).toBeLessThanOrEqual(4096);
		expect(embed.description).toContain('\\*Member\\_');
		expect(embed.description).toContain('người khác ([xem chi tiết]');
		expect(embed.description).toContain('**Tổng công nợ:**');
		expect(embed.description).toContain('[Link trả tiền](<https://app.example/balances?group=big>)');
	});
});

describe('Discord /balance slash command and interactions endpoint', () => {
	it('verifies Ed25519 signatures and responds PONG to PING even during maintenance', async () => {
		const store = memoryStore(new Map());
		vi.mocked(createStore).mockReturnValue(store);

		// Missing signature headers -> 401
		const unsigned = await worker.fetch(
			new Request('http://127.0.0.1:8787/discord/interactions', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ type: InteractionType.PING })
			}),
			makeEnv()
		);
		expect(unsigned.status).toBe(401);

		// Tampered signature -> 401
		const tamperedReq = await signedInteractionRequest({ type: InteractionType.PING });
		const tampered = await worker.fetch(
			new Request(tamperedReq.url, {
				method: 'POST',
				headers: {
					'content-type': 'application/json',
					'x-signature-ed25519': '0'.repeat(128),
					'x-signature-timestamp': tamperedReq.headers.get('x-signature-timestamp')!
				},
				body: await tamperedReq.text()
			}),
			makeEnv()
		);
		expect(tampered.status).toBe(401);

		// Missing DISCORD_PUBLIC_KEY -> 503
		const unconfigured = await worker.fetch(
			await signedInteractionRequest({ type: InteractionType.PING }),
			makeEnv({ DISCORD_PUBLIC_KEY: '' })
		);
		expect(unconfigured.status).toBe(503);

		// Valid signed PING during maintenance -> 200 PONG
		const pong = await worker.fetch(
			await signedInteractionRequest({ type: InteractionType.PING }),
			makeEnv({ DATABASE_MAINTENANCE: 'true' })
		);
		expect(pong.status).toBe(200);
		expect(await pong.json()).toEqual({ type: InteractionResponseType.PONG });

		expect(await verifyDiscordSignature('not-hex', '0'.repeat(128), '123', '{}')).toBe(false);
	});

	it('completes the full /balance QR flow: group -> creditor select -> QR attachment -> confirm payment', async () => {
		const store = memoryStore(fixtureRecords());
		vi.mocked(createStore).mockReturnValue(store);

		// Step 1 & 2: User invokes /balance in a guild
		const commandResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.APPLICATION_COMMAND,
				member: { user: { id: USER_DISCORD_ID } },
				data: { name: 'balance' }
			}),
			makeEnv()
		);
		expect(commandResponse.status).toBe(200);
		const menuBody = (await commandResponse.json()) as {
			type: number;
			data: {
				content: string;
				flags: number;
				components: {
					type: number;
					components: {
						type: number;
						custom_id: string;
						min_values: number;
						max_values: number;
						options: { label: string; value: string }[];
					}[];
				}[];
			};
		};
		expect(menuBody.type).toBe(InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE);
		expect(menuBody.data.flags).toBe(MessageFlags.EPHEMERAL);
		expect(menuBody.data.components).toHaveLength(1);
		const row = menuBody.data.components[0];
		expect(row.type).toBe(ComponentType.ACTION_ROW);
		const select = row.components[0];
		expect(select.type).toBe(ComponentType.STRING_SELECT);
		expect(select.custom_id).toBe(`${BALANCE_GROUP_SELECT_PREFIX}${USER_DISCORD_ID}`);
		expect(select.min_values).toBe(1);
		expect(select.max_values).toBe(1);
		// Only active groups the user belongs to (excludes group-inactive and group-other)
		expect(select.options).toEqual([
			{ label: 'Group A', value: 'group-a' },
			{ label: 'Group B', value: 'group-b' }
		]);

		// Step 3: User selects "Group A", which has two payable creditors
		const selectResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				member: { user: { id: USER_DISCORD_ID } },
				data: {
					component_type: ComponentType.STRING_SELECT,
					custom_id: select.custom_id,
					values: ['group-a']
				}
			}),
			makeEnv()
		);
		expect(selectResponse.status).toBe(200);
		const embedBody = (await selectResponse.json()) as {
			type: number;
			data: {
				content: string;
				components: {
					components: {
						type: number;
						custom_id: string;
						placeholder: string;
						options: { label: string; value: string }[];
					}[];
				}[];
				embeds: { title: string; description: string; color: number }[];
			};
		};
		expect(embedBody.type).toBe(InteractionResponseType.UPDATE_MESSAGE);
		expect(embedBody.data.content).toBe('');
		const creditorSelect = embedBody.data.components[0].components[0];
		expect(creditorSelect.type).toBe(ComponentType.STRING_SELECT);
		expect(creditorSelect.custom_id).toMatch(new RegExp(`^${BALANCE_QR_SELECT_PREFIX}`));
		expect(creditorSelect.placeholder).toBe('Chọn người muốn thanh toán QR');
		expect(creditorSelect.options.map((option) => option.value)).toEqual([D, E]);
		expect(creditorSelect.options[0].label).toBe('D · 100.000 ₫');
		expect(embedBody.data.embeds).toHaveLength(1);
		expect(embedBody.data.embeds[0].title).toBe('Nhóm: Group A');
		expect(embedBody.data.embeds[0].description).toBe(
			[
				'**Những người đang nợ bạn:**',
				'- A đang nợ bạn 100.000 ₫',
				'- B đang nợ bạn 88.888 ₫',
				'- C đang nợ bạn 1.000 ₫',
				'**Tổng cộng:** 189.888 ₫',
				'',
				'**Những người bạn đang nợ:**',
				'- Bạn phải trả D 100.000 ₫',
				'- Bạn phải trả E 30.000 ₫',
				'**Tổng cộng:** 130.000 ₫',
				'',
				'**Tổng công nợ:** 59.888 ₫',
				'',
				'[Link trả tiền](<https://app.example/balances?group=group-a>)'
			].join('\n')
		);

		// Step 4: User chooses creditor D and receives the QR attachment + confirm button
		const qrResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				member: { user: { id: USER_DISCORD_ID } },
				data: {
					component_type: ComponentType.STRING_SELECT,
					custom_id: creditorSelect.custom_id,
					values: [D]
				}
			}),
			makeEnv()
		);
		expect(qrResponse.status).toBe(200);
		const qr = await multipartInteraction(qrResponse);
		expect(qr.payload.type).toBe(InteractionResponseType.UPDATE_MESSAGE);
		expect(qr.payload.data.content).toBe('');
		expect(qr.payload.data.embeds).toHaveLength(2);
		expect(qr.payload.data.embeds[1]).toMatchObject({
			title: 'Thanh toán QR · D',
			image: { url: 'attachment://vietqr.png' }
		});
		expect(qr.payload.data.embeds[1].description).toBe('Quét mã VietQR để chuyển **100.000 ₫** cho **D**.');
		expect(qr.payload.data.embeds[1].description).not.toContain('Trước khi ghi nhận');
		expect(qr.payload.data.embeds[1].description).not.toContain('Sau khi ghi nhận');
		expect(qr.payload.data.embeds[1].description).not.toContain('Sau khi chuyển khoản thành công');
		expect(qr.payload.data.attachments).toEqual([
			{ id: 0, filename: 'vietqr.png', description: 'Mã VietQR thanh toán' }
		]);
		const reviewButton = qr.payload.data.components[0].components[0];
		expect(reviewButton).toMatchObject({
			type: ComponentType.BUTTON,
			style: ButtonStyle.SECONDARY,
			label: 'Tôi đã chuyển 100.000 ₫ cho D'
		});
		expect(reviewButton.custom_id).toMatch(new RegExp(`^${BALANCE_REVIEW_PREFIX}`));
		expect(qr.file.name).toBe('vietqr.png');
		expect([...qr.bytes.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
		expect(qr.bytes.length).toBeGreaterThan(100);

		// Another Discord user cannot confirm someone else's payment
		const hijacked = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				user: { id: OTHER_DISCORD_ID },
				data: { component_type: ComponentType.BUTTON, custom_id: reviewButton.custom_id }
			}),
			makeEnv()
		);
		const hijackedBody = (await hijacked.json()) as {
			type: number;
			data: { content: string; flags: number };
		};
		expect(hijackedBody.type).toBe(InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE);
		expect(hijackedBody.data.flags).toBe(MessageFlags.EPHEMERAL);
		expect(hijackedBody.data.content).toBe('Bạn không thể xác nhận thanh toán của người khác.');

		// Step 5: Review step summarizes before/after and asks for explicit confirmation
		const reviewResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				member: { user: { id: USER_DISCORD_ID } },
				data: { component_type: ComponentType.BUTTON, custom_id: reviewButton.custom_id }
			}),
			makeEnv()
		);
		const reviewBody = (await reviewResponse.json()) as {
			type: number;
			data: {
				content: string;
				attachments: unknown[];
				embeds: { title: string; description: string }[];
				components: {
					components: { type: number; style: number; label: string; custom_id: string }[];
				}[];
			};
		};
		expect(reviewBody.type).toBe(InteractionResponseType.UPDATE_MESSAGE);
		expect(reviewBody.data.content).toBe('');
		expect(reviewBody.data.attachments).toEqual([]);
		expect(reviewBody.data.embeds[0].title).toBe('Xác nhận thanh toán · D');
		expect(reviewBody.data.embeds[0].description).toContain(
			'Bạn sắp ghi thanh toán **100.000 ₫** cho **D** trong nhóm **Group A**.'
		);
		expect(reviewBody.data.embeds[0].description).not.toContain('Trước khi ghi nhận');
		expect(reviewBody.data.embeds[0].description).not.toContain('Sau khi ghi nhận');
		const [cancelButton, confirmButton] = reviewBody.data.components[0].components;
		expect(cancelButton).toMatchObject({
			type: ComponentType.BUTTON,
			style: ButtonStyle.SECONDARY,
			label: 'Hủy'
		});
		expect(cancelButton.custom_id).toMatch(new RegExp(`^${BALANCE_CANCEL_PREFIX}`));
		expect(confirmButton).toMatchObject({
			type: ComponentType.BUTTON,
			style: ButtonStyle.PRIMARY,
			label: 'Đúng, ghi nhận'
		});
		expect(confirmButton.custom_id).toMatch(new RegExp(`^${BALANCE_PAID_PREFIX}`));

		// Hủy returns to the QR screen with the same amount-specific review button
		const cancelResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				member: { user: { id: USER_DISCORD_ID } },
				data: { component_type: ComponentType.BUTTON, custom_id: cancelButton.custom_id }
			}),
			makeEnv()
		);
		const cancelledQr = await multipartInteraction(cancelResponse);
		expect(cancelledQr.payload.data.embeds[1].title).toBe('Thanh toán QR · D');
		expect(cancelledQr.payload.data.components[0].components[0]).toMatchObject({
			type: ComponentType.BUTTON,
			style: ButtonStyle.SECONDARY,
			label: 'Tôi đã chuyển 100.000 ₫ cho D'
		});
		expect(cancelledQr.payload.data.components[0].components[0].custom_id).toBe(reviewButton.custom_id);
		expect([...cancelledQr.bytes.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

		// Step 6: Payer confirms, which records the QR payment atomically
		const confirmResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				member: { user: { id: USER_DISCORD_ID } },
				data: { component_type: ComponentType.BUTTON, custom_id: confirmButton.custom_id }
			}),
			makeEnv()
		);
		expect(confirmResponse.status).toBe(200);
		const continuation = (await confirmResponse.json()) as {
			type: number;
			data: {
				content: string;
				attachments: unknown[];
				embeds: { description: string }[];
				components: {
					components: { type: number; custom_id: string; options: { value: string; label: string }[] }[];
				}[];
			};
		};
		expect(continuation.type).toBe(InteractionResponseType.UPDATE_MESSAGE);
		expect(continuation.data.content).toBe('Đã ghi thanh toán 100.000 ₫ cho D.');
		expect(continuation.data.embeds[0].description).not.toContain('Bạn phải trả D');
		expect(continuation.data.embeds[0].description).toContain('Bạn phải trả E 30.000 ₫');
		expect(continuation.data.attachments).toEqual([]);
		const nextCreditor = continuation.data.components[0].components[0];
		expect(nextCreditor.type).toBe(ComponentType.STRING_SELECT);
		expect(nextCreditor.custom_id).toMatch(new RegExp(`^${BALANCE_QR_SELECT_PREFIX}`));
		expect(nextCreditor.options).toEqual([{ label: 'E · 30.000 ₫', value: E }]);
		const recorded = (await store.list<LedgerEntry>('groups/group-a/ledger')).filter(
			(item) => item.source === 'qr'
		);
		expect(recorded).toHaveLength(1);
		expect(recorded[0]).toMatchObject({ from: ME, to: D, amount: 100000, creator: ME });

		// Choosing the remaining single creditor shows their QR and button
		const nextQrResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				member: { user: { id: USER_DISCORD_ID } },
				data: {
					component_type: ComponentType.STRING_SELECT,
					custom_id: nextCreditor.custom_id,
					values: [E]
				}
			}),
			makeEnv()
		);
		const nextQr = await multipartInteraction(nextQrResponse);
		expect(nextQr.payload.data.embeds[1].title).toBe('Thanh toán QR · E');
		expect(nextQr.payload.data.embeds[1].description).toContain('**30.000 ₫**');
		const nextButton = nextQr.payload.data.components[0].components[0];
		expect(nextButton).toMatchObject({
			type: ComponentType.BUTTON,
			style: ButtonStyle.SECONDARY,
			label: 'Tôi đã chuyển 30.000 ₫ cho E'
		});
		expect(nextButton.custom_id).toMatch(new RegExp(`^${BALANCE_REVIEW_PREFIX}`));

		// A repeated click on the old confirm button is idempotent and returns the creditor picker
		const retry = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				member: { user: { id: USER_DISCORD_ID } },
				data: { component_type: ComponentType.BUTTON, custom_id: confirmButton.custom_id }
			}),
			makeEnv()
		);
		expect(retry.status).toBe(200);
		const retried = (await retry.json()) as {
			data: {
				content: string;
				components: { components: { type: number; options: { value: string }[] }[] }[];
			};
		};
		expect(retried.data.content).toContain('Đã ghi thanh toán');
		expect(retried.data.components[0].components[0].type).toBe(ComponentType.STRING_SELECT);
		expect(retried.data.components[0].components[0].options.map((option) => option.value)).toEqual([E]);
		expect(
			(await store.list<LedgerEntry>('groups/group-a/ledger')).filter((item) => item.source === 'qr')
		).toHaveLength(1);
	});

	it('skips the group picker when the member has exactly one active group', async () => {
		const records = fixtureRecords();
		records.delete('groups/group-b');
		vi.mocked(createStore).mockReturnValue(memoryStore(records));

		const response = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.APPLICATION_COMMAND,
				member: { user: { id: USER_DISCORD_ID } },
				data: { name: 'balance' }
			}),
			makeEnv()
		);
		const body = (await response.json()) as {
			type: number;
			data: {
				content: string;
				flags: number;
				embeds: { title: string; description: string }[];
				components: {
					components: {
						type: number;
						custom_id: string;
						options: { label: string; value: string }[];
					}[];
				}[];
			};
		};
		expect(body.type).toBe(InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE);
		expect(body.data.flags).toBe(MessageFlags.EPHEMERAL);
		expect(body.data.content).toBe('');
		expect(body.data.embeds).toHaveLength(1);
		expect(body.data.embeds[0].title).toBe('Nhóm: Group A');
		expect(body.data.components).toHaveLength(1);
		const select = body.data.components[0].components[0];
		expect(select.type).toBe(ComponentType.STRING_SELECT);
		expect(select.custom_id).toMatch(new RegExp(`^${BALANCE_QR_SELECT_PREFIX}`));
		expect(select.options.map((option) => option.value)).toEqual([D, E]);
	});

	it('works when invoked in a DM (using interaction.user instead of interaction.member)', async () => {
		const store = memoryStore(fixtureRecords());
		vi.mocked(createStore).mockReturnValue(store);

		const commandResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.APPLICATION_COMMAND,
				user: { id: USER_DISCORD_ID },
				data: { name: 'balance' }
			}),
			makeEnv()
		);
		const menuBody = (await commandResponse.json()) as {
			type: number;
			data: { components: { components: { custom_id: string; options: { value: string }[] }[] }[] };
		};
		expect(menuBody.type).toBe(InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE);
		expect(menuBody.data.components[0].components[0].options.map((o) => o.value)).toEqual([
			'group-a',
			'group-b'
		]);

		const selectResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				user: { id: USER_DISCORD_ID },
				data: {
					component_type: ComponentType.STRING_SELECT,
					custom_id: menuBody.data.components[0].components[0].custom_id,
					values: ['group-b']
				}
			}),
			makeEnv()
		);
		const embedBody = (await selectResponse.json()) as {
			type: number;
			data: { embeds: { title: string; description: string }[]; components: unknown[] };
		};
		expect(embedBody.type).toBe(InteractionResponseType.UPDATE_MESSAGE);
		expect(embedBody.data.embeds).toHaveLength(1);
		expect(embedBody.data.embeds[0].title).toBe('Nhóm: Group B');
		expect(embedBody.data.embeds[0].description).not.toContain('**Tổng công nợ:**');
		expect(embedBody.data.embeds[0].description).not.toContain('**Tổng cộng:** 0 ₫');
		expect(embedBody.data.components).toEqual([]);
	});

	it('asks which single creditor to pay before showing the QR and confirm button', async () => {
		const records = fixtureRecords();
		records.set('groups/group-b/ledger/owe-a', entry('owe-a', ME, A, 45000));
		vi.mocked(createStore).mockReturnValue(memoryStore(records));

		const menuResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.APPLICATION_COMMAND,
				user: { id: USER_DISCORD_ID },
				data: { name: 'balance' }
			}),
			makeEnv()
		);
		const menu = (await menuResponse.json()) as {
			data: { components: { components: { custom_id: string }[] }[] };
		};
		const selectResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				user: { id: USER_DISCORD_ID },
				data: {
					component_type: ComponentType.STRING_SELECT,
					custom_id: menu.data.components[0].components[0].custom_id,
					values: ['group-b']
				}
			}),
			makeEnv()
		);
		const creditorMenu = (await selectResponse.json()) as {
			type: number;
			data: {
				components: {
					components: {
						type: number;
						custom_id: string;
						options: { label: string; value: string }[];
					}[];
				}[];
			};
		};
		expect(creditorMenu.type).toBe(InteractionResponseType.UPDATE_MESSAGE);
		const creditorSelect = creditorMenu.data.components[0].components[0];
		expect(creditorSelect.type).toBe(ComponentType.STRING_SELECT);
		expect(creditorSelect.custom_id).toMatch(new RegExp(`^${BALANCE_QR_SELECT_PREFIX}`));
		expect(creditorSelect.options).toEqual([{ label: 'A · 45.000 ₫', value: A }]);

		const qrResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				user: { id: USER_DISCORD_ID },
				data: {
					component_type: ComponentType.STRING_SELECT,
					custom_id: creditorSelect.custom_id,
					values: [A]
				}
			}),
			makeEnv()
		);
		const qr = await multipartInteraction(qrResponse);
		expect(qr.payload.type).toBe(InteractionResponseType.UPDATE_MESSAGE);
		expect(qr.payload.data.content).toBe('');
		expect(qr.payload.data.embeds).toHaveLength(2);
		expect(qr.payload.data.embeds[1].title).toBe('Thanh toán QR · A');
		expect(qr.payload.data.embeds[1].description).toBe('Quét mã VietQR để chuyển **45.000 ₫** cho **A**.');
		expect(qr.payload.data.embeds[1].description).not.toContain('Trước khi ghi nhận');
		expect(qr.payload.data.embeds[1].description).not.toContain('Sau khi ghi nhận');
		expect(qr.payload.data.embeds[1].description).not.toContain('Sau khi chuyển khoản thành công');
		expect(qr.payload.data.embeds[1].image).toEqual({ url: 'attachment://vietqr.png' });
		expect(qr.payload.data.components[0].components[0]).toMatchObject({
			type: ComponentType.BUTTON,
			style: ButtonStyle.SECONDARY,
			label: 'Tôi đã chuyển 45.000 ₫ cho A'
		});
		const reviewButton = qr.payload.data.components[0].components[0];
		expect(reviewButton.custom_id).toMatch(new RegExp(`^${BALANCE_REVIEW_PREFIX}`));
		expect([...qr.bytes.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

		const reviewResponse = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				user: { id: USER_DISCORD_ID },
				data: { component_type: ComponentType.BUTTON, custom_id: reviewButton.custom_id }
			}),
			makeEnv()
		);
		const reviewBody = (await reviewResponse.json()) as {
			data: {
				content: string;
				embeds: { title: string; description: string }[];
				components: { components: { label: string; custom_id: string }[] }[];
			};
		};
		expect(reviewBody.data.content).toBe('');
		expect(reviewBody.data.embeds[0].title).toBe('Xác nhận thanh toán · A');
		expect(reviewBody.data.embeds[0].description).not.toContain('Trước khi ghi nhận');
		expect(reviewBody.data.embeds[0].description).not.toContain('Sau khi ghi nhận');
		expect(reviewBody.data.components[0].components.map((button) => button.label)).toEqual([
			'Hủy',
			'Đúng, ghi nhận'
		]);
		const confirmButton = reviewBody.data.components[0].components[1];
		expect(confirmButton.custom_id).toMatch(new RegExp(`^${BALANCE_PAID_PREFIX}`));

		const settled = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				user: { id: USER_DISCORD_ID },
				data: { component_type: ComponentType.BUTTON, custom_id: confirmButton.custom_id }
			}),
			makeEnv()
		);
		const settledBody = (await settled.json()) as {
			type: number;
			data: {
				content: string;
				components: unknown[];
				attachments: unknown[];
				embeds: { description: string }[];
			};
		};
		expect(settledBody.type).toBe(InteractionResponseType.UPDATE_MESSAGE);
		expect(settledBody.data.content).toBe('Đã ghi thanh toán 45.000 ₫ cho A.');
		expect(settledBody.data.components).toEqual([]);
		expect(settledBody.data.attachments).toEqual([]);
		expect(settledBody.data.embeds[0].description).not.toContain('**Tổng công nợ:**');
		expect(settledBody.data.embeds[0].description).not.toContain('**Tổng cộng:** 0 ₫');
	});

	it('informs users who have no active groups without rendering an empty select menu', async () => {
		const store = memoryStore(fixtureRecords());
		vi.mocked(createStore).mockReturnValue(store);

		const response = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.APPLICATION_COMMAND,
				user: { id: OTHER_DISCORD_ID },
				data: { name: 'balance' }
			}),
			makeEnv()
		);
		expect(response.status).toBe(200);
		const body = (await response.json()) as {
			type: number;
			data: { content: string; flags: number; components?: unknown[] };
		};
		expect(body.type).toBe(InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE);
		expect(body.data.flags).toBe(MessageFlags.EPHEMERAL);
		expect(body.data.content).toBe('Bạn đang không ở trong nhóm ăn uống nào.');
		expect(body.data.components).toBeUndefined();
	});

	it('caps dropdown options to Discord maximum of 25 groups', async () => {
		const records = new Map<string, unknown>();
		for (let i = 1; i <= 30; i++) {
			const id = `group-${String(i).padStart(2, '0')}`;
			records.set(`groups/${id}`, {
				id,
				name: `Group ${String(i).padStart(2, '0')}`,
				discordGuildId: String(300000000000000000n + BigInt(i)),
				createdBy: ME,
				createdAt: '2026-10-01T00:00:00.000Z',
				version: 1
			});
			records.set(`groups/${id}/members/${ME}`, member(ME, 'Me', true));
		}
		vi.mocked(createStore).mockReturnValue(memoryStore(records));

		const response = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.APPLICATION_COMMAND,
				user: { id: USER_DISCORD_ID },
				data: { name: 'balance' }
			}),
			makeEnv()
		);
		const body = (await response.json()) as {
			data: { components: { components: { options: unknown[] }[] }[] };
		};
		expect(body.data.components[0].components[0].options).toHaveLength(25);
	});

	it('blocks selecting another user menu or a group where membership is inactive', async () => {
		const records = fixtureRecords();
		const store = memoryStore(records);
		const listSpy = vi.spyOn(store, 'list');
		vi.mocked(createStore).mockReturnValue(store);

		// Another user clicking someone else's select menu
		const hijacked = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				user: { id: OTHER_DISCORD_ID },
				data: {
					component_type: ComponentType.STRING_SELECT,
					custom_id: `${BALANCE_GROUP_SELECT_PREFIX}${USER_DISCORD_ID}`,
					values: ['group-a']
				}
			}),
			makeEnv()
		);
		const hijackedBody = (await hijacked.json()) as {
			type: number;
			data: { content: string; flags: number };
		};
		expect(hijackedBody.type).toBe(InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE);
		expect(hijackedBody.data.flags).toBe(MessageFlags.EPHEMERAL);
		expect(hijackedBody.data.content).toContain('người khác');
		expect(listSpy).not.toHaveBeenCalled();

		// User selecting a group where they are inactive
		const inactive = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.MESSAGE_COMPONENT,
				user: { id: USER_DISCORD_ID },
				data: {
					component_type: ComponentType.STRING_SELECT,
					custom_id: `${BALANCE_GROUP_SELECT_PREFIX}${USER_DISCORD_ID}`,
					values: ['group-inactive']
				}
			}),
			makeEnv()
		);
		const inactiveBody = (await inactive.json()) as {
			type: number;
			data: { content: string; embeds: unknown[]; components: unknown[] };
		};
		expect(inactiveBody.type).toBe(InteractionResponseType.UPDATE_MESSAGE);
		expect(inactiveBody.data.content).toContain('chưa được kích hoạt');
		expect(inactiveBody.data.embeds).toEqual([]);
		expect(inactiveBody.data.components).toEqual([]);
		expect(listSpy).not.toHaveBeenCalled();
	});

	it('returns an ephemeral message for maintenance mode or unknown commands', async () => {
		vi.mocked(createStore).mockReturnValue(memoryStore(fixtureRecords()));

		const maintenance = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.APPLICATION_COMMAND,
				user: { id: USER_DISCORD_ID },
				data: { name: 'balance' }
			}),
			makeEnv({ DATABASE_MAINTENANCE: 'true' })
		);
		expect(maintenance.status).toBe(200);
		expect(await maintenance.json()).toMatchObject({
			type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
			data: { flags: MessageFlags.EPHEMERAL }
		});

		const unknown = await worker.fetch(
			await signedInteractionRequest({
				type: InteractionType.APPLICATION_COMMAND,
				user: { id: USER_DISCORD_ID },
				data: { name: 'unknown' }
			}),
			makeEnv()
		);
		expect(unknown.status).toBe(200);
		expect(await unknown.json()).toMatchObject({
			type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
			data: { content: 'Lệnh không được hỗ trợ.', flags: MessageFlags.EPHEMERAL }
		});
	});

	it('processes interactions through the local QA helper without Discord signature verification', async () => {
		vi.mocked(createStore).mockReturnValue(memoryStore(fixtureRecords()));

		const pong = await handleDiscordInteractionPayload(
			{ type: InteractionType.PING },
			makeEnv({ DISCORD_PUBLIC_KEY: '' }),
			memoryStore(new Map())
		);
		expect(await pong.json()).toEqual({ type: InteractionResponseType.PONG });

		const command = await handleDiscordInteractionPayload(
			{
				type: InteractionType.APPLICATION_COMMAND,
				user: { id: USER_DISCORD_ID },
				data: { name: 'balance' }
			},
			makeEnv({ DISCORD_PUBLIC_KEY: '' }),
			memoryStore(fixtureRecords())
		);
		expect(command.status).toBe(200);
		const body = (await command.json()) as {
			data: { content: string; components: { components: { options: { value: string }[] }[] }[] };
		};
		expect(body.data.content).toBe('Chọn nhóm để xem thông tin nợ của bạn:');
		expect(body.data.components[0].components[0].options.map((option) => option.value)).toEqual([
			'group-a',
			'group-b'
		]);

		await expect(
			handleDiscordInteractionPayload(null, makeEnv(), memoryStore(new Map()))
		).rejects.toMatchObject({ status: 400 });
	});

	it('registers the /balance slash command with Discord API', async () => {
		const discord = new Discord({
			APP_ENV: 'production',
			DISCORD_CLIENT_ID: '999000000000000001',
			DISCORD_BOT_TOKEN: 'bot-token'
		} as Env);
		const api = vi.spyOn(discord, 'api').mockResolvedValue([{ id: '1', name: 'balance' }]);

		await discord.registerCommands(DISCORD_COMMANDS);
		expect(api).toHaveBeenCalledWith('/applications/999000000000000001/commands', {
			method: 'PUT',
			body: JSON.stringify(DISCORD_COMMANDS)
		});

		await discord.registerCommands(DISCORD_COMMANDS, '300000000000000001');
		expect(api).toHaveBeenCalledWith('/applications/999000000000000001/guilds/300000000000000001/commands', {
			method: 'PUT',
			body: JSON.stringify(DISCORD_COMMANDS)
		});
	});
});
