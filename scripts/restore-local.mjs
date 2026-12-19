import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { SupabaseStore } from '../worker/src/supabase-store.ts';
import { collectionKeys } from '../src/lib/domain/types.ts';
import { applyLocalSchema, ensureLocalDatabase } from './lib/local-database.mjs';

const [path, ...extra] = process.argv.slice(2);
if (!path || extra.length) throw new Error('Usage: pnpm restore:local <group-backup.json>');

const documentId = z.string().regex(/^(?!\.{1,2}$|__.*__$)[\w.-]{1,1500}$/);
const record = z.looseObject({ id: documentId });
const member = record.extend({
	id: z.string().regex(/^discord_\d{17,20}$/),
	name: z.string(),
	active: z.boolean(),
	role: z.enum(['admin', 'member']),
	bankCode: z.string(),
	bankAccount: z.string(),
	color: z.string()
});
const schema = z.object({
	version: z.number().int().nonnegative(),
	...Object.fromEntries(collectionKeys.map((key) => [key, z.array(record)])),
	members: z.array(member)
});
const snapshot = schema.parse(JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, '')));
if (!snapshot.members.some((entry) => entry.active && entry.role === 'admin'))
	throw new Error('The backup must contain an active group administrator.');

const collections = new Map();
for (const key of collectionKeys) {
	const rows = snapshot[key];
	const byId = new Map(rows.map((entry) => [entry.id, entry]));
	if (byId.size !== rows.length) throw new Error(`Duplicate document IDs in ${key}.`);
	collections.set(key, byId);
}

const url = await ensureLocalDatabase();
const store = new SupabaseStore({ APP_ENV: 'local', SUPABASE_DATABASE_URL: url });
try {
	await applyLocalSchema(store.pool);
	const groupPath = 'groups/local';
	const metadata = await store.get(groupPath);
	if (!metadata)
		throw new Error('Start pnpm dev or run pnpm seed:local to initialize the local group first.');
	await store.transaction(async (tx, writes) => {
		const current = (await store.get(groupPath, tx)) ?? metadata;
		for (const key of collectionKeys) {
			const rows = collections.get(key);
			const existing = await store.list(`groups/local/${key}`, tx);
			for (const entry of existing)
				if (!rows.has(entry.id)) writes.push(store.delete(`groups/local/${key}/${entry.id}`));
			for (const [id, entry] of rows) writes.push(store.write(`groups/local/${key}/${id}`, entry));
		}
		// Bump the polling version so connected clients cannot keep a cached copy of the old group.
		writes.push(
			store.write(groupPath, {
				...current,
				version: Math.max(snapshot.version, Number(current.version) + 1),
				localSnapshot: true
			})
		);
	});
	console.log(`Restored groups/local from backup version ${snapshot.version}:`);
	for (const [key, rows] of collections) console.log(`  ${key}: ${rows.size}`);
} finally {
	await store.close();
}
