import type { Env } from './env';
import type { DataStore } from './store';
import { SupabaseStore } from './supabase-store';

export function createStore(env: Env): DataStore {
	return new SupabaseStore(env);
}
