'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { TextInput } from '@coinbase/cds-web/controls';
import { VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';

interface Props {
  onAdd: (name: string, expectedAddress: string) => Promise<string | null>;
}

/** Adds a payee and creates their verification link. Returns an error message or null. */
export function AddPayeeForm({ onAdd }: Props) {
  const [name, setName] = useState('');
  const [expected, setExpected] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const problem = await onAdd(name, expected);
    setBusy(false);
    setError(problem);
    if (!problem) {
      setName('');
      setExpected('');
    }
  };

  return (
    <VStack as="form" gap={2} onSubmit={submit} aria-labelledby="add-payee-heading" noValidate>
      <Text as="h3" font="title3" id="add-payee-heading">
        Add a payee
      </Text>
      <TextInput
        label="Payee name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoComplete="off"
      />
      <TextInput
        label="Expected address (optional)"
        placeholder="0x…"
        value={expected}
        onChange={(e) => setExpected(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        helperText="If you know it, only this wallet can complete the verification."
      />
      {error && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          {error}
        </Text>
      )}
      <Button type="submit" block loading={busy}>
        Add payee and create link
      </Button>
    </VStack>
  );
}
