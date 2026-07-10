import { redirect } from '@sveltejs/kit';

export const load = ({ params }) => {
  const collectionId = params.collectionId ?? 'default';
  throw redirect(307, `/${collectionId}/dashboard`);
};
