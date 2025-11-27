import type { RequestEvent } from '@sveltejs/kit';
import { insertAdminLog, type AdminAction } from './mongo/admin-logs-repository';

type LogParams = {
	action: AdminAction | string;
	actorId: string;
	actorName?: string | null;
	collectionId?: string | null;
	resourceType?: string | null;
	resourceId?: string | null;
	meta?: Record<string, unknown>;
	event?: RequestEvent | null;
};

export async function logAdminAction(params: LogParams): Promise<void> {
	const { action, actorId, actorName, collectionId, resourceType, resourceId, meta, event } =
		params;

	const ip =
		event?.getClientAddress?.() ||
		event?.request.headers.get('x-forwarded-for') ||
		event?.request.headers.get('x-real-ip') ||
		null;

	const userAgent = event?.request.headers.get('user-agent') ?? null;

	await insertAdminLog({
		action,
		actorId,
		actorName: actorName ?? null,
		collectionId: collectionId ?? null,
		resourceType: resourceType ?? null,
		resourceId: resourceId ?? null,
		meta,
		ip,
		userAgent,
		createdAt: new Date()
	});
}
