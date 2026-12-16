import { describe, expect, it } from 'vitest';
import {
	hasMoneyFormula,
	moneyExpressionChars,
	parseMoneyExpression
} from '../../src/lib/client/money-expression';

describe('money expression parsing', () => {
	it('parses plain numbers, zero, and Vietnamese comma decimals', () => {
		expect(parseMoneyExpression('0')).toBe(0);
		expect(parseMoneyExpression('45')).toBe(45);
		expect(parseMoneyExpression('12.5')).toBe(12.5);
		expect(parseMoneyExpression('12,5')).toBe(12.5);
		expect(parseMoneyExpression('  80.001  ')).toBe(80.001);
	});

	it('evaluates arithmetic formulas, parentheses, Unicode operators, and percentages accurately', () => {
		expect(parseMoneyExpression('20+30')).toBe(50);
		expect(parseMoneyExpression('(45 + 15) / 2')).toBe(30);
		expect(parseMoneyExpression('12,1 + 12,2')).toBe(24.3);
		expect(parseMoneyExpression('3 × 15 ÷ 2')).toBe(22.5);
		expect(parseMoneyExpression('100 + 10%')).toBe(110);
		expect(parseMoneyExpression('100 - 20%')).toBe(80);
		expect(parseMoneyExpression('(10/3) * 3')).toBe(10);
		expect(parseMoneyExpression('50 - 50')).toBe(0);
		expect(parseMoneyExpression('10 - 25')).toBe(-15);
	});

	it('returns null for blank, incomplete, non-finite, or disallowed expressions', () => {
		for (const input of ['', '   ', '.', ',', '20+', '(10+20', '1/0', '0/0', '1e5', 'alert(1)', '1;2']) {
			expect(parseMoneyExpression(input)).toBeNull();
		}
		expect(moneyExpressionChars.test('20 + 30 * (2 - 1) / 5%')).toBe(true);
		expect(moneyExpressionChars.test('12.5e2')).toBe(false);
		expect(hasMoneyFormula('12.5')).toBe(false);
		expect(hasMoneyFormula('20+30')).toBe(true);
	});
});
