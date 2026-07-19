import { env } from '$env/dynamic/private';
import type { Collection, IndexDescription } from 'mongodb';
import { getDatabase } from '../client';

type DiscordServiceRequestReceipt = {
  service: string;
  requestId: string;
  createdAt: Date;
  expiresAt: Date;
};

const RECEIPT_TTL_MS = 5 * 60 * 1000;
const collectionName = () =>
  env.MONGODB_DISCORD_SERVICE_REQUESTS_COLLECTION ||
  'discord_service_request_receipts';

let indexesPromise: Promise<void> | null = null;

export async function ensureDiscordServiceRequestIndexes(): Promise<void> {
  if (!indexesPromise) {
    indexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<DiscordServiceRequestReceipt>(collectionName())
          .createIndexes([
            {
              key: { service: 1, requestId: 1 },
              name: 'discord_service_request_id',
              unique: true,
            },
            {
              key: { expiresAt: 1 },
              name: 'discord_service_request_expiry',
              expireAfterSeconds: 0,
            },
          ] satisfies IndexDescription[]),
      )
      .then(() => undefined)
      .catch((error) => {
        indexesPromise = null;
        throw error;
      });
  }
  return indexesPromise;
}

async function receipts(): Promise<Collection<DiscordServiceRequestReceipt>> {
  const db = await getDatabase();
  void ensureDiscordServiceRequestIndexes().catch(() => undefined);
  return db.collection<DiscordServiceRequestReceipt>(collectionName());
}

export async function claimDiscordServiceRequest(
  service: string,
  requestId: string,
): Promise<boolean> {
  const now = new Date();
  try {
    await (
      await receipts()
    ).insertOne({
      service,
      requestId,
      createdAt: now,
      expiresAt: new Date(now.getTime() + RECEIPT_TTL_MS),
    });
    return true;
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: number }).code === 11000
    ) {
      return false;
    }
    throw error;
  }
}
