const FALLBACK_ICON_ID = 29;

export const getProfileIconUrl = (iconId: number) => {
	const normalizedIcon = Number.isFinite(iconId) ? iconId : FALLBACK_ICON_ID;
	return `https://raw.communitydragon.org/latest/game/assets/ux/summonericons/profileicon${normalizedIcon}.png`;
};
