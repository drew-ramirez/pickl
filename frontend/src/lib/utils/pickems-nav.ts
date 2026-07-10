type NavRoute = { label: string; segment: string };
export type PickemsNavLink = { label: string; href: string; active: boolean };

export const pickemsNavRoutes: NavRoute[] = [
  { label: 'Crystal Ball', segment: 'crystalball' },
  { label: 'Live Results', segment: 'status' },
  { label: 'Knockouts', segment: 'knockouts' },
  { label: 'Leaderboard', segment: 'leaderboard' },
];

const pickemsNavSegments = pickemsNavRoutes.map((route) => route.segment);

const buildNavBasePath = (path: string): string => {
  for (const seg of pickemsNavSegments) {
    const suffix = `/${seg}`;
    if (path.endsWith(suffix)) {
      return path.slice(0, -suffix.length);
    }
  }
  return path.replace(/\/$/, '');
};

export const buildPickemsNavLinks = (
  pathname: string,
  search: string,
): PickemsNavLink[] => {
  const navBasePath = buildNavBasePath(pathname);
  const suffix = search ?? '';

  return pickemsNavRoutes.map((route) => ({
    label: route.label,
    href: `${navBasePath}/${route.segment}${suffix}`,
    active:
      pathname.endsWith(`/${route.segment}`) ||
      (!pickemsNavSegments.some((seg) => pathname.endsWith(`/${seg}`)) &&
        route.segment === 'crystalball'),
  }));
};
