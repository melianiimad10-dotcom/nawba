import { hiddenInGuide } from './index';

/** "/cameras/register" -> "/cameras". */
function rootOf(href: string): string {
  const first = href.split('/').filter((part) => part.length > 0)[0];
  return first === undefined ? '/' : `/${first}`;
}

/**
 * Whether the guide may show an "Open" button for a feature.
 * A route is reachable when it is listed itself, or when its whole section
 * (the root path) is listed. A child route alone never opens its parent or
 * its sibling pages.
 */
export function canOpenFeature(
  feature: { href: string | null; roles: readonly string[] },
  roles: readonly string[],
  reachable: readonly string[],
  unused: readonly string[],
): boolean {
  const { href } = feature;
  if (href === null) return false;
  if (!feature.roles.some((role) => roles.includes(role))) return false;
  if (hiddenInGuide(href, unused)) return false;
  return reachable.includes(href) || reachable.includes(rootOf(href));
}
