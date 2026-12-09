/** The five main links, the same in the header and the phone menu. */
export const MAIN_LINKS = [
  { href: '/business/payouts', label: 'Payouts' },
  { href: '/business', label: 'Payees' },
  { href: '/business/audit', label: 'Audit' },
  { href: '/business/insights', label: 'Risk dashboard' },
  { href: '/demo', label: 'Demo' },
] as const;

/** Is `path` this link's page? The demo's scenario pages count as Demo. */
export function isCurrent(href: string, path: string | null): boolean {
  if (!path) return false;
  return path === href || (href === '/demo' && path.startsWith('/demo/'));
}
