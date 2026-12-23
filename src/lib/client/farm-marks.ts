import type { Marks } from '$lib/domain/farm/marks';
import { requestJson } from './api';

/** Only decoration for the profile, so a server without a farm or a lost connection simply gives no marks. */
export async function loadMarks(groupId: string): Promise<Marks> {
	try {
		return ((await requestJson(`/api/groups/${groupId}/farm/marks`)) as { marks?: Marks }).marks ?? {};
	} catch {
		return {};
	}
}
