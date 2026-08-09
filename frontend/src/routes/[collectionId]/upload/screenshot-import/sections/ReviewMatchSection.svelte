<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import Notice from '$lib/components/system/Notice.svelte';
  import type {
    DraftIdentityEnrichment,
    DraftRowResolution,
    PhysicalTeam,
    ParserIdentityOption,
    RowId,
    ScreenshotDraftResult,
  } from '../types';

  const props = $props<{
    draft: ScreenshotDraftResult;
    resolutions: Record<RowId, DraftRowResolution>;
    enrichment?: DraftIdentityEnrichment | null;
    team1Side: 'Blue Side' | 'Red Side' | null;
    assignmentConfirmed: boolean;
    collectionId: string;
    parserJobId: string;
    championOptions: string[];
    banResolutions: Record<PhysicalTeam, Array<string | null | undefined>>;
    reconciliationIssues?: string[];
  }>();

  const rows = $derived<ScreenshotDraftResult['rows']>(props.draft.rows);
  const options = $derived(props.enrichment?.options ?? []);
  const assignmentNeedsReview = $derived(
    props.draft.stats_assignment.status === 'review',
  );
  const scoreboardUrl = $derived(
    `/api/collections/${encodeURIComponent(props.collectionId)}/parse-jobs/${encodeURIComponent(props.parserJobId)}/files/0`,
  );
  const dispatch = createEventDispatcher<{
    setSide: { side: 'Blue Side' | 'Red Side' };
    setName: { rowId: RowId; value: string };
    confirmName: { rowId: RowId; confirmed: boolean };
    setIdentity: { rowId: RowId; puuid: string | null };
    setChampion: { rowId: RowId; champion: string | null };
    movePlacement: {
      rowId: RowId;
      physicalTeam: PhysicalTeam;
      slot: number;
    };
    confirmAssignment: { confirmed: boolean };
    setBan: {
      physicalTeam: PhysicalTeam;
      slot: number;
      champion: string | null | undefined;
    };
  }>();

  function needsReview(rowId: RowId) {
    const row = rows.find(
      (candidate: ScreenshotDraftResult['rows'][number]) =>
        candidate.row_id === rowId,
    );
    const resolution = props.resolutions[rowId];
    const identity = props.enrichment?.byRowId[rowId];
    return (
      row?.observed_name.status !== 'accepted' ||
      identity?.status === 'ambiguous' ||
      !resolution?.champion ||
      !resolution?.nameConfirmed ||
      row?.stats_assignment.status === 'review'
    );
  }

  function championCandidates(rowId: RowId): string[] {
    const match = rows.find(
      (row: ScreenshotDraftResult['rows'][number]) => row.row_id === rowId,
    )?.champion_match;
    if (!Array.isArray(match?.candidates)) return [];
    const candidates: unknown[] = [...match.candidates];
    return candidates
      .filter(
        (candidate: unknown): candidate is Record<string, unknown> =>
          typeof candidate === 'object' && candidate !== null,
      )
      .map((candidate) => String(candidate.display_name ?? ''))
      .filter(Boolean);
  }

  function evidenceBox(
    value: unknown,
  ): [number, number, number, number] | null {
    if (
      !Array.isArray(value) ||
      value.length !== 4 ||
      !value.every(
        (coordinate) =>
          typeof coordinate === 'number' && Number.isFinite(coordinate),
      )
    ) {
      return null;
    }
    const [top, left, bottom, right] = value;
    if (top < 0 || left < 0 || bottom <= top || right <= left) return null;
    return [top, left, bottom, right];
  }
</script>

<Panel
  title="Review screenshot observations"
  description="Confirm only uncertain OCR, identity, champion, placement, and stats evidence."
  bodyClass="space-y-5"
