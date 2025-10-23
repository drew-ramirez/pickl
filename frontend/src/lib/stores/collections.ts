import { derived } from 'svelte/store';
import { page } from '$app/stores';
import { getContext } from 'svelte';

export const collectionContextKey = Symbol('collectionId');

export const collectionIdStore = derived(page, ($page) => $page.params.collectionId ?? 'default');

export const useCollectionId = () => {
	const contextValue = getContext<string | undefined>(collectionContextKey);
	if (contextValue) return contextValue;
	let fallback = 'default';

	const unsubscribe = collectionIdStore.subscribe((value) => {
		fallback = value;
	});

	unsubscribe();
	return fallback;
};

export const withCollectionPath = (path: string) => {
	const prefix = getContext<string | undefined>(collectionContextKey) ?? 'default';
	const normalized = path.startsWith('/') ? path : `/${path}`;
	return `/${prefix}${normalized === '/' ? '' : normalized}`;
};
