export type LogEntry = {
  _id: string;
  action: string;
  actorId: string;
  actorName?: string | null;
  collectionId?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  meta?: Record<string, unknown>;
  createdAt?: string;
};

export type LogChangeItem =
  | string
  | { field: string; before: unknown; after: unknown };
export type DisplayLogChange =
  | { type: 'diff'; field: string; before: string; after: string }
  | { type: 'note'; text: string };

export type GroupedLogDetails = {
  name: string;
  items: LogChangeItem[];
};

export function groupDetailsByName(details: unknown): GroupedLogDetails[] {
  if (!Array.isArray(details)) return [];

  if (
    details.length &&
    typeof details[0] === 'object' &&
    details[0] !== null &&
    'name' in (details[0] as Record<string, unknown>)
  ) {
    return details.map((entry) => {
      const record = entry as Record<string, unknown>;
      return {
        name: String(record.name ?? ''),
        items: Array.isArray(record.changes)
          ? (record.changes as LogChangeItem[])
          : [],
      };
    });
  }

  const map = new Map<string, string[]>();
  for (const entry of details) {
    if (typeof entry !== 'string' || !entry.trim()) continue;
    const parts = entry.split(' ');
    if (parts.length < 2) {
      map.set(entry, []);
      continue;
    }
    const name = `${parts[0]} ${parts[1]}`;
    const rest = parts.slice(2).join(' ');
    if (!map.has(name)) map.set(name, []);
    if (rest.trim().length) map.get(name)?.push(rest.trim());
  }

  return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
}

export function formatLogDate(value?: string): string {
  return value ? new Date(value).toLocaleString() : '--';
}

export function formatLogChange(item: LogChangeItem): DisplayLogChange {
  if (typeof item !== 'string') {
    return {
      type: 'diff',
      field: item.field,
      before: formatMetaValue(item.before),
      after: formatMetaValue(item.after),
    };
  }

  const match = item.match(/^(.*?)\s+(.+?)\s*->\s*(.+)$/);
  if (!match) {
    return { type: 'note', text: item };
  }

  return {
    type: 'diff',
    field: match[1],
    before: match[2],
    after: match[3],
  };
}

export function formatLogResource(log: LogEntry): string {
  return log.resourceId ?? log.resourceType ?? '--';
}

function formatMetaValue(value: unknown): string {
  if (value === null || value === undefined) return '--';
  if (typeof value === 'string') return value.length ? value : '--';
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value);
  }
  if (value instanceof Date) return value.toLocaleString();
  if (Array.isArray(value)) {
    return (
      value
        .map(formatMetaValue)
        .filter((part) => part !== '--')
        .join(' vs ') || '--'
    );
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.$oid === 'string') return record.$oid;
    if (typeof record.toString === 'function') {
      const stringValue = record.toString();
      if (stringValue && stringValue !== '[object Object]') return stringValue;
    }
    return (
      Object.entries(record)
        .map(([key, item]) => `${key}: ${formatMetaValue(item)}`)
        .join(', ') || '--'
    );
  }
  return String(value);
}

export function renderMeta(
  meta: Record<string, unknown> | undefined,
  action?: string,
): string {
  if (!meta) return '--';
  if (typeof meta.summary === 'string' && meta.summary.trim().length)
    return meta.summary;

  const parts: string[] = [];

  if (
    action === 'upload_screenshot' ||
    action === 'create_match' ||
    action === 'edit_match'
  ) {
    if (meta.slug) parts.push(`slug:${String(meta.slug)}`);
    if (Array.isArray(meta.teams) && meta.teams.length) {
      parts.push(`teams: ${(meta.teams as string[]).join(' vs ')}`);
    }
    if (typeof meta.date === 'string') parts.push(`date: ${meta.date}`);
    if (meta.source) parts.push(`source: ${String(meta.source)}`);
  } else if (action === 'start_tournament') {
    if (meta.name) parts.push(`"${String(meta.name)}"`);
    if (typeof meta.stageCount === 'number')
      parts.push(`stages:${meta.stageCount}`);
    if (typeof meta.teamCount === 'number')
      parts.push(`teams:${meta.teamCount}`);
  } else if (
    action === 'update_bracket' ||
    action === 'start_bracket' ||
    action === 'swap_seed'
  ) {
    if (meta.tournamentId)
      parts.push(`tournament:${String(meta.tournamentId)}`);
    if (meta.stageId) parts.push(`stage:${String(meta.stageId)}`);
    if (typeof meta.matchCount === 'number')
      parts.push(`matches:${meta.matchCount}`);
    if (meta.fromSeed && meta.toSeed) {
      parts.push(`swap ${String(meta.fromSeed)}\u2194${String(meta.toSeed)}`);
    }
  }

  if (typeof meta.modifiedCount === 'number')
    parts.push(`modified:${meta.modifiedCount}`);
  if (typeof meta.matchedCount === 'number')
    parts.push(`matched:${meta.matchedCount}`);
  if (Array.isArray(meta.collectionIds) && meta.collectionIds.length) {
    parts.push(`collections:${meta.collectionIds.join(',')}`);
  }
  if (typeof meta.collectionId === 'string' && meta.collectionId.length) {
    parts.push(`collection:${meta.collectionId}`);
  }

  return parts.length ? parts.join(' \u00b7 ') : '--';
}
