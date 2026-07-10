import { existsSync } from 'fs';
import { readdir, readFile } from 'fs/promises';
import path from 'path';
import type { UpsertGameResult, GameScope } from './games/repository';
import {
  addCollectionToGame,
  upsertGame,
  type UpsertGamePayload,
} from './games/repository';
import { invalidateStatsCache } from '../stats-aggregator';

const CANDIDATE_DIRS = [
  path.resolve(process.cwd(), 'static', 'games'),
  path.resolve(process.cwd(), 'games'),
  path.resolve(process.cwd(), '..', 'games'),
];

export interface SeedSummary {
  processed: number;
  upserted: number;
  matched: number;
  errors: { file: string; message: string }[];
  filesScanned: string[];
  collectionId?: string;
  scope?: GameScope;
  tournamentId?: string | null;
  tournamentStageId?: string | null;
}

export interface SeedOptions {
  collectionId?: string;
  scope?: GameScope;
  tournamentId?: string | null;
  tournamentStageId?: string | null;
}

async function findGameDirectory(): Promise<string | null> {
  for (const dir of CANDIDATE_DIRS) {
    if (existsSync(dir)) {
      return dir;
    }
  }

  return null;
}

function createSourceDescriptor(relativePath: string) {
  return [
    {
      type: 'filesystem',
      reference: relativePath.replace(/\\/g, '/'),
      importedAt: new Date().toISOString(),
    },
  ];
}

function sanitizeTeams(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function sanitizeMeta(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') return {};
  return value as Record<string, unknown>;
}

function sanitizePlayers(value: unknown): unknown[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value;
}

function inferScopeFromPath(filePath: string): GameScope {
  const normalized = filePath.toLowerCase();
  if (normalized.includes('tournament') || normalized.includes('playoff'))
    return 'tournament';
  return 'pickup';
}

async function loadGameFiles(baseDir: string): Promise<string[]> {
  const entries = await readdir(baseDir, { withFileTypes: true }).catch(
    () => [],
  );

  return entries
    .filter(
      (entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.json'),
    )
    .map((entry) => path.join(baseDir, entry.name));
}

export async function seedGamesFromFilesystem(
  options: SeedOptions = {},
): Promise<SeedSummary> {
  const {
    collectionId,
    scope: requestedScope,
    tournamentId,
    tournamentStageId,
  } = options;
  const baseDir = await findGameDirectory();

  if (!baseDir) {
    return {
      processed: 0,
      upserted: 0,
      matched: 0,
      errors: [
        {
          file: '',
          message: `No game directory found. Checked: ${CANDIDATE_DIRS.join(', ')}`,
        },
      ],
      filesScanned: [],
      collectionId,
      scope: requestedScope,
    };
  }

  const files = await loadGameFiles(baseDir);
  const errors: SeedSummary['errors'] = [];
  let upserted = 0;
  let matched = 0;

  for (const filePath of files) {
    try {
      const raw = await readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const meta = sanitizeMeta(parsed.meta);
      const teams = sanitizeTeams(parsed.teams);

      if (!teams.length) {
        errors.push({
          file: filePath,
          message: 'Skipping file without valid teams array',
        });
        continue;
      }

      const relativePath =
        path.relative(baseDir, filePath) || path.basename(filePath);
      const slug = path.parse(filePath).name;
      const scope = requestedScope ?? inferScopeFromPath(filePath);

      const payload: UpsertGamePayload = {
        slug,
        meta,
        teams,
        players: sanitizePlayers(parsed.players),
        sources: createSourceDescriptor(relativePath),
        tags: ['seeded-from-filesystem'],
        scope,
        tournamentId,
        tournamentStageId,
      };

      const result: UpsertGameResult = await upsertGame(payload);
      if (result.upsertedId) {
        upserted += 1;
      } else {
        matched += result.matchedCount;
      }

      await addCollectionToGame(result.slug, collectionId, scope);
    } catch (error) {
      errors.push({
        file: filePath,
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  invalidateStatsCache();

  return {
    processed: files.length,
    upserted,
    matched,
    errors,
    filesScanned: files,
    collectionId,
    scope: requestedScope,
    tournamentId,
    tournamentStageId,
  };
}
