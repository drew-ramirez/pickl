import type { LayoutLoad } from './$types';

export const load: LayoutLoad = ({ params }) => {
	const collectionId = params.collectionId ?? 'default';

	return {
		collectionId
	};
};
