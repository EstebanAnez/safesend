'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Banner } from '@coinbase/cds-web/banner';
import { Button } from '@coinbase/cds-web/buttons';
import { TextInput } from '@coinbase/cds-web/controls';
import { VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import { FOCUS_ON_SHOW } from '@/components/a11y/focus';

interface Props {
  payeeName: string;
  onSubmit: (body: { by: string; note: string }) => Promise<string | null>;
  onCancel: () => void;
}

/** Unfreeze a payee who reported a change as "not me" (D35). Logged with who and how. */
export function UnfreezeForm({ payeeName, onSubmit, onCancel }: Props) {
  const [note, setNote] = useState('');
  const [by, setBy] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(await onSubmit({ by, note }));
    setBusy(false);
  };

  return (
    <VStack as="form" gap={2} onSubmit={submit} aria-labelledby="unfreeze-heading" noValidate>
      <Text as="h3" font="title3" id="unfreeze-heading" {...FOCUS_ON_SHOW}>
        Unfreeze {payeeName}
      </Text>
      <Banner
        variant="warning"
        startIcon="warning"
        startIconAccessibilityLabel="Check first"
        styleVariant="contextual"
        title={
          <Text as="p" font="label1">
            {payeeName} said an address change wasn’t them
          </Text>
        }
      >
        <Text as="p" font="label2">
          Call them on a number you already had before any of this, never one from a recent email.
          Check their verified wallet is still theirs. If it isn’t, use “Lost wallet” afterwards.
          Unfreezing is logged with your name and note.
        </Text>
      </Banner>
      <TextInput
        label="How you confirmed it"
        placeholder="Called +591 2 000 0000 (number on file) on Dec 9; wallet is still theirs"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        autoComplete="off"
      />
      <TextInput
        label="Your name"
        value={by}
        onChange={(e) => setBy(e.target.value)}
        autoComplete="name"
      />
      {error && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          {error}
        </Text>
      )}
      <VStack gap={1}>
        <Button type="submit" block loading={busy}>
          Unfreeze payouts
        </Button>
        <Button block variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </VStack>
    </VStack>
  );
}