>
  <fieldset class="rounded-lg border border-[var(--border-default)] p-4">
    <legend class="px-1 text-sm font-semibold text-[var(--text-default)]">
      Team 1 side
    </legend>
    <p class="mb-3 text-xs text-[var(--text-muted)]">
      The screenshots identify physical Team 1 and Team 2 but do not reliably
      show Blue/Red orientation.
    </p>
    <div class="flex flex-wrap gap-4">
      {#each ['Blue Side', 'Red Side'] as side}
        <label class="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="radio"
            name="team1-side"
            value={side}
            checked={props.team1Side === side}
            onchange={() =>
              dispatch('setSide', {
                side: side as 'Blue Side' | 'Red Side',
              })}
          />
          {side}
        </label>
      {/each}
    </div>
  </fieldset>

  {#if assignmentNeedsReview}
    <Notice tone="warning" role="status">
      The stats-page layout or row assignment was ambiguous. Review the rows,
      then explicitly confirm the selected mapping.
      <label class="mt-3 flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          checked={props.assignmentConfirmed}
          onchange={(event) =>
            dispatch('confirmAssignment', {
              confirmed: event.currentTarget.checked,
            })}
        />
        Confirm selected stats assignment
      </label>
    </Notice>
  {/if}

  {#if props.reconciliationIssues?.length}
    <Notice tone="warning" role="status">
      <p class="font-semibold">Pending-match reconciliation needs attention.</p>
      <ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
        {#each props.reconciliationIssues as issue}
          <li>{issue}</li>
        {/each}
      </ul>
    </Notice>
  {/if}

  <section aria-labelledby="draft-bans-heading">
    <h3
      id="draft-bans-heading"
      class="mb-2 text-sm font-semibold text-[var(--text-default)]"
    >
      Bans
    </h3>
    <div class="grid gap-3 md:grid-cols-2">
      {#each ['team1', 'team2'] as physicalTeam}
        <fieldset class="rounded-lg border border-[var(--border-default)] p-3">
          <legend class="px-1 text-xs font-semibold">
            {physicalTeam === 'team1' ? 'Physical Team 1' : 'Physical Team 2'}
          </legend>
          <div class="grid gap-2 sm:grid-cols-5">
            {#each Array.from({ length: 5 }, (_, slot) => slot) as slot}
              <label class="space-y-1 text-xs text-[var(--text-muted)]">
                Slot {slot + 1}
                <select
                  class="ui-input w-full min-w-0"
                  value={props.banResolutions[physicalTeam as PhysicalTeam][
                    slot
                  ] === null
                    ? '__NO_BAN__'
                    : (props.banResolutions[physicalTeam as PhysicalTeam][
                        slot
                      ] ?? '')}
                  onchange={(event) =>
                    dispatch('setBan', {
                      physicalTeam: physicalTeam as PhysicalTeam,
                      slot,
                      champion:
                        event.currentTarget.value === '__NO_BAN__'
                          ? null
                          : event.currentTarget.value || undefined,
                    })}
                >
                  <option value="">Review required</option>
                  <option value="__NO_BAN__">No ban</option>
                  {#each props.championOptions as champion}
                    <option value={champion}>{champion}</option>
                  {/each}
                </select>
              </label>
            {/each}
          </div>
        </fieldset>
      {/each}
    </div>
  </section>

  {#each ['team1', 'team2'] as physicalTeam}
    <section aria-labelledby={`${physicalTeam}-heading`}>
      <h3
        id={`${physicalTeam}-heading`}
        class="mb-2 text-sm font-semibold text-[var(--text-default)]"
      >
        {physicalTeam === 'team1' ? 'Physical Team 1' : 'Physical Team 2'}
      </h3>
      <div class="space-y-2">
        {#each rows.filter((row: ScreenshotDraftResult['rows'][number]) => row.physical_team === physicalTeam) as row (row.row_id)}
          {@const resolution = props.resolutions[row.row_id]}
          {@const enrichment = props.enrichment?.byRowId[row.row_id]}
          {@const nameBox = evidenceBox(row.observed_name.bbox)}
          {@const championBox = evidenceBox(row.champion_match?.bbox)}
          {#if resolution}
            <details
              class="rounded-lg border border-[var(--border-default)] bg-[var(--surface-panel-muted)]"
              open={needsReview(row.row_id)}
            >
              <summary
                class="cursor-pointer px-4 py-3 text-sm font-semibold text-[var(--text-default)]"
              >
                {row.row_id} · {resolution.displayName || 'Unresolved name'} ·
                {resolution.champion || 'Champion review'}
              </summary>
              <div
                class="grid gap-4 border-t border-[var(--border-default)] px-4 py-4 md:grid-cols-2 xl:grid-cols-4"
              >
                <label class="space-y-1 text-xs text-[var(--text-muted)]">
                  Display name
                  <input
                    class="ui-input w-full"
                    value={resolution.displayName}
                    aria-describedby={`${row.row_id}-ocr`}
                    oninput={(event) =>
                      dispatch('setName', {
                        rowId: row.row_id,
                        value: event.currentTarget.value,
                      })}
                  />
                  <span id={`${row.row_id}-ocr`} class="block">
                    OCR: {row.observed_name.raw || 'empty'} · confidence
                    {row.observed_name.confidence ?? 'unknown'}
                  </span>
                  {#if row.observed_name.status !== 'accepted'}
                    <span class="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        checked={resolution.nameConfirmed}
                        onchange={(event) =>
                          dispatch('confirmName', {
                            rowId: row.row_id,
                            confirmed: event.currentTarget.checked,
                          })}
                      />
                      Confirm this name
                    </span>
                  {/if}
                </label>

                <label class="space-y-1 text-xs text-[var(--text-muted)]">
                  Collection identity
                  <select
                    class="ui-input w-full"
                    value={resolution.selectedPuuid ?? ''}
                    onchange={(event) =>
                      dispatch('setIdentity', {
                        rowId: row.row_id,
                        puuid: event.currentTarget.value || null,
                      })}
                  >
                    <option value="">Unlinked</option>
                    {#each options as option (option.puuid)}
                      <option value={option.puuid}>
                        {option.riotId} · {option.platformId}
                      </option>
                    {/each}
                  </select>
                  <span class="block">
                    Resolver: {enrichment?.status ?? 'missing'}
                    {enrichment?.candidates?.length
                      ? ` · ${enrichment.candidates.map((item: ParserIdentityOption) => item.riotId).join(', ')}`
                      : ''}
                  </span>
                </label>

                <label class="space-y-1 text-xs text-[var(--text-muted)]">
                  Champion
                  <input
                    class="ui-input w-full"
                    list={`${row.row_id}-champions`}
                    value={resolution.champion ?? ''}
                    oninput={(event) =>
                      dispatch('setChampion', {
                        rowId: row.row_id,
                        champion: event.currentTarget.value || null,
                      })}
                  />
                  <datalist id={`${row.row_id}-champions`}>
                    {#each [...new Set( [...championCandidates(row.row_id), ...props.championOptions], )] as champion}
                      <option value={champion}></option>
                    {/each}
                  </datalist>
                  <span class="block">
                    Vision: {String(row.champion_match?.status ?? 'missing')}
                  </span>
                </label>

                <label class="space-y-1 text-xs text-[var(--text-muted)]">
                  Physical placement
                  <select
                    class="ui-input w-full"
                    value={`${resolution.placement.physicalTeam}:${resolution.placement.slot}`}
                    onchange={(event) => {
                      const [team, slot] = event.currentTarget.value.split(':');
                      dispatch('movePlacement', {
                        rowId: row.row_id,
                        physicalTeam: team as PhysicalTeam,
                        slot: Number(slot),
                      });
                    }}
                  >
                    {#each ['team1', 'team2'] as team}
                      {#each Array.from({ length: 5 }, (_, slot) => slot) as slot}
                        <option value={`${team}:${slot}`}>
                          {team === 'team1' ? 'Team 1' : 'Team 2'} · slot
                          {slot + 1}
                        </option>
                      {/each}
                    {/each}
                  </select>
                  <a
                    class="inline-block text-[var(--accent-primary)] underline"
                    href={scoreboardUrl}
                    target="_blank"
                    rel="noreferrer">View retained scoreboard evidence</a
                  >
                </label>

                {#if nameBox || championBox}
                  <div class="space-y-2 md:col-span-2 xl:col-span-4">
                    <p class="text-xs font-semibold text-[var(--text-muted)]">
                      Source crops
                    </p>
                    <div class="flex flex-wrap gap-3">
                      {#each [{ kind: 'name', label: 'OCR name', box: nameBox }, { kind: 'champion', label: 'Champion portrait', box: championBox }] as evidence}
                        {#if evidence.box}
                          {@const [top, left, bottom, right] = evidence.box}
                          <figure class="space-y-1">
                            <figcaption
                              class="text-xs text-[var(--text-muted)]"
                            >
                              {evidence.label}
                            </figcaption>
                            <div
                              class="max-w-full overflow-auto rounded border border-[var(--border-default)]"
                            >
                              <div
                                data-evidence-crop={evidence.kind}
                                class="relative overflow-hidden bg-black"
                                style={`width:${right - left}px;height:${bottom - top}px`}
                              >
                                <img
                                  src={scoreboardUrl}
                                  alt={`${evidence.label} evidence for ${row.row_id}`}
                                  loading="lazy"
                                  class="absolute max-w-none"
                                  style={`left:${-left}px;top:${-top}px`}
                                />
                              </div>
                            </div>
                          </figure>
                        {/if}
                      {/each}
                    </div>
                  </div>
                {/if}
              </div>
            </details>
          {/if}
        {/each}
      </div>
    </section>
  {/each}
</Panel>
