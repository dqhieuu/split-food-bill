import { banks } from './banks';

const paymentMessageLimit = 50;

export const QUICK_PAYMENT_AMOUNTS = [50_000, 100_000, 500_000] as const;

/** True only when the owed balance strictly exceeds the quick-pay button amount. */
export function canUseQuickPaymentAmount(totalOwed: number, amount: number): boolean {
	return (
		Number.isSafeInteger(totalOwed) &&
		Number.isSafeInteger(amount) &&
		amount > 0 &&
		totalOwed > amount
	);
}

/** Returns a human-friendly slider step size based on the total owed VND amount. */
export function paymentSliderStep(total: number): number {
	if (!Number.isSafeInteger(total) || total <= 0) return 1;
	if (total >= 10_000_000) return 100_000;
	if (total >= 2_000_000) return 50_000;
	if (total >= 500_000) return 10_000;
	if (total >= 200_000) return 5_000;
	if (total >= 2_000) return 1_000;
	if (total >= 200) return 100;
	return 1;
}

/** Returns the minimum positive slider value for a debt total. */
export function paymentSliderMin(total: number): number {
	if (!Number.isSafeInteger(total) || total <= 0) return 0;
	return Math.min(total, paymentSliderStep(total));
}

/** Snaps a continuous slider position to clean VND increments while preserving the exact total endpoint. */
export function snapSliderAmount(raw: number, total: number): number {
	if (!Number.isSafeInteger(total) || total <= 0) return 0;
	if (!Number.isFinite(raw) || raw >= total) return total;
	const step = paymentSliderStep(total);
	const min = paymentSliderMin(total);
	if (raw <= min) return min;
	const snapped = Math.round(raw / step) * step;
	if (snapped >= total) return total;
	return Math.max(min, snapped);
}

/** Parses a whole-VND amount string, allowing spaces and `.` thousand separators. */
export function parseVndAmount(raw: string): number | null {
	const cleaned = raw.trim().replace(/[\s.]/g, '');
	if (!/^\d+$/.test(cleaned)) return null;
	const parsed = Number(cleaned);
	return Number.isSafeInteger(parsed) ? parsed : null;
}

export function validatePaymentAmount(
	raw: string,
	totalOwed: number
): { amount: number; remaining: number } | { error: string } {
	const parsed = parseVndAmount(raw);
	if (parsed === null || parsed <= 0) return { error: 'Nhập số tiền lớn hơn 0 ₫.' };
	if (parsed > 1_000_000_000) return { error: 'Số tiền thanh toán tối đa là 1 tỷ đồng.' };
	if (parsed > totalOwed)
		return {
			error: `Số tiền không được vượt quá khoản nợ hiện tại (${new Intl.NumberFormat('vi-VN').format(totalOwed)} ₫).`
		};
	return { amount: parsed, remaining: totalOwed - parsed };
}

/** Keep transfer notes unaccented and preserve the purpose within our message limit. */
export function qrPaymentMessage(payerName: string, options?: { partial?: boolean }): string {
	const name = payerName
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.replace(/đ/g, 'd')
		.replace(/Đ/g, 'D')
		.replace(/[^a-z0-9 ]/gi, '')
		.trim()
		.replace(/\s+/g, ' ');
	const purpose = options?.partial ? ' tra bot no QR' : ' tra tien an QR';
	const budget = paymentMessageLimit - purpose.length;
	const shortName = name.length <= budget ? name : name.split(' ').at(-1)!.slice(0, budget);
	return `${shortName || 'Ban'}${purpose}`;
}

// VietQR EMVCo payload generated locally without sending bank details to a QR service.
function field(id: string, value: string): string {
	return id + new TextEncoder().encode(value).length.toString().padStart(2, '0') + value;
}
export function crc16(value: string) {
	let crc = 0xffff;
	for (const byte of new TextEncoder().encode(value)) {
		crc ^= byte << 8;
		for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
		crc &= 0xffff;
	}
	return crc.toString(16).toUpperCase().padStart(4, '0');
}
export function vietQrPayload(bankCode: string, account: string, amount: number, description: string) {
	const consumer = field('00', bankCode) + field('01', account);
	const merchant = field('00', 'A000000727') + field('01', consumer) + field('02', 'QRIBFTTA');
	const content =
		field('00', '01') +
		field('01', '12') +
		field('38', merchant) +
		field('53', '704') +
		field('54', String(amount)) +
		field('58', 'VN') +
		field('62', field('08', description.slice(0, paymentMessageLimit))) +
		'6304';
	return content + crc16(content);
}
export const bankNames: Record<string, string> = Object.fromEntries(
	banks.filter((bank) => bank.bin).map((bank) => [bank.bin, bank.shortName])
);

export function resolveBank(value: string): { code: string; label: string } {
	const label = value.trim();
	const normalize = (text: string) =>
		text
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '')
			.toLowerCase()
			.replace(/đ/g, 'd')
			.replace(/[^a-z0-9]/g, '');
	if (bankNames[label]) return { code: label, label: bankNames[label] };
	const matches = (name: string) => normalize(name) === normalize(label);
	const match =
		banks.find((bank) => [bank.code, bank.shortName, bank.name].some(matches)) ??
		banks.find((bank) => bank.aliases.some(matches));
	if (match) return { code: match.bin, label: match.shortName };
	return { code: /^\d{6}$/.test(label) ? label : '', label };
}
