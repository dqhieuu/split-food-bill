import {
	addDependencies,
	create,
	divideDependencies,
	evaluateDependencies,
	isBigNumber,
	multiplyDependencies,
	subtractDependencies,
	unaryMinusDependencies,
	unaryPlusDependencies
} from 'mathjs';

const math = create(
	{
		evaluateDependencies,
		addDependencies,
		subtractDependencies,
		multiplyDependencies,
		divideDependencies,
		unaryMinusDependencies,
		unaryPlusDependencies
	},
	{ number: 'BigNumber', precision: 20 }
);

export const moneyExpressionChars = /^[0-9.,+\-*/()%×÷\s]*$/;
const formulaOperators = /[+\-*/()%×÷]/;

export function hasMoneyFormula(text: string): boolean {
	return formulaOperators.test(text);
}

/** Evaluates a basic arithmetic money expression (supporting `,` decimals and `%`), or `null` if blank/invalid. */
export function parseMoneyExpression(text: string): number | null {
	if (!moneyExpressionChars.test(text)) return null;
	const normalized = text.replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').trim();
	if (!normalized) return null;
	try {
		const result = math.evaluate(normalized);
		if (!isBigNumber(result)) return null;
		const value = Number(result.toSignificantDigits(12).toString());
		return Number.isFinite(value) ? value : null;
	} catch {
		return null;
	}
}
