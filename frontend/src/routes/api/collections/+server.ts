import { env } from '$env/dynamic/private';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  getCollectionById,
  listCollections,
  upsertCollection,
  type UpsertCollectionPayload,
} from '$lib/server/mongo/collections/repository';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { requireAdmin } from '$lib/server/api/admin-auth';

const cacheHeaders = {
  'cache-control': 'public, s-maxage=300, stale-while-revalidate=86400',
};

const ensureMongo = () => {
  if (!hasMongoConfiguration()) {
    throw json({ error: 'MongoDB is not configured.' }, { status: 503 });
  }
};

const sanitizePayload = (input: unknown): UpsertCollectionPayload | null => {
  if (!input || typeof input !== 'object') return null;
  const candidate = input as Record<string, unknown>;

  const name =
    typeof candidate.name === 'string' && candidate.name.trim().length
      ? candidate.name.trim()
      : null;
  if (!name) return null;

  const collectionId =
    typeof candidate.collectionId === 'string' &&
    candidate.collectionId.trim().length
      ? candidate.collectionId.trim()
      : undefined;
  const description =
    typeof candidate.description === 'string' &&
    candidate.description.trim().length
      ? candidate.description.trim()
      : undefined;
  const slug =
    typeof candidate.slug === 'string' && candidate.slug.trim().length
      ? candidate.slug.trim()
      : undefined;

  return {
    name,
    collectionId,
    description,
    slug,
  };
};

export const GET: RequestHandler = async ({ url }) => {
  ensureMongo();

  const id = url.searchParams.get('id');
  if (id) {
    const collection = await getCollectionById(id);
    return json({ data: collection }, { headers: cacheHeaders });
  }

  const collections = await listCollections();
  return json({ data: collections }, { headers: cacheHeaders });
};

export const POST: RequestHandler = async (event) => {
  ensureMongo();
  if (env.ADMIN_API_TOKEN) {
    requireAdmin(event);
  }

  let body: unknown;
  try {
    body = await event.request.json();
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const payload = sanitizePayload(body);
  if (!payload) {
    return json(
      { error: 'Invalid payload. Expecting at least { name }.' },
      { status: 400 },
    );
  }

  const result = await upsertCollection(payload);
  return json({ data: result }, { status: 201 });
};
