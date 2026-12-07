'use client';

import { useState } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { TextInput } from '@coinbase/cds-web/controls';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';

interface Props {
  passcode: string;
  onPasscode: (value: string) => void;
  onReset: () => Promise<string | null>;
}

/** Payer actions need the presenter passcode (checked on the server). */
export function PresenterBar({ passcode, onPasscode, onReset }: Props) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <VStack gap={1} padding={2} borderRadius={300} background="bgAlternate">
      <HStack gap={2} alignItems="flex-end" flexWrap="wrap">
        <VStack flexGrow={1} flexBasis={220}>
          <TextInput
            label="Presenter passcode"
            type="password"
            value={passcode}
            onChange={(e) => onPasscode(e.target.value)}
            autoComplete="off"
            helperText="Needed to add payees, create links and reset. Vendors never need it."
          />
        </VStack>
        <Button
          variant="secondary"
          onClick={async () => {
            const problem = await onReset();
            setMessage(problem ?? 'Demo reset to its starting payees.');
          }}
        >
          Reset demo
        </Button>
      </HStack>
      {message && (
        <Text as="p" font="label2" role="status">
          {message}
        </Text>
      )}
    </VStack>
  );
}
