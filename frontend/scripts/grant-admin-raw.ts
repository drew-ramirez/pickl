// frontend/scripts/grant-admin-raw.ts
import 'dotenv/config';
import { MongoClient, ServerApiVersion } from 'mongodb';

const [userIdArg, collectionId = 'TiewhyTCS'] = process.argv.slice(2);

const MONGODB_URI = '';
const DB_NAME = 'pickl';              // ← change if your DB name is different
const USERS_COLLECTION = 'users';   // ← change only if you renamed the collection

if (!userIdArg) {
  console.error('Usage: npx tsx scripts/grant-admin-raw.ts <DISCORD_USER_ID> [COLLECTION_ID]');
  process.exit(1);
}
const userId = String(userIdArg);                 // if stored as number, use Number(userIdArg)

async function main() {
  const client = new MongoClient(MONGODB_URI, { serverApi: ServerApiVersion.v1 });
  try {
    await client.connect();
    const users = client.db(DB_NAME).collection(USERS_COLLECTION);

    const update = {
      $set: {
        [`collectionPermissions.${collectionId}`]: {
          isAdmin: true,
          canEditPickems: true,
          canInvite: true
        }
      }
    };

    const res = await users.updateOne({ userId }, update);
    if (res.matchedCount === 0) {
      console.warn(`No user matched { userId: "${userId}" }`);
    } else {
      console.log(`✅ Matched ${res.matchedCount}; modified ${res.modifiedCount}.`);
    }
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main();