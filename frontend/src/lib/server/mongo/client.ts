import { env } from '$env/dynamic/private';
import { MongoClient, ServerApiVersion } from 'mongodb';

const CLIENT_PROMISE_KEY = Symbol.for('tiewhytcs.mongo.clientPromise');

type GlobalWithMongo = typeof globalThis & {
  [CLIENT_PROMISE_KEY]?: Promise<MongoClient>;
};

const globalMongo = globalThis as GlobalWithMongo;

function getUri(): string {
  const uri = env.MONGODB_URI?.trim();

  if (!uri) {
    throw new Error(
      '[mongo] Missing MONGODB_URI. Set it in your .env file to enable MongoDB-backed stats.',
    );
  }

  return uri;
}

function getDbName(): string {
  return env.MONGODB_DB_NAME || 'pickl';
}

function getTimeoutMs(name: string, fallback: number): number {
  const value = Number(env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function hasMongoConfiguration(): boolean {
  if (env.DISABLE_MONGODB === '1') return false;
  return Boolean(env.MONGODB_URI?.trim());
}

export async function getMongoClient(): Promise<MongoClient> {
  if (!globalMongo[CLIENT_PROMISE_KEY]) {
    const client = new MongoClient(getUri(), {
      serverSelectionTimeoutMS: getTimeoutMs(
        'MONGODB_SERVER_SELECTION_TIMEOUT_MS',
        12_000,
      ),
      connectTimeoutMS: getTimeoutMs('MONGODB_CONNECT_TIMEOUT_MS', 12_000),
      socketTimeoutMS: getTimeoutMs('MONGODB_SOCKET_TIMEOUT_MS', 20_000),
      serverApi: {
        version: ServerApiVersion.v1,
        strict: false,
        deprecationErrors: true,
      },
    });

    globalMongo[CLIENT_PROMISE_KEY] = client
      .connect()
      .then(async (connected) => {
        await connected.db('admin').command({ ping: 1 });
        return connected;
      })
      .catch((error) => {
        globalMongo[CLIENT_PROMISE_KEY] = undefined;
        throw error;
      });
  }

  return globalMongo[CLIENT_PROMISE_KEY]!;
}

export async function getDatabase() {
  const client = await getMongoClient();
  return client.db(getDbName());
}
