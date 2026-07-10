import { json } from '@sveltejs/kit';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import { normalizeParserConfig } from '$lib/server/parser-input';
import { runParserCli } from '$lib/server/parser-runner';

export const POST: RequestHandler = async ({ request, locals, params }) => {
  const collectionId = params.collectionId ?? 'default';
  const session = locals.session;
  if (!session) {
    return json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!hasMongoConfiguration()) {
    return json({ error: 'MongoDB is not configured.' }, { status: 503 });
  }
  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    return json(
      { error: 'Collection manager permissions are required.' },
      { status: 403 },
    );
  }

  const formData = await request.formData();
  const configPayload = formData.get('config');
  const files = formData
    .getAll('images[]')
    .filter((item): item is File => item instanceof File);

  if (typeof configPayload !== 'string') {
    return json({ error: 'Missing config payload' }, { status: 400 });
  }

  if (!files.length) {
    return json({ error: 'No screenshots uploaded' }, { status: 400 });
  }

  let configJson: unknown;
  try {
    configJson = JSON.parse(configPayload);
  } catch (error) {
    return json({ error: 'Config payload is not valid JSON' }, { status: 400 });
  }

  const sanitizedConfig = normalizeParserConfig(configJson);
  if (!sanitizedConfig) {
    return json(
      { error: 'Config roster is empty after sanitization' },
      { status: 400 },
    );
  }

  const tmpRoot = await mkdtemp(path.join(tmpdir(), 'lol-parser-'));
  const imagesDir = path.join(tmpRoot, 'images');
  const configPath = path.join(tmpRoot, 'config.json');
  const outPath = path.join(tmpRoot, 'out.json');

  try {
    await mkdir(imagesDir, { recursive: true });

    await Promise.all(
      files.map(async (file, index) => {
        const buffer = Buffer.from(await file.arrayBuffer());
        const ext = path.extname(file.name) || '.png';
        const filename = `${String(index).padStart(2, '0')}${ext}`;
        await writeFile(path.join(imagesDir, filename), buffer);
      }),
    );

    await writeFile(
      configPath,
      JSON.stringify(sanitizedConfig, null, 2),
      'utf-8',
    );

    const debugDir = formData.get('debugDir');
    await runParserCli({
      imagesDir,
      configPath,
      outPath,
      debug: formData.get('debug') === 'true',
      debugDir: typeof debugDir === 'string' ? debugDir : null,
      dumpCrops: formData.get('dumpCrops') === 'true',
      ocrBoxes: formData.get('ocrBoxes') === 'true',
    });
    const output = await readFile(outPath, 'utf-8');
    return json(JSON.parse(output));
  } catch (error) {
    console.error('[parser] run failed', error);
    return json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 },
    );
  } finally {
    await rm(tmpRoot, { recursive: true, force: true }).catch(() => {
      // ignore cleanup errors
    });
  }
};
