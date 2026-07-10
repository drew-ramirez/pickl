import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Pagination from './Pagination.svelte';

const hrefFor = (page: number) => `?page=${page}`;

describe('Pagination', () => {
  it('does not render navigation when there is only one page', async () => {
    const screen = await render(Pagination, {
      props: { page: 1, totalPages: 1, hrefFor },
    });

    expect(screen.container.querySelector('nav')).toBeNull();
  });

  it('renders page links and disables previous navigation on the first page', async () => {
    const screen = await render(Pagination, {
      props: { page: 1, totalPages: 3, hrefFor },
    });

    const links = [
      ...screen.container.querySelectorAll<HTMLAnchorElement>('a'),
    ];
    const currentLinks = links.filter(
      (link) => link.getAttribute('aria-current') === 'page',
    );

    expect(links).toHaveLength(5);
    expect(links[0]?.getAttribute('href')).toBe('?page=1');
    expect(links[0]?.getAttribute('aria-disabled')).toBe('true');
    expect(links[0]?.getAttribute('tabindex')).toBe('-1');
    expect(links.at(-1)?.getAttribute('href')).toBe('?page=2');
    expect(links.at(-1)?.getAttribute('aria-disabled')).toBe('false');
    expect(currentLinks).toHaveLength(1);
    expect(currentLinks[0]?.textContent?.trim()).toBe('1');
    expect(
      links.every((link) => link.classList.contains('ui-button--secondary')),
    ).toBe(true);
  });

  it('disables next navigation on the last page', async () => {
    const screen = await render(Pagination, {
      props: { page: 3, totalPages: 3, hrefFor },
    });

    const links = screen.container.querySelectorAll<HTMLAnchorElement>('a');
    const nextLink = links.item(links.length - 1);

    expect(nextLink.getAttribute('href')).toBe('?page=3');
    expect(nextLink.getAttribute('aria-disabled')).toBe('true');
    expect(nextLink.getAttribute('tabindex')).toBe('-1');
  });
});
