import { SupabaseStore } from '../worker/src/supabase-store.ts';
import { createDemoState } from '../src/lib/domain/seed.ts';
import { collectionKeys } from '../src/lib/domain/types.ts';
import { applyLocalSchema, ensureLocalDatabase } from './lib/local-database.mjs';

async function main() {
	const url = await ensureLocalDatabase();
	const store = new SupabaseStore({ APP_ENV: 'local', SUPABASE_DATABASE_URL: url });
	try {
		await applyLocalSchema(store.pool);
		const fixture = await store.get('groups/local');
		if (fixture?.localSnapshot === true) {
			console.log('The restored local group is already initialized.');
			return;
		}
		if (fixture?.discordGuildId) {
			console.log('Local demo data is already initialized.');
			return;
		}
		// Discard the previous unpublished demo data; local development only keeps the demo group.
		await store.pool.query('truncate app_data.documents');
		const state = createDemoState();
		const ids = new Map(
			state.members.map((member, index) => [member.id, `discord_${100000000000000001n + BigInt(index)}`])
		);
		const id = (value) => {
			const uid = ids.get(value);
			if (!uid) throw new Error('Unknown fixture identity');
			return uid;
		};
		for (const member of state.members) {
			member.id = id(member.id);
			member.active = member.id === id('an');
			member.role = member.active ? 'admin' : 'member';
		}
		for (const bill of state.bills) {
			bill.organizer = id(bill.organizer);
			bill.lines.forEach((line) => {
				line.memberId = id(line.memberId);
			});
			if (bill.memberNames)
				bill.memberNames = Object.fromEntries(
					Object.entries(bill.memberNames).map(([key, name]) => [id(key), name])
				);
		}
		for (const entry of state.ledger) {
			entry.from = id(entry.from);
			entry.to = id(entry.to);
			entry.creator = id(entry.creator);
		}
		for (const event of state.audit) event.actor = id(event.actor);
		for (const receipt of state.receipts) {
			receipt.recipients = receipt.recipients.map(id);
			receipt.deliveries.forEach((delivery) => {
				delivery.memberId = id(delivery.memberId);
			});
		}
		const now = new Date().toISOString();
		const writes = [];
		for (const member of state.members)
			writes.push(
				store.write(`users/${member.id}`, {
					id: member.id,
					discordId: member.id.slice(8),
					name: member.name,
					username: member.name,
					email: '',
					avatarUrl: '',
					role: member.id === id('an') ? 'admin' : 'member',
					createdAt: now,
					updatedAt: now
				})
			);
		writes.push(
			store.write('groups/local', {
				id: 'local',
				name: 'Hội ăn trưa',
				discordGuildId: '300000000000000001',
				createdBy: id('an'),
				createdAt: now,
				version: state.version
			}),
			store.write('discordGuilds/300000000000000001', {
				guildId: '300000000000000001',
				groupId: 'local'
			})
		);
		for (const key of collectionKeys)
			for (const row of state[key]) writes.push(store.write(`groups/local/${key}/${row.id}`, row));
		await store.commit(writes);
		console.log(
			'Seeded a local group with mock Discord identities; all imported members except its creator are inactive.'
		);
	} finally {
		await store.close();
	}
}

await main();
