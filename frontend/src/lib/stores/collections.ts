import { derived } from 'svelte/store';
import { page } from '$app/stores';
import { getContext } from 'svelte';
import type { CollectionAssets } from '$lib/types/collection-assets';
import { createEmptyCollectionAssets } from '$lib/types/collection-assets';
import type { CollectionTheme } from '$lib/types/collection-theme';

export type CollectionTournament = {
  tournamentId: string;
  name: string;
  stages: Array<{
    stageId: string;
    name: string;
    format?: string;
  }>;
};

export type CollectionContext = {
  id: string;
  name: string;
  tournaments: CollectionTournament[];
  assets: CollectionAssets;
  collectionTheme?: CollectionTheme | null;
};

export const collectionContextKey = Symbol('collectionContext');

export const collectionIdStore = derived(
  page,
  ($page) => $page.params.collectionId ?? 'default',
);

export const useCollection = (): CollectionContext => {
  const contextValue = getContext<CollectionContext | undefined>(
    collectionContextKey,
  );
  if (contextValue) return contextValue;

  let fallbackId = 'default';

  const unsubscribe = collectionIdStore.subscribe((value) => {
    fallbackId = value;
  });
  unsubscribe();

  return {
    id: fallbackId,
    name: fallbackId,
    tournaments: [],
    assets: createEmptyCollectionAssets(),
    collectionTheme: null,
  };
};

export const useCollectionId = () => useCollection().id;

export const withCollectionPath = (path: string) => {
  const { id } = useCollection();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `/${id}${normalized === '/' ? '' : normalized}`;
};

export const useCollectionAssets = () => useCollection().assets;
