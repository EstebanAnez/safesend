import type { PayeeView } from '@/payee/views';

/** One honest label per payee state. Color is never the only signal: the text says it. */
export function statusLabel(p: PayeeView): {
  text: string;
  tone: 'green' | 'yellow' | 'gray' | 'blue';
} {
  if (p.status === 'unverified') return { text: 'Not verified', tone: 'gray' };
  if (p.status === 'change-pending') return { text: 'Address change pending', tone: 'blue' };
  if (p.method === 'manual') return { text: 'Verified manually (weaker)', tone: 'yellow' };
  if (p.method === 'seeded') return { text: 'Verified (seeded demo data)', tone: 'green' };
  return { text: 'Verified with signature', tone: 'green' };
}
