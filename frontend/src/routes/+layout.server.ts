import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
  const session = locals.session;

  if (!session) {
    return {
      user: null,
    };
  }

  return {
    user: {
      id: session.userId,
      username: session.username,
      globalName: session.globalName ?? null,
      avatar: session.avatar ?? null,
      email: session.email ?? null,
      collections: session.collections,
      discriminator: session.discriminator ?? null,
      collectionPermissions: session.collectionPermissions ?? null,
    },
  };
};
