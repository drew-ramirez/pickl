import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TabNav from './TabNav.svelte';

describe('TabNav', () => {
	it('marks the active link as the current page', async () => {
		const screen = await render(TabNav, {
			props: {
				items: [
					{ label: 'Overview', href: '#overview', active: true },
					{ label: 'Players', href: '#players' }
				]
			}
		});

		await expect
			.element(screen.getByRole('link', { name: 'Overview' }))
			.toHaveAttribute('aria-current', 'page');
		await expect.element(screen.getByRole('link', { name: 'Players' })).toBeVisible();
	});
});
