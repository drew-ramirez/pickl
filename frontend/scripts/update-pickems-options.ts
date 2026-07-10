import 'dotenv/config';
import { MongoClient, ServerApiVersion } from 'mongodb';

const {
  MONGODB_URI,
  MONGODB_DB_NAME = 'pickl',
  MONGODB_PICKEMS_COLLECTION = 'pickem_templates',
} = process.env;

const collectionId = process.argv[2] ?? 'TiewhyTCS';
const tournamentId = process.argv[3] ?? 'tiewhy-customs-draft-2025';

if (!MONGODB_URI) {
  console.error('Missing MONGODB_URI in environment (.env).');
  process.exit(1);
}

const client = new MongoClient(MONGODB_URI, { serverApi: ServerApiVersion.v1 });

async function main() {
  await client.connect();
  const db = client.db(MONGODB_DB_NAME);
  const collection = db.collection(MONGODB_PICKEMS_COLLECTION);

  const result = await collection.updateOne(
    { collectionId, tournamentId },
    {
      $set: {
        'crystalBall.sections.$[eventSec].questions.$[longest].options': [
          { optionId: 'under-30', label: 'Under 30:00' },
          { optionId: '30-34', label: '30:00 – 34:59' },
          { optionId: '35-39', label: '35:00 – 39:59' },
          { optionId: '40-44', label: '40:00 – 44:59' },
          { optionId: 'over-45', label: 'Over 45:00' },
        ],
        'crystalBall.sections.$[eventSec].questions.$[towers].options': [
          { optionId: '130-139', label: '130–139' },
          { optionId: '140-149', label: '140–149' },
          { optionId: '150-159', label: '150–159' },
          { optionId: '160-169', label: '160–169' },
          { optionId: '170-179', label: '170–179' },
          { optionId: '180-189', label: '180–189' },
          { optionId: '190-199', label: '190–199' },
          { optionId: '200-209', label: '200–209' },
          { optionId: '210-219', label: '210–219' },
          { optionId: '220+', label: '220+' },
        ],
      },
    },
    {
      arrayFilters: [
        { 'eventSec.sectionId': 'event' },
        { 'longest.questionId': 'event-longest-game-time' },
        { 'towers.questionId': 'event-total-towers' },
      ],
    },
  );

  console.log(
    'Matched:',
    result.matchedCount,
    'Modified:',
    result.modifiedCount,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.close();
  });
