import type { AppState, Group } from '$lib/domain/types';

export type CachedGroupState = {
	group: Group;
	state: AppState;
	actor: string;
};

export type GroupStateCache = {
	read: (actor: string, groupId: string) => Promise<CachedGroupState | null>;
	write: (value: CachedGroupState) => Promise<void>;
	remove: (actor: string, groupId: string) => Promise<void>;
};

type CacheRecord = CachedGroupState & {
	key: string;
	groupId: string;
	cachedAt: number;
};

const DB_NAME = 'split-food-bill-cache';
const DB_VERSION = 1;
const STORE_NAME = 'groupStates';

let openPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDb(): Promise<IDBDatabase | null> {
	if (typeof indexedDB === 'undefined') return Promise.resolve(null);
	if (openPromise) return openPromise;
	openPromise = new Promise<IDBDatabase | null>((resolve) => {
		try {
			const request = indexedDB.open(DB_NAME, DB_VERSION);
			request.onupgradeneeded = () => {
				const db = request.result;
				if (!db.objectStoreNames.contains(STORE_NAME)) {
					db.createObjectStore(STORE_NAME, { keyPath: 'key' });
				}
			};
			request.onsuccess = () => {
				const db = request.result;
				db.onclose = () => {
					openPromise = null;
				};
				db.onversionchange = () => {
					db.close();
					openPromise = null;
				};
				resolve(db);
			};
			request.onerror = () => {
				openPromise = null;
				resolve(null);
			};
			request.onblocked = () => resolve(null);
		} catch {
			openPromise = null;
			resolve(null);
		}
	});
	return openPromise;
}

const cacheKey = (scope: string, actor: string, groupId: string) => `${scope}:${actor}:${groupId}`;

function isValidRecord(record: unknown, actor: string, groupId: string): record is CacheRecord {
	if (!record || typeof record !== 'object') return false;
	const candidate = record as Partial<CacheRecord>;
	return (
		candidate.actor === actor &&
		candidate.groupId === groupId &&
		typeof candidate.group?.id === 'string' &&
		candidate.group.id === groupId &&
		typeof candidate.state?.version === 'number' &&
		Array.isArray(candidate.state?.members) &&
		Array.isArray(candidate.state?.bills) &&
		Array.isArray(candidate.state?.ledger)
	);
}

export function createIndexedDbGroupCache(scope: string): GroupStateCache {
	return {
		async read(actor, groupId) {
			const db = await openCacheDb();
			if (!db) return null;
			return new Promise((resolve) => {
				try {
					const tx = db.transaction(STORE_NAME, 'readonly');
					const req = tx.objectStore(STORE_NAME).get(cacheKey(scope, actor, groupId));
					req.onsuccess = () => {
						const result = req.result;
						resolve(
							isValidRecord(result, actor, groupId)
								? { group: result.group, state: result.state, actor: result.actor }
								: null
						);
					};
					req.onerror = () => resolve(null);
				} catch {
					resolve(null);
				}
			});
		},
		async write(value) {
			const db = await openCacheDb();
			if (!db) return;
			await new Promise<void>((resolve) => {
				try {
					const tx = db.transaction(STORE_NAME, 'readwrite');
					const record: CacheRecord = {
						key: cacheKey(scope, value.actor, value.group.id),
						groupId: value.group.id,
						actor: value.actor,
						group: value.group,
						state: value.state,
						cachedAt: Date.now()
					};
					tx.objectStore(STORE_NAME).put(record);
					tx.oncomplete = () => resolve();
					tx.onerror = () => resolve();
					tx.onabort = () => resolve();
				} catch {
					resolve();
				}
			});
		},
		async remove(actor, groupId) {
			const db = await openCacheDb();
			if (!db) return;
			await new Promise<void>((resolve) => {
				try {
					const tx = db.transaction(STORE_NAME, 'readwrite');
					tx.objectStore(STORE_NAME).delete(cacheKey(scope, actor, groupId));
					tx.oncomplete = () => resolve();
					tx.onerror = () => resolve();
					tx.onabort = () => resolve();
				} catch {
					resolve();
				}
			});
		}
	};
}
