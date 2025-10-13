import LZString from 'lz-string';
import type { PlayerType, Role } from '$lib/types/player';

export type ShareSettings = {
	searchTerm: string;
	roleFilter: Role | 'All';
	typeFilter: PlayerType | 'All';
};

export type ShareTeamSnapshot = {
	id?: string;
	name?: string;
	slots?: Partial<Record<Role, string | null>> & Record<string, string | null | undefined>;
};

export type ShareState = {
	teams: ShareTeamSnapshot[];
	settings?: ShareSettings;
	adminTokenHash?: string;
	version: 1;
};

export const SHARE_PARAM = 'share';
export const ADMIN_TOKEN_PARAM = 'admin';
export const ADMIN_VISIBILITY_PARAM = 'role';
export const ADMIN_VISIBILITY_VALUE = 'adminviewer';
const ADMIN_STORAGE_KEY = 'tcs:share:admin-token';

export const encodeState = (s: ShareState) =>
	LZString.compressToEncodedURIComponent(JSON.stringify(s));

export const decodeState = (blob: string): ShareState | null => {
	try {
		const json = LZString.decompressFromEncodedURIComponent(blob);
		if (!json) return null;
		const obj = JSON.parse(json);
		return obj as ShareState;
	} catch {
		return null;
	}
};

export const makeAdminToken = () => {
	const nativeCrypto =
		typeof globalThis !== 'undefined' && 'crypto' in globalThis
			? (globalThis.crypto as Crypto)
			: null;
	return nativeCrypto && 'randomUUID' in nativeCrypto
		? nativeCrypto.randomUUID()
		: Math.random().toString(36).slice(2);
};

export const hashAdminToken = async (token: string) => {
	if (token.length === 0) return token;

	const nativeCrypto =
		typeof globalThis !== 'undefined' && 'crypto' in globalThis
			? (globalThis.crypto as Crypto)
			: null;

	if (nativeCrypto && 'subtle' in nativeCrypto && nativeCrypto.subtle) {
		const encoder = new TextEncoder();
		const data = encoder.encode(token);
		const digest = await nativeCrypto.subtle.digest('SHA-256', data);
		return Array.from(new Uint8Array(digest))
			.map((byte) => byte.toString(16).padStart(2, '0'))
			.join('');
	}

	// Fallback keeps behaviour deterministic even when SubtleCrypto is unavailable (e.g. SSR).
	return token;
};

type BuildLinkOptions = {
	baseUrl?: string | URL;
	useHash?: boolean;
};

const toAbsoluteUrl = (input?: string | URL) => {
	if (!input) {
		if (typeof window === 'undefined') {
			throw new Error('A base URL must be provided when executed outside the browser.');
		}
		return new URL(window.location.href);
	}

	if (input instanceof URL) {
		return new URL(input.toString());
	}

	if (typeof window !== 'undefined') {
		return new URL(input, window.location.href);
	}

	return new URL(input, 'http://localhost');
};

const applyShareState = (url: URL, state: ShareState, useHash = false) => {
	const payload = encodeState(state);

	if (useHash) {
		url.hash = payload;
	} else {
		url.searchParams.set(SHARE_PARAM, payload);
	}
};

export const buildViewerLink = (state: ShareState, options?: BuildLinkOptions) => {
	const url = toAbsoluteUrl(options?.baseUrl);
	applyShareState(url, state, options?.useHash);
	return url.toString();
};

export const buildAdminLink = (
	state: ShareState,
	adminToken: string,
	options?: BuildLinkOptions
) => {
	const url = toAbsoluteUrl(options?.baseUrl);
	applyShareState(url, state, options?.useHash);
	url.searchParams.set(ADMIN_TOKEN_PARAM, adminToken);
	return url.toString();
};

export const persistAdminToken = (token: string) => {
	if (typeof window === 'undefined') return;
	try {
		window.localStorage.setItem(ADMIN_STORAGE_KEY, token);
	} catch {
		// ignore storage failures (private mode, etc.)
	}
};

export const getStoredAdminToken = () => {
	if (typeof window === 'undefined') return null;
	try {
		return window.localStorage.getItem(ADMIN_STORAGE_KEY);
	} catch {
		return null;
	}
};

export const clearStoredAdminToken = () => {
	if (typeof window === 'undefined') return;
	try {
		window.localStorage.removeItem(ADMIN_STORAGE_KEY);
	} catch {
		// noop
	}
};

export const consumeAdminTokenFromUrl = () => {
	if (typeof window === 'undefined') return null;

	const url = new URL(window.location.href);
	const token = url.searchParams.get(ADMIN_TOKEN_PARAM);

	if (!token) return null;

	persistAdminToken(token);
	url.searchParams.delete(ADMIN_TOKEN_PARAM);
	url.searchParams.set(ADMIN_VISIBILITY_PARAM, ADMIN_VISIBILITY_VALUE);

	const next = `${url.pathname}${url.search}${url.hash}`;
	window.history.replaceState(window.history.state, '', next);

	return token;
};

type ExtractOptions = {
	fallbackBase?: string;
};

export const extractShareState = (source?: string | URL, options?: ExtractOptions) => {
	const base =
		typeof window !== 'undefined'
			? window.location.href
			: (options?.fallbackBase ?? 'http://localhost');

	const url = source ? new URL(source.toString(), base) : new URL(base);
	const blob =
		url.searchParams.get(SHARE_PARAM) ?? (url.hash.startsWith('#') ? url.hash.slice(1) : null);

	return {
		blob,
		state: blob ? decodeState(blob) : null,
		adminToken: url.searchParams.get(ADMIN_TOKEN_PARAM)
	};
};

export const hasAdminSession = async (expectedHash?: string | null) => {
	if (!expectedHash) return false;

	const token = getStoredAdminToken();
	if (!token) return false;

	const hashed = await hashAdminToken(token);
	return hashed === expectedHash;
};
