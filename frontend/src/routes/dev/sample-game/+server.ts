import type { RequestHandler } from './$types';
import { listGames } from '$lib/server/mongo/games/repository';

export const GET: RequestHandler = async () => {
  const docs = await listGames(undefined, { scope: 'pickup' });
  const doc = docs[0];

  const createdAtIsDate = doc?.createdAt instanceof Date;
  const teamGold = Array.isArray(doc?.teams)
    ? (doc?.teams as any[])[0]?.team_gold_earned_display
    : undefined;

  return new Response(
    JSON.stringify(
      {
        createdAt: String(doc?.createdAt),
        createdAtIsDate,
        teamGoldSample: teamGold,
        teamGoldType: typeof teamGold,
        oidType: doc?._id?.constructor?.name,
      },
      null,
      2,
    ),
    { headers: { 'content-type': 'application/json' } },
  );
};
