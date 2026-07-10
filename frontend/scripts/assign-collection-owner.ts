import 'dotenv/config';
import { MongoClient, ServerApiVersion } from 'mongodb';

const {
  MONGODB_URI,
  MONGODB_DB_NAME = 'pickl',
  MONGODB_USERS_COLLECTION = 'users',
  CONFIRM_ASSIGN_COLLECTION_OWNER,
} = process.env;

function argValue(name: string): string | null {
  const prefix = `--${name}=`;
  const inline = process.argv.find((arg) => arg.startsWith(prefix));
  if (inline) return inline.slice(prefix.length).trim() || null;
  const index = process.argv.indexOf(`--${name}`);
  const next = index >= 0 ? process.argv[index + 1] : null;
  return next?.trim() || null;
}

function requireInput() {
  const collectionId = argValue('collectionId');
  const userId = argValue('userId');
  if (!collectionId || !userId) {
    throw new Error(
      'Usage: npm run mongo:assign-owner -- --collectionId TiewhyTCS --userId <discord-id> --confirm',
    );
  }
  if (
    !process.argv.includes('--confirm') ||
    CONFIRM_ASSIGN_COLLECTION_OWNER !== collectionId
  ) {
    throw new Error(
      `Refusing owner assignment. Re-run with --confirm and CONFIRM_ASSIGN_COLLECTION_OWNER=${collectionId}.`,
    );
  }
  if (!MONGODB_URI?.trim()) {
    throw new Error('Missing MONGODB_URI.');
  }
  return { collectionId, userId, uri: MONGODB_URI.trim() };
}

async function main() {
  const { collectionId, userId, uri } = requireInput();
  const client = new MongoClient(uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: false,
      deprecationErrors: true,
    },
  });
  await client.connect();

  try {
    const db = client.db(MONGODB_DB_NAME);
    const users = db.collection(MONGODB_USERS_COLLECTION);
    const now = new Date();
    const result = await users.updateOne(
      { userId },
      {
        $set: {
          [`collectionPermissions.${collectionId}`]: {
            role: 'owner',
            isAdmin: true,
            canEditPickems: true,
            canInvite: true,
          },
          updatedAt: now,
        },
        $addToSet: { collections: collectionId },
      },
    );
    if (!result.matchedCount) {
      throw new Error(
        `No user found for ${userId}. Have them log in before assigning owner.`,
      );
    }
    console.info(`[assign-owner] ${userId} is now owner of ${collectionId}`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(
    '[assign-owner] failed:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
