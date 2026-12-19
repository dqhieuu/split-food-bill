import pg from 'pg';
import { applyLocalSchema, resolveLocalDatabaseUrl } from './lib/local-database.mjs';

// Only records explicitly created by this test suite are removed.
export async function cleanupTestData() {
	const pool = new pg.Pool({ connectionString: resolveLocalDatabaseUrl(), max: 1 });
	try {
		await applyLocalSchema(pool);
		const client = await pool.connect();
		try {
			await client.query('begin');
			const groups = await client.query(
				"select path, data from app_data.documents where collection = 'groups'"
			);
			for (const { path, data } of groups.rows) {
				if (!/^E2E test group \d+(?: renamed)?$/.test(data.name ?? '')) continue;
				if (data.discordGuildId)
					await client.query('delete from app_data.documents where path = $1', [
						`discordGuilds/${data.discordGuildId}`
					]);
				await client.query("delete from app_data.documents where path = $1 or starts_with(path, $1 || '/')", [
					path
				]);
			}
			await client.query(
				`update app_data.documents
				 set data = jsonb_set(data, '{lastActiveGroupId}', '"local"')
				 where path = 'users/discord_100000000000000001'`
			);
			/** @param {string} name */
			const collection = async (name) =>
				(await client.query('select path, data from app_data.documents where collection = $1', [name])).rows;
			/** @param {{ path: string }} row */
			const documentId = (row) => row.path.slice(row.path.lastIndexOf('/') + 1);
			const bills = await collection('groups/local/bills');
			const billIds = new Set(
				bills
					.filter(
						(row) =>
							/^Bữa trưa kiểm thử \d+$/.test(row.data.description) ||
							row.data.description === 'Concurrent test' ||
							documentId(row).startsWith('e2e-')
					)
					.map(documentId)
			);
			const references = new Set(billIds);
			const ledger = await collection('groups/local/ledger');
			for (const row of ledger) {
				const entry = row.data;
				const id = documentId(row);
				if (
					billIds.has(entry.reference) ||
					entry.description === 'Hoàn tiền kiểm thử tự động' ||
					entry.from.startsWith('e2e-') ||
					entry.to.startsWith('e2e-') ||
					id.startsWith('e2e-')
				) {
					references.add(entry.reference);
					references.add(id);
					await client.query('delete from app_data.documents where path = $1', [row.path]);
				}
			}
			for (const name of ['bills', 'receipts']) {
				for (const row of await collection(`groups/local/${name}`))
					if (billIds.has(documentId(row)))
						await client.query('delete from app_data.documents where path = $1', [row.path]);
			}
			for (const row of await collection('groups/local/members'))
				if (documentId(row).startsWith('e2e-'))
					await client.query('delete from app_data.documents where path = $1', [row.path]);
			for (const row of await collection('groups/local/audit'))
				if (references.has(row.data.reference) || row.data.reference?.startsWith('e2e-'))
					await client.query('delete from app_data.documents where path = $1', [row.path]);
			await client.query(
				`update app_data.documents
				 set data = jsonb_set(
					data,
					'{version}',
					to_jsonb(coalesce((data->>'version')::int, 0) + 1)
				 )
				 where path = 'groups/local'`
			);
			await client.query('commit');
		} catch (error) {
			await client.query('rollback');
			throw error;
		} finally {
			client.release();
		}
	} finally {
		await pool.end();
	}
}
if (process.argv[1]?.endsWith('cleanup-test-data.mjs')) await cleanupTestData();
