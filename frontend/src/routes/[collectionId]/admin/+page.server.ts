import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const collectionId = params.collectionId ?? 'default';
	throw redirect(303, `/${collectionId}/admin/appearance`);
};
