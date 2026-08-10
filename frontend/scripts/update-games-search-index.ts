import 'dotenv/config';
import { MongoClient, ServerApiVersion } from 'mongodb';
import {
  GAMES_ATLAS_SEARCH_INDEX_DEFINITION,
  GAMES_ATLAS_SEARCH_INDEX_NAME,
} from '../src/lib/server/mongo/games/search-index-definition';

const {
  MONGODB_URI,
  MONGODB_DB_NAME = 'pickl',
  MONGODB_GAMES_COLLECTION = 'games',
  MONGODB_GAMES_SEARCH_INDEX = GAMES_ATLAS_SEARCH_INDEX_NAME,
} = process.env;

if (!MONGODB_URI?.trim()) throw new Error('Missing MONGODB_URI.');

const client = new MongoClient(MONGODB_URI.trim(), {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: false,
    deprecationErrors: true,
  },
});

try {
  await client.connect();
  await client
    .db(MONGODB_DB_NAME)
    .collection(MONGODB_GAMES_COLLECTION)
    .updateSearchIndex(
      MONGODB_GAMES_SEARCH_INDEX,
      GAMES_ATLAS_SEARCH_INDEX_DEFINITION,
    );
  console.info(
    `[games-search] requested non-destructive update for ${MONGODB_GAMES_SEARCH_INDEX}`,
  );
} finally {
  await client.close();
}
