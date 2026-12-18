import type { Bill, Group, LedgerEntry, Member } from './types';
import { billDateLabel, currency, pairBalance } from './ledger';

export type DiscordEmbed = {
	title?: string;
	description?: string;
	color: number;
	image?: { url: string };
};
export type DiscordMessage = { content?: string; embeds: DiscordEmbed[] };

function text(value: string, limit: number) {
	const characters = Array.from(value.replace(/\s+/g, ' ').trim());
	const shortened =
		characters.length > limit ? characters.slice(0, limit - 1).join('') + '…' : characters.join('');
	return shortened.replace(/([\\`*_~|\[\]<>])/g, '\\$1');
}

/** Builds personalized rich embeds; receipt images use private uploaded attachments. */
export function billNotificationMessage(
	bill: Bill,
	group: Pick<Group, 'id' | 'name'>,
	recipient: string,
	origin: string,
	attachmentName?: string
): DiscordMessage {
	const line = bill.lines.find((entry) => entry.memberId === recipient);
	if (!line) throw new Error('Notification recipient is not a bill participant.');
	const paymentUrl = new URL('/balances', origin);
	paymentUrl.searchParams.set('group', group.id);
	const billUrl = new URL('/activity', origin);
	billUrl.searchParams.set('group', group.id);
	billUrl.searchParams.set('bill', bill.id);
	const others = bill.lines.filter((entry) => entry.memberId !== recipient);
	const heading = [
		`**Hoá đơn:** ${text(bill.description, 160)} ngày ${billDateLabel(bill.date)}`,
		`**Người thanh toán:** ${text(bill.memberNames?.[bill.organizer] ?? bill.organizer, 100)}`,
		'',
		`**${bill.alreadyPaid ? 'Đã thanh toán' : 'Bạn phải trả'}: ${currency(line.amount)}**${line.description ? ` cho ${text(line.description, 120)}` : ''}`,
		...(others.length ? ['', '**Người khác:**'] : [])
	].join('\n');
	const ending = `${others.length ? `\n\n**Tổng cộng: ${currency(bill.total)}**` : ''}${
		bill.alreadyPaid
			? `\n\n**Trạng thái:** Mọi người đã thanh toán đầy đủ.\n\n[Xem hóa đơn](<${billUrl.href}>)`
			: `\n\n[Link nhóm](<${paymentUrl.href}>)`
	}`;
	const rows: string[] = [];
	for (const other of others) {
		const row = `- ${text(bill.memberNames?.[other.memberId] ?? other.memberId, 60)} ${bill.alreadyPaid ? 'đã thanh toán' : 'trả'} ${currency(other.amount)}${other.description ? ` cho ${text(other.description, 100)}` : ''}`;
		const remaining = others.length - rows.length - 1;
		const overflow = remaining ? `\n- … và ${remaining} người khác ([xem hóa đơn](<${billUrl.href}>)).` : '';
		if (`${heading}\n${[...rows, row].join('\n')}${overflow}${ending}`.length > 4096) break;
		rows.push(row);
	}
	if (rows.length < others.length)
		rows.push(`- … và ${others.length - rows.length} người khác ([xem hóa đơn](<${billUrl.href}>)).`);
	const title = `Nhóm: ${group.name.replace(/\s+/g, ' ').trim().slice(0, 100)}`;
	const description = `${heading}${others.length ? `\n${rows.join('\n')}` : ''}${ending}`;
	const color = 0x315e47;
	return {
		embeds: attachmentName
			? [
					{ title, color, image: { url: `attachment://${attachmentName}` } },
					{ color, description }
				]
			: [{ title, color, description }]
	};
}

export type MemberBalanceItem = { id: string; name: string; amount: number };
export type MemberBalanceSummary = {
	owedByOthers: MemberBalanceItem[];
	owesOthers: MemberBalanceItem[];
	owedTotal: number;
	owingTotal: number;
	net: number;
};

/** Aggregates a member's net pair balances from the ledger. */
export function memberBalanceSummary(
	members: Pick<Member, 'id' | 'name'>[],
	ledger: LedgerEntry[],
	memberId: string
): MemberBalanceSummary {
	const names = new Map(members.map((member) => [member.id, member.name]));
	const counterpartyIds = new Set(members.map((member) => member.id));
	for (const entry of ledger) {
		if (entry.from === memberId) counterpartyIds.add(entry.to);
		else if (entry.to === memberId) counterpartyIds.add(entry.from);
	}
	counterpartyIds.delete(memberId);

	const owedByOthers: MemberBalanceItem[] = [];
	const owesOthers: MemberBalanceItem[] = [];
	for (const id of counterpartyIds) {
		const balance = pairBalance(ledger, memberId, id);
		if (!balance) continue;
		const name = names.get(id) ?? id;
		if (balance < 0) owedByOthers.push({ id, name, amount: -balance });
		else owesOthers.push({ id, name, amount: balance });
	}
	const byAmountDesc = (a: MemberBalanceItem, b: MemberBalanceItem) =>
		b.amount - a.amount || a.name.localeCompare(b.name, 'vi');
	owedByOthers.sort(byAmountDesc);
	owesOthers.sort(byAmountDesc);
	const owedTotal = owedByOthers.reduce((sum, item) => sum + item.amount, 0);
	const owingTotal = owesOthers.reduce((sum, item) => sum + item.amount, 0);
	return { owedByOthers, owesOthers, owedTotal, owingTotal, net: owedTotal - owingTotal };
}

/** Builds a single-embed personal debt book for a group member. */
export function memberBalanceMessage(
	members: Pick<Member, 'id' | 'name'>[],
	ledger: LedgerEntry[],
	group: Pick<Group, 'id' | 'name'>,
	memberId: string,
	origin: string
): DiscordMessage {
	const { owedByOthers, owesOthers, owedTotal, owingTotal, net } = memberBalanceSummary(
		members,
		ledger,
		memberId
	);

	const paymentUrl = new URL('/balances', origin);
	paymentUrl.searchParams.set('group', group.id);

	const owedRows = owedByOthers.map(
		(item) => `- ${text(item.name, 60)} đang nợ bạn ${currency(item.amount)}`
	);
	const owingRows = owesOthers.map(
		(item) => `- Bạn phải trả ${text(item.name, 60)} ${currency(item.amount)}`
	);
	const renderSection = (heading: string, rows: string[], count: number, total: number) => {
		const lines = [heading];
		if (!rows.length) lines.push('Không có.');
		else {
			lines.push(...rows.slice(0, count));
			const remaining = rows.length - count;
			if (remaining > 0) lines.push(`- … và ${remaining} người khác ([xem chi tiết](<${paymentUrl.href}>)).`);
			lines.push(`**Tổng cộng:** ${currency(total)}`);
		}
		return lines.join('\n');
	};
	const render = (owedCount: number, owingCount: number) => {
		const sections = [
			renderSection('**Những người đang nợ bạn:**', owedRows, owedCount, owedTotal),
			renderSection('**Những người bạn đang nợ:**', owingRows, owingCount, owingTotal)
		];
		if (owedByOthers.length && owesOthers.length) sections.push(`**Tổng công nợ:** ${currency(net)}`);
		sections.push(`[Link nhóm](<${paymentUrl.href}>)`);
		return sections.join('\n\n');
	};

	let owedCount = owedRows.length;
	let owingCount = owingRows.length;
	while (render(owedCount, owingCount).length > 4096 && (owedCount > 0 || owingCount > 0)) {
		if (owedCount >= owingCount && owedCount > 0) owedCount--;
		else owingCount--;
	}

	const title = `Nhóm: ${group.name.replace(/\s+/g, ' ').trim().slice(0, 100)}`;
	const color = 0x315e47;
	return {
		embeds: [{ title, color, description: render(owedCount, owingCount) }]
	};
}

/** Returns the payment link for a member's debt book, and whether they currently owe anyone. */
export function memberBalancePaymentLink(
	members: Pick<Member, 'id' | 'name'>[],
	ledger: LedgerEntry[],
	group: Pick<Group, 'id'>,
	memberId: string,
	origin: string
): { url: URL; owes: boolean } {
	const counterpartyIds = new Set(members.map((member) => member.id));
	for (const entry of ledger) {
		if (entry.from === memberId) counterpartyIds.add(entry.to);
		else if (entry.to === memberId) counterpartyIds.add(entry.from);
	}
	counterpartyIds.delete(memberId);
	const creditors: string[] = [];
	for (const id of counterpartyIds) {
		if (pairBalance(ledger, memberId, id) > 0) creditors.push(id);
	}
	const url = new URL('/balances', origin);
	url.searchParams.set('group', group.id);
	return { url, owes: creditors.length > 0 };
}
