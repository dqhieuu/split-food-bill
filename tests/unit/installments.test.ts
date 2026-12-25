import { describe, expect, it } from 'vitest';
import { applyCommand, pairBalance } from '../../src/lib/domain/ledger';
import {
	QUICK_PAYMENT_AMOUNTS,
	canUseQuickPaymentAmount,
	parseVndAmount,
	paymentGuides,
	paymentSliderMin,
	paymentSliderStep,
	qrPaymentMessage,
	quickPaymentLabel,
	sanitizePaymentInput,
	snapSliderAmount,
	validatePaymentAmount
} from '../../src/lib/domain/qr';
import { createDemoState } from '../../src/lib/domain/seed';

const now = '2026-10-28T05:00:00.000Z';

function fixture(amount = 100_000) {
	const state = createDemoState(new Date(now));
	state.ledger = [
		{
			id: 'lunch',
			from: 'linh',
			to: 'an',
			amount,
			type: 'debt',
			date: now,
			description: 'Cơm trưa',
			note: '',
			creator: 'an',
			source: 'bill',
			reference: 'lunch'
		}
	];
	return state;
}

describe('QR payment slider helpers', () => {
	it('picks scaled step sizes and minimum values across VND ranges', () => {
		expect(paymentSliderStep(12_000_000)).toBe(100_000);
		expect(paymentSliderStep(3_000_000)).toBe(50_000);
		expect(paymentSliderStep(750_000)).toBe(10_000);
		expect(paymentSliderStep(250_000)).toBe(5_000);
		expect(paymentSliderStep(100_000)).toBe(1_000);
		expect(paymentSliderStep(20_000)).toBe(1_000);
		expect(paymentSliderStep(1_500)).toBe(100);
		expect(paymentSliderStep(50)).toBe(1);
		expect(paymentSliderStep(2)).toBe(1);
		expect(paymentSliderStep(0)).toBe(1);
		expect(paymentSliderStep(-100)).toBe(1);

		expect(paymentSliderMin(100_000)).toBe(1_000);
		expect(paymentSliderMin(20_000)).toBe(1_000);
		expect(paymentSliderMin(1_500)).toBe(100);
		expect(paymentSliderMin(50)).toBe(1);
		expect(paymentSliderMin(2)).toBe(1);
		expect(paymentSliderMin(0)).toBe(0);
		expect(paymentSliderMin(-1)).toBe(0);
	});

	it('provides 25%, 50%, and 75% payment guides', () => {
		expect(paymentGuides(100_000)).toEqual([
			{ percent: 25, amount: 25_000 },
			{ percent: 50, amount: 50_000 },
			{ percent: 75, amount: 75_000 }
		]);
		expect(paymentGuides(23_500)).toEqual([
			{ percent: 25, amount: 5_875 },
			{ percent: 50, amount: 11_750 },
			{ percent: 75, amount: 17_625 }
		]);
		expect(paymentGuides(0)).toEqual([]);
	});

	it('snaps slider values to guide percentages and clean increments', () => {
		expect(snapSliderAmount(5_900, 23_500)).toBe(5_875);
		expect(snapSliderAmount(11_800, 23_500)).toBe(11_750);
		expect(snapSliderAmount(11_900, 23_500)).toBe(12_000);
		expect(snapSliderAmount(17_500, 23_500)).toBe(17_625);
		expect(snapSliderAmount(10_400, 20_000)).toBe(10_000);
		expect(snapSliderAmount(10_600, 20_000)).toBe(11_000);
		expect(snapSliderAmount(11_800, 47_000)).toBe(11_750);
		expect(snapSliderAmount(13_000, 47_000)).toBe(13_000);
		expect(snapSliderAmount(23_600, 47_000)).toBe(23_500);
		expect(snapSliderAmount(200, 20_000)).toBe(1_000);
		expect(snapSliderAmount(15_100, 23_500)).toBe(15_000);
		expect(snapSliderAmount(15_600, 23_500)).toBe(16_000);
		expect(snapSliderAmount(23_200, 23_500)).toBe(23_000);
		expect(snapSliderAmount(23_500, 23_500)).toBe(23_500);
		expect(snapSliderAmount(999_999, 23_500)).toBe(23_500);
		expect(snapSliderAmount(Number.NaN, 23_500)).toBe(23_500);
		expect(snapSliderAmount(123_000, 250_000)).toBe(125_000);
		expect(snapSliderAmount(746_000, 750_000)).toBe(750_000);
		expect(snapSliderAmount(1_120_000, 3_000_000)).toBe(1_100_000);
		expect(snapSliderAmount(1_420_000, 3_000_000)).toBe(1_400_000);
		expect(snapSliderAmount(5_460_000, 12_000_000)).toBe(5_500_000);
		expect(snapSliderAmount(1, 2)).toBe(1);
		expect(snapSliderAmount(2, 2)).toBe(2);
		expect(snapSliderAmount(500, 0)).toBe(0);
	});

	it('enables quick payment buttons only when the owed debt is strictly greater', () => {
		expect(QUICK_PAYMENT_AMOUNTS).toEqual([500_000, 1_000_000, 2_000_000]);
		expect(QUICK_PAYMENT_AMOUNTS.map(quickPaymentLabel)).toEqual(['500k', '1tr', '2tr']);
		expect(canUseQuickPaymentAmount(500_000, 500_000)).toBe(false);
		expect(canUseQuickPaymentAmount(500_001, 500_000)).toBe(true);
		expect(canUseQuickPaymentAmount(1_000_000, 1_000_000)).toBe(false);
		expect(canUseQuickPaymentAmount(1_000_001, 1_000_000)).toBe(true);
		expect(canUseQuickPaymentAmount(2_000_000, 2_000_000)).toBe(false);
		expect(canUseQuickPaymentAmount(2_000_001, 2_000_000)).toBe(true);
		expect(canUseQuickPaymentAmount(100_000, 500_000)).toBe(false);
		expect(canUseQuickPaymentAmount(0, 500_000)).toBe(false);
		expect(canUseQuickPaymentAmount(1_000_000, 0)).toBe(false);
		expect(canUseQuickPaymentAmount(1_000_000, -50_000)).toBe(false);
	});

	it('parses formatted VND amounts and rejects non-digit inputs', () => {
		expect(parseVndAmount('50000')).toBe(50_000);
		expect(parseVndAmount('50.000')).toBe(50_000);
		expect(parseVndAmount('50 000')).toBe(50_000);
		expect(parseVndAmount(' 1.250.000 ')).toBe(1_250_000);
		expect(parseVndAmount('0')).toBe(0);
		expect(parseVndAmount('')).toBeNull();
		expect(parseVndAmount('-5000')).toBeNull();
		expect(parseVndAmount('50,5')).toBeNull();
		expect(parseVndAmount('abc')).toBeNull();
	});

	it('keeps only digits in the custom payment field', () => {
		expect(sanitizePaymentInput('50000')).toBe('50000');
		expect(sanitizePaymentInput('50.000')).toBe('50000');
		expect(sanitizePaymentInput('12abc3')).toBe('123');
		expect(sanitizePaymentInput('-5,000 ₫')).toBe('5000');
		expect(sanitizePaymentInput('abc')).toBe('');
	});

	it('caps custom payment amounts at the max payment instead of failing', () => {
		expect(validatePaymentAmount('40.000', 100_000)).toEqual({ amount: 40_000, remaining: 60_000 });
		expect(validatePaymentAmount('100000', 100_000)).toEqual({ amount: 100_000, remaining: 0 });
		expect(validatePaymentAmount('0', 100_000)).toHaveProperty('error');
		expect(validatePaymentAmount('-1000', 100_000)).toHaveProperty('error');
		expect(validatePaymentAmount('abc', 100_000)).toHaveProperty('error');
		expect(validatePaymentAmount('100001', 100_000)).toEqual({ amount: 100_000, remaining: 0 });
		expect(validatePaymentAmount('1000000001', 2_000_000_000)).toEqual({
			amount: 1_000_000_000,
			remaining: 1_000_000_000
		});
		expect(validatePaymentAmount('9'.repeat(400), 2_000_000_000)).toEqual({
			amount: 1_000_000_000,
			remaining: 1_000_000_000
		});
	});

	it('formats default and partial transfer notes within 50 characters', () => {
		expect(qrPaymentMessage('Minh An')).toBe('Minh An tra tien an QR');
		expect(qrPaymentMessage('Minh An', { partial: false })).toBe('Minh An tra tien an QR');
		expect(qrPaymentMessage('Minh An', { partial: true })).toBe('Minh An tra mot phan tien an QR');
		expect(qrPaymentMessage('Nguyễn Đặng Hoàng Minh', { partial: true })).toBe(
			'Nguyen Dang Hoang Minh tra mot phan tien an QR'
		);
		expect(qrPaymentMessage('', { partial: true })).toBe('Ban tra mot phan tien an QR');
		const longNote = qrPaymentMessage(
			'Nguyễn Trần Hoàng Phúc Bảo Long Khang Thịnh Vượng An Khang',
			{ partial: true }
		);
		expect(longNote.length).toBeLessThanOrEqual(50);
		expect(longNote.endsWith(' tra mot phan tien an QR')).toBe(true);
	});
});

