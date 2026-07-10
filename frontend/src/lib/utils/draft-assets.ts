import bronzeRankIcon from '$lib/assets/ranks/BRONZE.webp';
import challengerRankIcon from '$lib/assets/ranks/CHALLENGER.webp';
import diamondRankIcon from '$lib/assets/ranks/DIAMOND.webp';
import emeraldRankIcon from '$lib/assets/ranks/EMERALD.webp';
import goldRankIcon from '$lib/assets/ranks/GOLD.webp';
import grandmasterRankIcon from '$lib/assets/ranks/GRANDMASTER.webp';
import ironRankIcon from '$lib/assets/ranks/IRON.webp';
import masterRankIcon from '$lib/assets/ranks/MASTER.webp';
import platinumRankIcon from '$lib/assets/ranks/PLATINUM.webp';
import silverRankIcon from '$lib/assets/ranks/SILVER.webp';
import unrankedRankIcon from '$lib/assets/ranks/UNRANKED.png';
import bottomRoleIcon from '$lib/assets/roles/bottom.svg';
import jungleRoleIcon from '$lib/assets/roles/jungle.svg';
import middleRoleIcon from '$lib/assets/roles/midlane.svg';
import supportRoleIcon from '$lib/assets/roles/support.svg';
import topRoleIcon from '$lib/assets/roles/toplane.svg';
import type { Role } from '$lib/types/player';

type CoreRole = Exclude<Role, 'N/A'>;
type RankAssetKey =
  | 'IRON'
  | 'BRONZE'
  | 'SILVER'
  | 'GOLD'
  | 'PLATINUM'
  | 'EMERALD'
  | 'DIAMOND'
  | 'MASTER'
  | 'GRANDMASTER'
  | 'CHALLENGER'
  | 'UNRANKED';

export const roleIconByRole: Record<CoreRole, string> = {
  Top: topRoleIcon,
  Jungle: jungleRoleIcon,
  Middle: middleRoleIcon,
  Bot: bottomRoleIcon,
  Support: supportRoleIcon,
};

export const rankIconByKey: Record<RankAssetKey, string> = {
  IRON: ironRankIcon,
  BRONZE: bronzeRankIcon,
  SILVER: silverRankIcon,
  GOLD: goldRankIcon,
  PLATINUM: platinumRankIcon,
  EMERALD: emeraldRankIcon,
  DIAMOND: diamondRankIcon,
  MASTER: masterRankIcon,
  GRANDMASTER: grandmasterRankIcon,
  CHALLENGER: challengerRankIcon,
  UNRANKED: unrankedRankIcon,
};

const comboRankIconKeys: Record<string, RankAssetKey> = {
  'silver-gold': 'GOLD',
  'silver/gold': 'GOLD',
  'gold-platinum': 'PLATINUM',
  'gold/plat': 'PLATINUM',
  'gold/platinum': 'PLATINUM',
  'platinum-emerald': 'EMERALD',
  'plat-emerald': 'EMERALD',
  'plat/emerald': 'EMERALD',
  'platinum/emerald': 'EMERALD',
  'emerald-diamond': 'DIAMOND',
  'emerald/diamond': 'DIAMOND',
  'diamond-master': 'MASTER',
  'diamond/master': 'MASTER',
};

export function roleIconForRole(role: Role | string | null | undefined) {
  if (!role || role === 'N/A') return null;
  return roleIconByRole[role as CoreRole] ?? null;
}

export function rankAssetKeyForRank(
  rank: string | null | undefined,
): RankAssetKey {
  const normalized = (rank ?? '').trim().toLowerCase();
  if (
    !normalized ||
    normalized.includes('never') ||
    normalized.includes('unrank')
  )
    return 'UNRANKED';
  if (comboRankIconKeys[normalized]) return comboRankIconKeys[normalized];
  if (normalized.includes('challenger')) return 'CHALLENGER';
  if (normalized.includes('grandmaster') || normalized === 'gm')
    return 'GRANDMASTER';
  if (normalized.includes('master')) return 'MASTER';
  if (normalized.includes('diamond')) return 'DIAMOND';
  if (normalized.includes('emerald')) return 'EMERALD';
  if (normalized.includes('platinum') || normalized.includes('plat'))
    return 'PLATINUM';
  if (normalized.includes('gold')) return 'GOLD';
  if (normalized.includes('silver')) return 'SILVER';
  if (normalized.includes('bronze')) return 'BRONZE';
  if (normalized.includes('iron')) return 'IRON';
  return 'UNRANKED';
}

export function rankIconForRank(rank: string | null | undefined) {
  return rankIconByKey[rankAssetKeyForRank(rank)];
}
