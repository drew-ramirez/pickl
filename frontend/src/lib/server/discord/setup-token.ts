import { createHmac, timingSafeEqual } from 'node:crypto';

export type DiscordSetupClaims = {
  guildId: string;
  userId: string;
  canManageGuild: boolean;
  expiresAt: number;
};

function base64Url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}

function signature(payload: string, secret: string): string {
  return base64Url(createHmac('sha256', secret).update(payload).digest());
}

function validClaims(value: unknown): value is DiscordSetupClaims {
  if (!value || typeof value !== 'object') return false;
  const input = value as Record<string, unknown>;
  return (
    typeof input.guildId === 'string' &&
    Boolean(input.guildId.trim()) &&
    typeof input.userId === 'string' &&
    Boolean(input.userId.trim()) &&
    input.canManageGuild === true &&
    typeof input.expiresAt === 'number' &&
    Number.isFinite(input.expiresAt)
  );
}

export function createSignedDiscordSetupToken(
  claims: DiscordSetupClaims,
  secret: string,
): string {
  if (secret.length < 32) throw new Error('Discord setup secret is too short.');
  const payload = base64Url(JSON.stringify(claims));
  return `${payload}.${signature(payload, secret)}`;
}

export function parseSignedDiscordSetupToken(
  token: string,
  secret: string,
  nowMs = Date.now(),
): DiscordSetupClaims | null {
  if (secret.length < 32) return null;
  const [payload, received, extra] = token.split('.');
  if (!payload || !received || extra) return null;
  const expected = signature(payload, secret);
  const expectedBytes = Buffer.from(expected);
  const receivedBytes = Buffer.from(received);
  if (
    expectedBytes.length !== receivedBytes.length ||
    !timingSafeEqual(expectedBytes, receivedBytes)
  ) {
    return null;
  }

  try {
    const claims = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    );
    if (!validClaims(claims) || claims.expiresAt <= nowMs) return null;
    return claims;
  } catch {
    return null;
  }
}
