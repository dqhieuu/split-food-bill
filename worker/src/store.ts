/** Database-neutral writes, applied atomically after the transaction callback finishes. */
export type Write = { path: string; value: object; createOnly?: boolean } | { path: string; delete: true };
export interface DataStore {
	get<T>(path: string, transaction?: string): Promise<T | null>;
	getMany<T>(paths: string[], transaction?: string): Promise<Map<string, T | null>>;
	list<T>(path: string, transaction?: string): Promise<T[]>;
	write(path: string, value: object, createOnly?: boolean): Write;
	delete(path: string): Write;
	commit(writes: Write[], transaction?: string): Promise<void>;
	transaction<T>(operation: (transaction: string, writes: Write[]) => Promise<T>): Promise<T>;
	collectionIds(parent: string, pageToken?: string): Promise<{ items: string[]; nextPageToken?: string }>;
	documentPaths(collection: string, pageToken?: string): Promise<{ items: string[]; nextPageToken?: string }>;
	close?(): Promise<void>;
}
