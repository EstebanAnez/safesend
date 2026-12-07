import { randomUUID } from 'node:crypto';
import type { AuditEvent } from '@/payee/types';
import { ENGINE_VERSION } from '@/risk/version';
import type { PayeeStore } from './store/types';

export async function audit(
  store: PayeeStore,
  event: Omit<AuditEvent, 'id' | 'at' | 'engineVersion'> & { at?: number },
): Promise<AuditEvent> {
  const full: AuditEvent = {
    ...event,
    id: randomUUID(),
    at: event.at ?? Math.floor(Date.now() / 1000),
    engineVersion: ENGINE_VERSION,
  };
  await store.appendAudit(full);
  return full;
}
