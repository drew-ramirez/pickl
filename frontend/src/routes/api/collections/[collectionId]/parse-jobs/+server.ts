import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  cancelParserJob,
  createParserJob,
  listParserJobs,
  serializeParserJob,
  type ParserJobUploadFile,
} from '$lib/server/mongo/parser/jobs-repository';
import {
  getPendingMatch,
  linkPendingMatchParserJob,
} from '$lib/server/mongo/pending-matches-repository';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import {
  detectParserImageType,
  normalizeParserConfig,
} from '$lib/server/parser-input';

const SLOT_COUNT = 4;
const DEFAULT_MAX_FILE_BYTES = 12 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function ensureMongo(): void {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured.');
  }
}

async function ensureCanQueue(
  event: Parameters<RequestHandler>[0],
  collectionId: string,
) {
  const session = event.locals.session;
  if (!session) {
    throw error(401, 'Authentication required.');
  }
  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }
  return session;
}

function maxFileBytes(): number {
  const parsed = Number(
    process.env.PARSER_UPLOAD_MAX_BYTES ?? DEFAULT_MAX_FILE_BYTES,
  );
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : DEFAULT_MAX_FILE_BYTES;
}

function isAllowedImage(file: File): boolean {
  const type = file.type.toLowerCase();
  return (
    (!type || ALLOWED_IMAGE_TYPES.has(type)) &&
    /\.(png|jpe?g|webp)$/i.test(file.name)
  );
}

async function parseUploadedFiles(
  files: File[],
): Promise<ParserJobUploadFile[]> {
  if (files.length !== SLOT_COUNT) {
    throw error(400, 'Upload exactly four screenshots.');
  }

  const maxBytes = maxFileBytes();
  return Promise.all(
    files.map(async (file, index) => {
      if (!isAllowedImage(file)) {
        throw error(400, 'Screenshots must be PNG, JPEG, or WebP images.');
      }
      if (file.size <= 0 || file.size > maxBytes) {
        throw error(
          400,
          `Each screenshot must be between 1 byte and ${maxBytes} bytes.`,
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const detectedType = detectParserImageType(buffer);
      const claimedType = file.type
        .toLowerCase()
        .replace('image/jpg', 'image/jpeg');
      if (!detectedType || (claimedType && claimedType !== detectedType)) {
        throw error(
          400,
          'Screenshot content does not match a supported image type.',
        );
      }
      return {
        slot: index,
        name: file.name || `screenshot-${index + 1}.png`,
        type: detectedType,
        size: file.size,
        buffer,
      };
    }),
  );
}

export const GET: RequestHandler = async (event) => {
  ensureMongo();
  const collectionId = event.params.collectionId ?? 'default';
  await ensureCanQueue(event, collectionId);
  const limit = Number(event.url.searchParams.get('limit') ?? 25);
  const jobs = await listParserJobs(collectionId, limit);
  const data = await Promise.all(jobs.map((job) => serializeParserJob(job)));
  return json({ data });
};

export const POST: RequestHandler = async (event) => {
  ensureMongo();
  const collectionId = event.params.collectionId ?? 'default';
  const session = await ensureCanQueue(event, collectionId);
  const formData = await event.request.formData();
  const rawConfig = formData.get('config');
  const pendingMatchId =
    typeof formData.get('pendingMatchId') === 'string'
      ? String(formData.get('pendingMatchId')).trim()
      : '';
  const files = formData
    .getAll('images[]')
    .filter((item): item is File => item instanceof File);

  let config = null;
  if (typeof rawConfig === 'string' && rawConfig.trim()) {
    let configJson: unknown;
    try {
      configJson = JSON.parse(rawConfig);
    } catch {
      return json(
        { error: 'Config payload must be valid JSON.' },
        { status: 400 },
      );
    }

    config = normalizeParserConfig(configJson);
    if (!config) {
      return json(
        { error: 'Config roster is empty after sanitization.' },
        { status: 400 },
      );
    }
  }

  if (pendingMatchId) {
    const pending = await getPendingMatch(collectionId, pendingMatchId);
    if (!pending || pending.status !== 'awaiting_screenshots') {
      return json(
        { error: 'This pending match is not ready for a new screenshot job.' },
        { status: 409 },
      );
    }
  }

  const uploadFiles = await parseUploadedFiles(files);
  const job = await createParserJob({
    collectionId,
    config,
    files: uploadFiles,
    submitter: {
      userId: session.userId,
      username: session.username,
    },
    pendingMatchId: pendingMatchId || null,
  });

  if (pendingMatchId) {
    const linked = await linkPendingMatchParserJob({
      collectionId,
      pendingMatchId,
      parserJobId: job._id.toString(),
    });
    if (!linked) {
      await cancelParserJob(collectionId, job._id.toString());
      return json(
        {
          error: 'The pending match changed before the parser job was linked.',
        },
        { status: 409 },
      );
    }
  }

  return json({ data: await serializeParserJob(job) }, { status: 202 });
};
