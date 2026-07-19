import { describe, expect, it } from 'vitest';
import {
  authenticateDiscordInternalRequest,
  createDiscordInternalSignature,
  readDiscordInternalBody,
} from '../../src/lib/server/discord/internal-api';
import { parseInteractionContext } from '../../src/lib/server/discord/contract';
import {
  createSignedDiscordSetupToken,
  parseSignedDiscordSetupToken,
} from '../../src/lib/server/discord/setup-token';

const secret = 'a-test-secret-that-is-at-least-32-characters';
const pathname = '/api/internal/discord/v1/inhouse/access';
const nowMs = 1_720_000_000_000;

function signedRequest(body: string, requestId = 'request-12345678') {
  const timestamp = String(nowMs / 1_000);
  return new Request(`https://pickl.test${pathname}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-pickl-service': 'discord-bot',
      'x-pickl-timestamp': timestamp,
      'x-pickl-request-id': requestId,
      'x-pickl-signature': createDiscordInternalSignature(
        { method: 'POST', pathname, timestamp, requestId, body },
        secret,
      ),
    },
    body,
  });
}

describe('Discord internal API security', () => {
  it('matches the shared Python signing vector', () => {
    expect(
      createDiscordInternalSignature(
        {
          method: 'POST',
          pathname,
          timestamp: '1720000000',
          requestId: 'request-12345678',
          body: '{"guildId":"100"}',
        },
        'x'.repeat(32),
      ),
    ).toBe(
      'v1=b5b80b3219769e72b9012478f4a21afd17d3504bb91904d04bef6235dc3eb60c',
    );
  });

  it('accepts a fresh valid HMAC signature and rejects a changed body', async () => {
    const body = JSON.stringify({
      guildId: '100',
      discordUserId: '200',
      interactionId: '300',
    });
    const claim = async () => true;

    await expect(
      authenticateDiscordInternalRequest({
        request: signedRequest(body),
        pathname,
        body,
        secret,
        nowMs,
        claimRequestId: claim,
      }),
    ).resolves.toMatchObject({ service: 'discord-bot' });

    await expect(
      authenticateDiscordInternalRequest({
        request: signedRequest(body),
        pathname,
        body: `${body} `,
        secret,
        nowMs,
        claimRequestId: claim,
      }),
    ).rejects.toMatchObject({ code: 'invalid_signature' });
  });

  it('rejects stale and replayed requests', async () => {
    const body = '{}';
    await expect(
      authenticateDiscordInternalRequest({
        request: signedRequest(body),
        pathname,
        body,
        secret,
        nowMs: nowMs + 61_000,
        claimRequestId: async () => true,
      }),
    ).rejects.toMatchObject({ code: 'invalid_signature' });

    await expect(
      authenticateDiscordInternalRequest({
        request: signedRequest(body),
        pathname,
        body,
        secret,
        nowMs,
        claimRequestId: async () => false,
      }),
    ).rejects.toMatchObject({ code: 'replayed_request' });
  });

  it('rejects oversized bodies before JSON parsing', async () => {
    const request = new Request(`https://pickl.test${pathname}`, {
      method: 'POST',
      body: 'x'.repeat(16 * 1024 + 1),
    });
    await expect(readDiscordInternalBody(request)).rejects.toMatchObject({
      code: 'invalid_request',
      status: 413,
    });
  });

  it('does not accept a caller-supplied collection id', () => {
    expect(() =>
      parseInteractionContext({
        guildId: '100',
        discordUserId: '200',
        interactionId: '300',
        collectionId: 'another-collection',
      }),
    ).toThrow('unsupported field');
  });

  it('rejects malformed snowflakes', () => {
    expect(() =>
      parseInteractionContext({
        guildId: 'guild',
        discordUserId: '200',
        interactionId: '300',
      }),
    ).toThrow('snowflake');
  });

  it('rejects setup tokens after expiry or when their signature changes', () => {
    const token = createSignedDiscordSetupToken(
      {
        guildId: 'guild-1',
        userId: 'user-1',
        canManageGuild: true,
        expiresAt: 2_000,
      },
      secret,
    );

    expect(parseSignedDiscordSetupToken(token, secret, 1_999)).toMatchObject({
      guildId: 'guild-1',
      userId: 'user-1',
    });
    expect(parseSignedDiscordSetupToken(token, secret, 2_001)).toBeNull();
    expect(
      parseSignedDiscordSetupToken(`${token.slice(0, -1)}x`, secret, 1_999),
    ).toBeNull();
  });
});
