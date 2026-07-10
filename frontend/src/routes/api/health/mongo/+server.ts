import { json, type RequestHandler } from '@sveltejs/kit';
import { getDatabase, hasMongoConfiguration } from '$lib/server/mongo/client';

function classifyMongoError(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  if (message.includes('authentication') || message.includes('bad auth'))
    return 'auth';
  if (message.includes('timed out') || message.includes('timeout'))
    return 'timeout';
  if (
    message.includes('querysrv') ||
    message.includes('enotfound') ||
    message.includes('econnrefused')
  ) {
    return 'network';
  }
  if (message.includes('ssl') || message.includes('tls')) return 'tls';
  return 'unknown';
}

export const GET: RequestHandler = async () => {
  const configured = hasMongoConfiguration();

  if (!configured) {
    return json({
      ok: false,
      mongo: {
        configured: false,
        connected: false,
        error: 'missing-uri',
      },
    });
  }

  const startedAt = Date.now();
  try {
    const db = await getDatabase();
    await db.command({ ping: 1 });
    return json({
      ok: true,
      mongo: {
        configured: true,
        connected: true,
        latencyMs: Date.now() - startedAt,
      },
    });
  } catch (error) {
    console.warn('[health:mongo] Mongo ping failed', error);
    return json(
      {
        ok: false,
        mongo: {
          configured: true,
          connected: false,
          error: classifyMongoError(error),
          latencyMs: Date.now() - startedAt,
        },
      },
      { status: 503 },
    );
  }
};
