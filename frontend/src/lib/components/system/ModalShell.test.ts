import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ModalShell from './ModalShell.svelte';

describe('ModalShell', () => {
	it('renders an open dialog and calls onClose from the close button', async () => {
		const onClose = vi.fn();
		const screen = await render(ModalShell, {
			props: {
				open: true,
				title: 'Confirm publish',
				description: 'Publishing locks the current bracket seed order.',
				onClose
			}
		});

		const dialog = screen.container.querySelector('[role="dialog"]');
		expect(dialog).toBeTruthy();
		expect(dialog?.textContent).toContain('Confirm publish');

		screen.container.querySelector<HTMLButtonElement>('button[aria-label="Close"]')?.click();
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});
