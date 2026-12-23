import { DomainError } from '../ledger';
import { parseKey } from './cards';
import { DAY_MS, FINISH_FACTOR, HOUR_MS, RANK_INCOME, SELL_DAYS, plusBonus } from './config';
import { factorAt, storageHours, walletCap } from './levels';
import type { BoneSink, BoneSource, CardKey, FarmState, Time } from './types';

/** Whole bones a day; 0 for food and for cards this build does not know. */
export function dogIncome(f: Pick<FarmState, 'plus' | 'level'>, key: CardKey): number {
	const printing = parseKey(key);
	if (printing?.card.kind !== 'dog') return 0;
	const base = RANK_INCOME[printing.card.rank] * FINISH_FACTOR[printing.finish];
	return Math.round(base * (1 + plusBonus(f.plus[key] ?? 0)) * factorAt(f.level));
}

const teamIncome = (f: FarmState) => f.dogs.reduce((sum, key) => sum + dogIncome(f, key), 0);
const boostAt = (f: FarmState, at: Time) =>
	f.buffs.reduce(
		(best, { kind, value, until }) => (kind === 'income' && until > at ? Math.max(best, value) : best),
		0
	);

/** Whole bones a day at one moment, with the strongest boost only. */
export const farmRate = (f: FarmState, at: Time): number => Math.round(teamIncome(f) * (1 + boostAt(f, at)));

/**
 * Adds up the work since the last settling, splitting where a boost or the clock ends. Call it before anything that
 * changes the team, the level, a boost or the clock. Time without a dog out does not fill the storage.
 */
export function settle(f: FarmState, now: Time): FarmState {
	if (now <= f.settledAt) return f;
	const team = teamIncome(f);
	let { work, filled, settledAt: at } = f;
	const ends = [...f.buffs.filter(({ kind }) => kind === 'income').map(({ until }) => until), f.clockUntil]
		.filter((end) => end > at && end < now)
		.sort((a, b) => a - b);
	if (team) {
		for (const end of [...ends, now]) {
			const room = storageHours(f.level, f.clockUntil > at) * HOUR_MS - filled;
			const time = Math.max(0, Math.min(end - at, room));
			work += Math.round(team * (1 + boostAt(f, at))) * time;
			filled += time;
			at = end;
		}
	}
	return { ...f, work, filled, settledAt: now, buffs: f.buffs.filter(({ until }) => until > now) };
}

/** Bones waiting to be collected. */
export const ready = (f: FarmState, now: Time): number => Math.floor(settle(f, now).work / DAY_MS);

/** `lost` is what did not fit in the wallet. */
export function collect(f: FarmState, now: Time): { farm: FarmState; bones: number; lost: number } {
	const settled = settle(f, now);
	const amount = Math.floor(settled.work / DAY_MS);
	const { farm, got } = earn({ ...settled, work: settled.work % DAY_MS, filled: 0 }, 'farm', amount);
	return { farm, bones: got, lost: amount - got };
}

const checkAmount = (amount: number) => {
	if (!Number.isSafeInteger(amount) || amount < 0) throw new DomainError('Số xương không hợp lệ.');
};
const add = <K extends string>(record: Partial<Record<K, number>>, id: K, amount: number) =>
	amount ? { ...record, [id]: (record[id] ?? 0) + amount } : record;

/** What does not fit in the wallet is written down as made and burnt, so the ledger still adds up. */
export function earn(f: FarmState, source: BoneSource, amount: number): { farm: FarmState; got: number } {
	checkAmount(amount);
	const got = Math.min(amount, Math.max(0, walletCap(f) - f.bones));
	return {
		got,
		farm: {
			...f,
			bones: f.bones + got,
			made: add(f.made, source, amount),
			burnt: add(f.burnt, 'overflow', amount - got)
		}
	};
}

export function spend(f: FarmState, sink: BoneSink, amount: number): FarmState {
	checkAmount(amount);
	if (amount > f.bones) throw new DomainError('Không đủ xương.', 409);
	return { ...f, bones: f.bones - amount, burnt: add(f.burnt, sink, amount) };
}

/** What one spare copy sells for, dogs and food alike. The plus level does not count. */
export function sellPrice(f: Pick<FarmState, 'level'>, key: CardKey): number {
	const printing = parseKey(key);
	if (!printing) return 0;
	const { card, finish } = printing;
	return Math.round(
		RANK_INCOME[card.rank] * FINISH_FACTOR[finish] * SELL_DAYS[card.rank] * factorAt(f.level)
	);
}
export const basePrice = (key: CardKey): number => sellPrice({ level: 1 }, key);
