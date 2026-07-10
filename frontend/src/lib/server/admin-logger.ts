import type { RequestEvent } from '@sveltejs/kit';
import {
  insertAdminLog,
  type AdminAction,
} from './mongo/admin/logs-repository';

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
  const {
    action,
    actorId,
    actorName,
    collectionId,
    resourceType,
    resourceId,
    meta,
  } = params;

  await insertAdminLog({
    action,
    actorId,
    actorName: actorName ?? null,
    collectionId: collectionId ?? null,
    resourceType: resourceType ?? null,
    resourceId: resourceId ?? null,
    meta,
    createdAt: new Date(),
  });
}
