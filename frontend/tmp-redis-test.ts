import 'dotenv/config';
// loads .env into process.env for this script
// npx tsx tmp-redis-test.ts

import {
  redisAvailable,
  redisGet,
  redisSet,
  redisKey,
} from './src/lib/server/redis';

async function main() {
  // this will be false if URL/TOKEN are missing or invalid
  if (!redisAvailable) {
    console.error(
      'Redis not available (check UPSTASH_REDIS_REST_URL/TOKEN in .env)',
    );
    return;
  }

  const key = redisKey('smoketest', Date.now());
  await redisSet(key, { ok: true }, { ttlSeconds: 60 });
  const val = await redisGet(key);

  console.log('Redis smoke test result:');
  console.log({ key, val });
}

main().catch((error) => {
  console.error('Redis test failed', error);
});
