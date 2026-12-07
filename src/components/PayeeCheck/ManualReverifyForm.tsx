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
  onSubmit: (body: { newAddress: string; note: string; by: string }) => Promise<string | null>;
  onCancel: () => void;
}

/** Lost key: the payer re-verifies out of band. Weaker than a signature; always logged (D26). */
export function ManualReverifyForm({ payeeName, onSubmit, onCancel }: Props) {
  const [newAddress, setNewAddress] = useState('');
  const [note, setNote] = useState('');
  const [by, setBy] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(await onSubmit({ newAddress, note, by }));
    setBusy(false);
  };

  return (
    <VStack as="form" gap={2} onSubmit={submit} aria-labelledby="manual-heading" noValidate>
      <Text as="h3" font="title3" id="manual-heading" {...FOCUS_ON_SHOW}>
        {payeeName} lost their wallet
      </Text>
      <Banner
        variant="warning"
        startIcon="warning"
        startIconAccessibilityLabel="Weaker"
        styleVariant="contextual"
        title={
          <Text as="p" font="label1">
            Weaker than a signature
          </Text>
        }
      >
        <Text as="p" font="label2">
          Use this only if {payeeName} can’t sign from their verified wallet. Confirm the new
          address with them through a channel you already trust, like a phone number on file, never
          one given in the same email. The payee will be marked “verified manually (weaker)” and
          this is logged with your name and note.
        </Text>
      </Banner>
      <TextInput
        label="New wallet address"
        placeholder="0x…"
        value={newAddress}
        onChange={(e) => setNewAddress(e.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
      <TextInput
        label="How you confirmed it"
        placeholder="Called +1 555 0100 (number on file) on Dec 9; they read the address back"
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
          Re-verify manually
        </Button>
        <Button block variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </VStack>
    </VStack>
  );
}