describe('confirmQrPayment with partial debt payments', () => {
	it('records partial self payments and allows paying debt down to zero across multiple steps', () => {
		const state = fixture(100_000);
		applyCommand(
			state,
			'linh',
			'confirmQrPayment',
			{
				id: 'part-1',
				to: 'an',
				amount: 40_000,
				installment: true
			},
			now
		);
		expect(pairBalance(state.ledger, 'linh', 'an')).toBe(60_000);
		expect(state.ledger.at(-1)).toMatchObject({
			from: 'linh',
			to: 'an',
			amount: 40_000,
			type: 'payment',
			creator: 'linh',
			source: 'qr',
			description: 'Trả một phần nợ bằng QR'
		});
		applyCommand(
			state,
			'linh',
			'confirmQrPayment',
			{
				id: 'part-2',
				to: 'an',
				amount: 60_000,
				installment: true
			},
			now
		);
		expect(pairBalance(state.ledger, 'linh', 'an')).toBe(0);
	});

	it('records admin-confirmed partial payments with the admin as creator', () => {
		const state = fixture(100_000);
		applyCommand(
			state,
			'an',
			'confirmQrPayment',
			{ id: 'admin-part', from: 'linh', to: 'an', amount: 30_000, installment: true },
			now
		);
		expect(pairBalance(state.ledger, 'linh', 'an')).toBe(70_000);
		expect(state.ledger.at(-1)).toMatchObject({
			from: 'linh',
			to: 'an',
			amount: 30_000,
			creator: 'an',
			source: 'qr',
			description: 'Quản trị viên xác nhận trả một phần nợ bằng QR'
		});
	});

	it('rejects a forged payer from a regular member on partial payments', () => {
		const state = fixture(100_000);
		const before = structuredClone(state);
		expect(() =>
			applyCommand(
				state,
				'huy',
				'confirmQrPayment',
				{ id: 'forged-part', from: 'linh', to: 'an', amount: 20_000, installment: true },
				now
			)
		).toThrow(expect.objectContaining({ status: 403 }));
		expect(state).toEqual(before);
	});

	it('treats matching partial payment retries as idempotent and rejects changing the installment flag', () => {
		const state = fixture(100_000);
		const input = { id: 'retry-part', to: 'an', amount: 50_000, installment: true };
		applyCommand(state, 'linh', 'confirmQrPayment', input, now);
		const after = structuredClone(state);
		applyCommand(state, 'linh', 'confirmQrPayment', input, now);
		expect(state).toEqual(after);
		expect(() =>
			applyCommand(state, 'linh', 'confirmQrPayment', { ...input, installment: false }, now)
		).toThrow(expect.objectContaining({ status: 409 }));
		expect(state).toEqual(after);
	});
});
