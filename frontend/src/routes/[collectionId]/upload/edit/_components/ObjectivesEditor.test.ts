import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ObjectivesEditor from './ObjectivesEditor.svelte';

const objectives = {
  blue: {
    towers: '1',
    inhibitors: '0',
    barons: '0',
    dragons: '2',
    heralds: '0',
    grubs: '3',
  },
  red: {
    towers: '4',
    inhibitors: '1',
    barons: '1',
    dragons: '0',
    heralds: '0',
    grubs: '0',
  },
};

describe('ObjectivesEditor', () => {
  it('renders both sides and emits objective edits', async () => {
    const onChange = vi.fn();
    const screen = await render(ObjectivesEditor, {
      props: {
        objectives,
        onChange,
      },
    });

    await expect.element(screen.getByText('Objectives')).toBeVisible();
    await expect.element(screen.getByText('Blue Side')).toBeVisible();
    await expect.element(screen.getByText('Red Side')).toBeVisible();

    const inputs = document.querySelectorAll<HTMLInputElement>(
      'input[type="number"]',
    );
    expect(inputs).toHaveLength(12);
    inputs[0].value = '9';
    inputs[0].dispatchEvent(new Event('input', { bubbles: true }));

    expect(onChange).toHaveBeenCalledWith('blue', 'towers', '9');
  });
});
