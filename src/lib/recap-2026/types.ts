import { z } from 'zod';

const personaSchema = z.object({
	id: z.string(),
	title: z.string(),
	subtitle: z.string(),
	description: z.string(),
	accent: z.string()
});

const daySchema = z.object({
	date: z.string(),
	count: z.number(),
	amount: z.number()
});

export const recapSchema = z.object({
	meta: z.object({
		appName: z.string(),
		groupName: z.string(),
		year: z.number(),
		cutoffDate: z.string(),
		cutoffLabel: z.string(),
		windowStart: z.string(),
		generatedAt: z.string(),
		source: z.string(),
		memberCount: z.number(),
		groupBills: z.number(),
		groupTotal: z.number(),
		activeMonths: z.number(),
		firstActiveMonth: z.object({ month: z.number(), label: z.string() }).nullable(),
		lastActiveMonth: z.object({ month: z.number(), label: z.string() }).nullable()
	}),
	user: z.object({
		id: z.string(),
		name: z.string(),
		initials: z.string(),
		color: z.string(),
		role: z.string()
	}),
	summary: z.object({
		mealsJoined: z.number(),
		mealsRank: z.number(),
		mealsRankTotal: z.number(),
		totalShare: z.number(),
		averagePerMeal: z.number(),
		organizedBills: z.number(),
		organizedTotal: z.number(),
		shareRank: z.number(),
		shareRankTotal: z.number(),
		groupBills: z.number(),
		activeDays: z.number()
	}),
	monthly: z.array(
		z.object({
			month: z.number(),
			label: z.string(),
			share: z.number(),
			meals: z.number(),
			groupTotal: z.number(),
			shareRatio: z.number()
		})
	),
	peakMonth: z.object({
		month: z.number(),
		label: z.string(),
		share: z.number(),
		meals: z.number()
	}),
	topDishes: z.array(
		z.object({
			name: z.string(),
			count: z.number(),
			total: z.number(),
			percent: z.number()
		})
	),
	topPlaces: z.array(
		z.object({
			name: z.string(),
			count: z.number(),
			total: z.number()
		})
	),
	topCompanions: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			initials: z.string(),
			color: z.string(),
			sharedBills: z.number()
		})
	),
	totalCompanions: z.number(),
	calendar: z.object({
		startDate: z.string(),
		cutoffDate: z.string(),
		days: z.array(daySchema),
		activeDays: z.number(),
		longestStreak: z.number(),
		longestStreakRange: z.object({ start: z.string(), end: z.string() }).nullable(),
		favoriteWeekday: z.object({ index: z.number(), label: z.string() }),
		weekdayCounts: z.array(z.number()),
		peakDay: z
			.object({
				date: z.string(),
				label: z.string(),
				amount: z.number(),
				count: z.number()
			})
			.nullable(),
		biggestMeal: z
			.object({
				name: z.string(),
				amount: z.number(),
				date: z.string(),
				dateLabel: z.string()
			})
			.nullable()
	}),
	payments: z.object({
		count: z.number(),
		total: z.number(),
		rank: z.number(),
		rankTotal: z.number(),
		title: z.string(),
		tier: z.string(),
		netBalance: z.number(),
		podium: z.array(
			z.object({
				id: z.string(),
				name: z.string(),
				initials: z.string(),
				color: z.string(),
				rank: z.number(),
				title: z.string(),
				credit: z.number(),
				isUser: z.boolean()
			})
		)
	}),
	persona: personaSchema
});

export type RecapData = z.infer<typeof recapSchema>;
