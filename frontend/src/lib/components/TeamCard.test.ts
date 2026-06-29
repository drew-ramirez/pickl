import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { sampleDraftTeam } from '$lib/testing/fixtures/esports';
import TeamCard from './TeamCard.svelte';

describe('TeamCard', () => {
	it('renders assigned players and empty slots', async () => {
		const screen = await render(TeamCard, {
			props: {
				team: sampleDraftTeam,
				readOnly: true,
				assign: vi.fn(),
				compact: false
			}
		});

		await expect.element(screen.getByText('AstraMid')).toBeVisible();
		await expect.element(screen.getByText('RiverPath')).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Bot slot empty' })).toBeVisible();
	});
});
