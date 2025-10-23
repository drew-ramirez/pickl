import { derived } from 'svelte/store';
import { page } from '$app/stores';
import { getContext } from 'svelte';

export type CollectionContext = {
	id: string;
	name: string;
};

export const collectionContextKey = Symbol('collectionContext');

export const collectionIdStore = derived(page, ($page) => $page.params.collectionId ?? 'default');

export const useCollection = (): CollectionContext => {
	const contextValue = getContext<CollectionContext | undefined>(collectionContextKey);
	if (contextValue) return contextValue;

	let fallbackId = 'default';

	const unsubscribe = collectionIdStore.subscribe((value) => {
		fallbackId = value;
	});
	unsubscribe();

	return {
		id: fallbackId,
		name: fallbackId
	};
};

export const useCollectionId = () => useCollection().id;

export const withCollectionPath = (path: string) => {
	const { id } = useCollection();
	const normalized = path.startsWith('/') ? path : `/${path}`;
	return `/${id}${normalized === '/' ? '' : normalized}`;
};
