const NON_ALPHANUMERIC = /[^a-z0-9]/g;

export const normalizeAssetKey = (value: string | null | undefined): string | null => {
	if (!value || typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed.length) return null;
	return trimmed.toLowerCase().replace(NON_ALPHANUMERIC, '');
};

export const toChampionCdnSlug = (value: string | null | undefined): string | null => {
	const normalized = normalizeAssetKey(value);
	if (!normalized) return null;

	// Handle a few irregular champion slugs that differ from the normalized key.
	switch (normalized) {
		case 'nunuwillump':
			return 'nunu';
		case 'renataglasc':
			return 'renata';
		case 'wukong':
		case 'monkeyking':
			return 'monkeyking'; // Community Dragon uses "monkeyking" for Wukong
		case 'kogmaw':
			return 'kogmaw';
		case 'leblanc':
			return 'leblanc';
		default:
			return normalized;
	}
};

