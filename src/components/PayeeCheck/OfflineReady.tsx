'use client';

import { Button } from '@coinbase/cds-web/buttons';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import { useOfflineReady } from '@/hooks/useOfflineReady';
import type { OfflineState } from '@/hooks/useOfflineReady';

function statusText(state: OfflineState): string {
  switch (state.status) {
    case 'unsupported':
      return 'This browser can’t save pages for offline use.';
    case 'off':
      return 'Not saved on this device yet.';
    case 'saving':
      return 'Saving the stage pages…';
    case 'ready':
      return `Saved on this device${state.files ? ` (${state.files} files)` : ''}. Save again after every deployment.`;
    case 'failed':
      return 'That didn’t work. Check the connection and try again.';
  }
}

/** Saves the stage pages on the presenter's device, so a reload works with no Wi-Fi (D45). */
export function OfflineReady() {
  const { state, save, turnOff } = useOfflineReady();
  return (
    <VStack gap={1} as="section" aria-labelledby="offline-heading">
      <Text as="h2" font="headline" id="offline-heading">
        Bad Wi-Fi
      </Text>
      <Text as="p" font="body">
        Save the stage pages on this device, so they open with no connection. The paste check and
        the sample batch work offline. Verifying, paying and the audit log still need SafeSend’s
        server, and say so when they can’t reach it.
      </Text>
      <Text as="p" font="label2" role="status">
        {statusText(state)}
      </Text>
      {state.status !== 'unsupported' && (
        <HStack gap={1} flexWrap="wrap">
          <Button
            variant="secondary"
            loading={state.status === 'saving'}
            onClick={() => void save()}
          >
            {state.status === 'ready' ? 'Save again' : 'Save the stage pages'}
          </Button>
          {state.status === 'ready' && (
            <Button variant="secondary" onClick={() => void turnOff()}>
              Remove from this device
            </Button>
          )}
        </HStack>
      )}
    </VStack>
  );
}
