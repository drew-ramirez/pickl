import { env } from '$env/dynamic/private';
import {
  ObjectId,
  type Collection,
  type WithId,
  type Filter,
  type IndexDescription,
} from 'mongodb';
import { getDatabase } from '../client';

export type AdminAction =
  | 'upload_screenshot'
  | 'edit_match'
  | 'create_match'
  | 'open_pickem'
  | 'close_pickem'
  | 'start_bracket'
  | 'swap_seed'
  | 'other';

export interface AdminLogDocument {
  action: AdminAction | string;
  actorId: string;
  actorName?: string | null;
  collectionId?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
  createdAt?: Date;
}

function getCollectionName(): string {
  return env.MONGODB_ADMIN_LOGS_COLLECTION || 'admin_logs';
}

const ADMIN_LOG_INDEXES: IndexDescription[] = [
  { key: { collectionId: 1, _id: -1 }, name: 'admin_logs_collection_id' },
  { key: { action: 1, _id: -1 }, name: 'admin_logs_action_id' },
  { key: { actorId: 1, _id: -1 }, name: 'admin_logs_actor_id' },
  { key: { resourceType: 1, _id: -1 }, name: 'admin_logs_resource_type_id' },
];

let adminLogIndexesPromise: Promise<void> | null = null;

export async function ensureAdminLogIndexes(): Promise<void> {
  if (!adminLogIndexesPromise) {
    adminLogIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<AdminLogDocument>(getCollectionName())
          .createIndexes(ADMIN_LOG_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        adminLogIndexesPromise = null;
        throw error;
      });
  }

  return adminLogIndexesPromise;
}

function scheduleAdminLogIndexes(): void {
  void ensureAdminLogIndexes().catch((error) => {
    console.warn(
      '[admin-logs-repository] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

async function getLogsCollection(): Promise<Collection<AdminLogDocument>> {
  const db = await getDatabase();
  scheduleAdminLogIndexes();
  return db.collection<AdminLogDocument>(getCollectionName());
}

export async function insertAdminLog(entry: AdminLogDocument): Promise<void> {
  const collection = await getLogsCollection();
  const now = new Date();
  await collection.insertOne({
    ...entry,
    createdAt: entry.createdAt ?? now,
  });
}

export interface ListAdminLogsParams {
  limit?: number;
  cursor?: string | null;
  action?: string;
  actorId?: string;
  resourceType?: string;
  collectionId?: string;
}

export async function listAdminLogs(params: ListAdminLogsParams): Promise<{
  logs: WithId<AdminLogDocument>[];
  nextCursor: string | null;
}> {
  const collection = await getLogsCollection();
  const filter: Filter<AdminLogDocument> = {};

  if (params.action) filter.action = params.action;
  if (params.actorId) filter.actorId = params.actorId;
  if (params.resourceType) filter.resourceType = params.resourceType;
  if (params.collectionId) filter.collectionId = params.collectionId;

  if (params.cursor) {
    try {
      filter._id = { $lt: new ObjectId(params.cursor) };
    } catch {
      // ignore invalid cursor
    }
  }

  const limit = Math.min(100, Math.max(1, params.limit ?? 50));
  const logs = await collection
    .find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .toArray();

  const nextCursor = logs.length > limit ? logs[limit]._id.toString() : null;

  return { logs: logs.slice(0, limit), nextCursor };
}

export async function getAdminLogOptions(filter: { collectionId?: string }) {
  const collection = await getLogsCollection();
  const query: Filter<AdminLogDocument> = {};
  if (filter.collectionId) query.collectionId = filter.collectionId;
  const [actions, resourceTypes, actors] = await Promise.all([
    collection.distinct('action', query),
    collection.distinct('resourceType', query),
    collection.distinct('actorId', query),
  ]);
  const defaultActions: AdminAction[] = [
    'upload_screenshot',
    'create_match',
    'edit_match',
    'open_pickem',
    'close_pickem',
    'start_bracket',
    'swap_seed',
    'other',
  ];
  const defaultResourceTypes = ['game', 'pickem', 'bracket', 'seed'];
  return {
    actions: ((actions ?? []).filter(Boolean).map(String) as string[]).length
      ? (actions ?? []).filter(Boolean).map(String)
      : defaultActions,
    resourceTypes: (
      (resourceTypes ?? []).filter(Boolean).map(String) as string[]
    ).length
      ? (resourceTypes ?? []).filter(Boolean).map(String)
      : defaultResourceTypes,
    actors: (actors ?? []).filter(Boolean).map(String),
  };
}
