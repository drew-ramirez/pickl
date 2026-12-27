import { env } from '$env/dynamic/private';
import { createHmac, timingSafeEqual } from 'crypto';
import type { CollectionPermissionMap } from '$lib/types/collection-permissions';
import { normalizeCollectionPermissions } from '$lib/permissions/collection-permissions';
import { canonicalCollectionMembership } from '$lib/domain/collection-branding';

const SESSION_COOKIE = 'tc_session';
const STATE_COOKIE = 'tc_oauth_state';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecret(): string {
  const secret = env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      '[auth] Missing SESSION_SECRET or secret too short. Set a 32+ character random string in your environment.',
    );
  }

  return secret;
}

function toBase64Url(value: string | Buffer): string {
  return Buffer.from(value)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function fromBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64').toString('utf8');
}

function sign(payload: string): string {
  return toBase64Url(
    createHmac('sha256', getSecret()).update(payload).digest(),
  );
}

export interface SessionPayload {
  userId: string;
  username: string;
  discriminator?: string | null;
  globalName?: string | null;
  avatar?: string | null;
  email?: string | null;
  collections: string[];
  collectionPermissions?: CollectionPermissionMap;
  createdAt: string;
  expiresAt: string;
}

export function encodeSession(session: SessionPayload): string {
  const payload = toBase64Url(JSON.stringify(session));
  const signature = sign(payload);
  return `${payload}.${signature}`;
}

export function decodeSession(
  cookieValue: string | undefined | null,
): SessionPayload | null {
  if (!cookieValue) return null;
  const [payload, signature] = cookieValue.split('.');
  if (!payload || !signature) return null;

  const expectedSignature = sign(payload);

  try {
    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);

    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      return null;
    }
  } catch {
    return null;
  }

  try {
    const raw = fromBase64Url(payload);
    const parsed = JSON.parse(raw) as SessionPayload;
    if (!parsed.userId || !parsed.expiresAt) return null;
    if (Date.parse(parsed.expiresAt) <= Date.now()) {
      return null;
    }
    return canonicalCollectionMembership(parsed);
  } catch {
    return null;
  }
}

export function createSessionPayload(
  partial: Pick<SessionPayload, 'userId' | 'username'> &
    Partial<Omit<SessionPayload, 'userId' | 'username' | 'expiresAt'>>,
): SessionPayload {
  const existingCollections = Array.isArray(partial.collections)
    ? partial.collections
    : [];
  const uniqueCollections = Array.from(
    new Set(existingCollections.filter(Boolean)),
  );
  const permissions =
    partial.collectionPermissions &&
    typeof partial.collectionPermissions === 'object'
      ? normalizeCollectionPermissions(partial.collectionPermissions)
      : undefined;

  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  return {
    userId: partial.userId,
    username: partial.username,
    discriminator: partial.discriminator ?? null,
    globalName: partial.globalName ?? null,
    avatar: partial.avatar ?? null,
    email: partial.email ?? null,
    collections: uniqueCollections,
    collectionPermissions:
      permissions && Object.keys(permissions).length > 0
        ? permissions
        : undefined,
    createdAt: partial.createdAt ?? now.toISOString(),
    expiresAt: expires.toISOString(),
  };
}

export function getSessionCookieOptions() {
  return {
    path: '/',
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function getSessionCookieName(): string {
  return SESSION_COOKIE;
}

export function getStateCookieName(): string {
  return STATE_COOKIE;
}

export function createStateCookiePayload(
  state: string,
  metadata?: Record<string, unknown>,
) {
  const now = new Date();
  const expires = new Date(now.getTime() + 5 * 60 * 1000); // 5 minutes
  return JSON.stringify({
    state,
    expiresAt: expires.toISOString(),
    metadata: metadata ?? {},
  });
}

export function parseStateCookie(raw: string | undefined | null): {
  state: string;
  metadata: Record<string, unknown>;
} | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      state?: string;
      expiresAt?: string;
      metadata?: Record<string, unknown>;
    };
    if (!parsed.state || !parsed.expiresAt) return null;
    if (Date.parse(parsed.expiresAt) <= Date.now()) return null;
    return {
      state: parsed.state,
      metadata: parsed.metadata ?? {},
    };
  } catch {
    return null;
  }
}
