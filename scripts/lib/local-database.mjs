import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import pg from 'pg';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const LOCAL_DATABASE_CONTAINER = 'split-food-bill-postgres';
export const LOCAL_DATABASE_PORT = 5433;
export const DEFAULT_LOCAL_DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${LOCAL_DATABASE_PORT}/split_food_bill_dev`;

/** @param {string} key */
function devVarsValue(key) {
	const file = resolve(root, '.dev.vars');
	if (!existsSync(file)) return undefined;
	const line = readFileSync(file, 'utf8')
		.split(/\r?\n/)
		.map((entry) => entry.trim())
		.find((entry) => entry.startsWith(`${key}=`));
	if (!line) return undefined;
	return line
		.slice(key.length + 1)
		.trim()
		.replace(/^(['"])(.*)\1$/, '$2');
}

export function resolveLocalDatabaseUrl() {
	return (
		process.env.SUPABASE_DATABASE_URL || devVarsValue('SUPABASE_DATABASE_URL') || DEFAULT_LOCAL_DATABASE_URL
	);
}

/** @param {number} ms */
const delay = (ms) => new Promise((done) => setTimeout(done, ms));

/** @param {string} url */
async function canConnect(url) {
	const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 1500, max: 1 });
	pool.on('error', () => {});
	try {
		await pool.query('select 1');
		return true;
	} catch {
		return false;
	} finally {
		await pool.end().catch(() => {});
	}
}

/** @param {string[]} args */
function docker(args) {
	return spawnSync('docker', args, { encoding: 'utf8', windowsHide: true });
}

function startDockerDatabase() {
	const info = docker(['info']);
	if (info.error || info.status !== 0) return 'Docker is not available.';
	const inspect = docker([
		'inspect',
		'--format',
		'{{index .Config.Labels "split-food-bill.local-db"}}',
		LOCAL_DATABASE_CONTAINER
	]);
	if (inspect.status === 0) {
		if (inspect.stdout.trim() !== '1')
			return `Container ${LOCAL_DATABASE_CONTAINER} is not managed by this project.`;
		const expectedBinding = `127.0.0.1:${LOCAL_DATABASE_PORT}`;
		const port = docker(['port', LOCAL_DATABASE_CONTAINER, '5432/tcp']);
		const bindings = port.stdout
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean);
		if (port.status === 0 && bindings.length === 1 && bindings[0] === expectedBinding) {
			const started = docker(['start', LOCAL_DATABASE_CONTAINER]);
			return started.status === 0 ? '' : started.stderr.trim() || 'Could not start local PostgreSQL container.';
		}
		const removed = docker(['rm', '-f', LOCAL_DATABASE_CONTAINER]);
		if (removed.status !== 0)
			return removed.stderr.trim() || 'Could not remove outdated local PostgreSQL container.';
	}
	const created = docker([
		'run',
		'-d',
		'--name',
		LOCAL_DATABASE_CONTAINER,
		'--label',
		'split-food-bill.local-db=1',
		'-e',
		'POSTGRES_PASSWORD=postgres',
		'-e',
		'POSTGRES_DB=split_food_bill_dev',
		'-p',
		`127.0.0.1:${LOCAL_DATABASE_PORT}:5432`,
		'postgres:17-alpine'
	]);
	return created.status === 0 ? '' : created.stderr.trim() || 'Could not create local PostgreSQL container.';
}

export async function ensureLocalDatabase() {
	const url = resolveLocalDatabaseUrl();
	if (await canConnect(url)) return url;
	if (process.env.SUPABASE_DATABASE_URL || url !== DEFAULT_LOCAL_DATABASE_URL)
		throw new Error(
			`Cannot connect to local PostgreSQL at ${url.replace(/:[^:@/]+@/, ':***@')}. Start it or update SUPABASE_DATABASE_URL.`
		);
	console.log('Starting local PostgreSQL container...');
	const error = startDockerDatabase();
	if (error)
		throw new Error(
			`${error} Start PostgreSQL at ${DEFAULT_LOCAL_DATABASE_URL} or set SUPABASE_DATABASE_URL in .dev.vars.`
		);
	for (let attempt = 0; attempt < 45; attempt++) {
		if (await canConnect(url)) return url;
		await delay(1000);
	}
	throw new Error('Local PostgreSQL did not become ready in time.');
}

/** @param {import('pg').Pool} pool */
export async function applyLocalSchema(pool) {
	const directory = resolve(root, 'supabase/migrations');
	const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();
	for (const file of files) await pool.query(await readFile(resolve(directory, file), 'utf8'));
}
