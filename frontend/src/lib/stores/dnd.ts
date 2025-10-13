import { writable } from 'svelte/store';
import type { Player } from '$lib/types/player';
export const draggingPlayer = writable<Player | null>(null);
