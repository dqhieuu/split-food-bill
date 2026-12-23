import { describe, expect, it } from 'vitest';
import { applyCommand, pairBalance } from '../../src/lib/domain/ledger';
import {
	INSTALLMENT_PRESETS,
	installmentShare,
	parseVndAmount,
	qrPaymentMessage,
	validateInstallmentAmount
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

describe('QR installment helpers', () => {
	it('computes rounded preset installment shares for typical balances', () => {
		expect(INSTALLMENT_PRESETS).toEqual([2, 3, 4, 6]);
		expect(installmentShare(100_000, 2)).toBe(50_000);
		expect(installmentShare(100_000, 3)).toBe(34_000);
		expect(installmentShare(100_000, 4)).toBe(25_000);
		expect(installmentShare(100_000, 6)).toBe(17_000);
		expect(installmentShare(20_000, 2)).toBe(10_000);
		expect(installmentShare(20_000, 3)).toBe(7_000);
	});

	it('falls back cleanly for small or invalid totals and part counts', () => {
		expect(installmentShare(3_000, 2)).toBe(1_500);
		expect(installmentShare(2_000, 2)).toBe(1_000);
		expect(installmentShare(1_000, 3)).toBe(334);
		expect(installmentShare(2, 2)).toBe(1);
		expect(installmentShare(2, 3)).toBe(1);
		expect(installmentShare(1, 2)).toBe(1);
		expect(installmentShare(0, 2)).toBe(0);
		expect(installmentShare(-1, 2)).toBe(0);
		expect(installmentShare(10_000, 1)).toBe(10_000);
		expect(installmentShare(10_000, 0)).toBe(10_000);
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

	it('validates custom installment amounts against the owed balance', () => {
		expect(validateInstallmentAmount('40.000', 100_000)).toEqual({ amount: 40_000, remaining: 60_000 });
		expect(validateInstallmentAmount('100000', 100_000)).toEqual({ amount: 100_000, remaining: 0 });
		expect(validateInstallmentAmount('0', 100_000)).toHaveProperty('error');
		expect(validateInstallmentAmount('-1000', 100_000)).toHaveProperty('error');
		expect(validateInstallmentAmount('abc', 100_000)).toHaveProperty('error');
		expect(validateInstallmentAmount('100001', 100_000)).toEqual({
			error: 'Số tiền không được vượt quá khoản nợ hiện tại (100.000 ₫).'
		});
		expect(validateInstallmentAmount('1000000001', 2_000_000_000)).toEqual({
			error: 'Số tiền thanh toán tối đa là 1 tỷ đồng.'
		});
	});

	it('formats default and installment transfer notes within 50 characters', () => {
		expect(qrPaymentMessage('Minh An')).toBe('Minh An tra tien an QR');
		expect(qrPaymentMessage('Minh An', { installment: false })).toBe('Minh An tra tien an QR');
		expect(qrPaymentMessage('Minh An', { installment: true })).toBe('Minh An tra gop QR');
		expect(qrPaymentMessage('Nguyễn Đặng Hoàng Minh', { installment: true })).toBe(
			'Nguyen Dang Hoang Minh tra gop QR'
		);
		expect(qrPaymentMessage('', { installment: true })).toBe('Ban tra gop QR');
		const longNote = qrPaymentMessage(
			'Nguyễn Trần Hoàng Phúc Bảo Long Khang Thịnh Vượng An Khang',
			{ installment: true }
		);
		expect(longNote.length).toBeLessThanOrEqual(50);
		expect(longNote.endsWith(' tra gop QR')).toBe(true);
	});
});

describe('confirmQrPayment with installments', () => {
	it('records self installment payments and allows paying debt down to zero across multiple steps', () => {
		const state = fixture(100_000);
		applyCommand(state, 'linh', 'confirmQrPayment', {
			id: 'inst-1',
			to: 'an',
			amount: 40_000,
			installment: true
		}, now);
		expect(pairBalance(state.ledger, 'linh', 'an')).toBe(60_000);
		expect(state.ledger.at(-1)).toMatchObject({
			from: 'linh',
			to: 'an',
			amount: 40_000,
			type: 'payment',
			creator: 'linh',
			source: 'qr',
			description: 'Trả góp bằng QR'
		});
		applyCommand(state, 'linh', 'confirmQrPayment', {
			id: 'inst-2',
			to: 'an',
			amount: 60_000,
			installment: true
		}, now);
		expect(pairBalance(state.ledger, 'linh', 'an')).toBe(0);
	});

	it('records admin-confirmed installment payments with the admin as creator', () => {
		const state = fixture(100_000);
		applyCommand(
			state,
			'an',
			'confirmQrPayment',
			{ id: 'admin-inst', from: 'linh', to: 'an', amount: 30_000, installment: true },
			now
		);
		expect(pairBalance(state.ledger, 'linh', 'an')).toBe(70_000);
		expect(state.ledger.at(-1)).toMatchObject({
			from: 'linh',
			to: 'an',
			amount: 30_000,
			creator: 'an',
			source: 'qr',
			description: 'Quản trị viên xác nhận trả góp bằng QR'
		});
	});

	it('rejects a forged payer from a regular member on installment payments', () => {
		const state = fixture(100_000);
		const before = structuredClone(state);
		expect(() =>
			applyCommand(
				state,
				'huy',
				'confirmQrPayment',
				{ id: 'forged-inst', from: 'linh', to: 'an', amount: 20_000, installment: true },
				now
			)
		).toThrow(expect.objectContaining({ status: 403 }));
		expect(state).toEqual(before);
	});

	it('treats matching installment retries as idempotent and rejects changing the installment flag', () => {
		const state = fixture(100_000);
		const input = { id: 'retry-inst', to: 'an', amount: 50_000, installment: true };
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
