import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params, url }) => {
	const collectionId = params.collectionId ?? 'default';
	const search = url.search ?? '';
	throw redirect(307, `/${collectionId}/bracket/live${search}`);
};
