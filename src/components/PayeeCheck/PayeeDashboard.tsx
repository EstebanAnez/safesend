'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityAnnouncer } from '@coinbase/cds-web/AccessibilityAnnouncer';
import { Banner } from '@coinbase/cds-web/banner';
import { Box, Grid, HStack, VStack } from '@coinbase/cds-web/layout';
import { Spinner } from '@coinbase/cds-web/loaders';
import { Tag } from '@coinbase/cds-web/tag';
import { Text } from '@coinbase/cds-web/typography';
import { usePayeeAdmin } from '@/hooks/usePayeeAdmin';
import { usePayeeOrg } from '@/hooks/usePayeeOrg';
import type { PayeeView } from '@/payee/views';
import { focusWhenShown } from '@/components/a11y/focus';
import { AddPayeeForm } from './AddPayeeForm';
import { InviteCard } from './InviteCard';
import { PayeeList } from './PayeeList';
import { PresenterBar } from './PresenterBar';

/** The payer's view of Payee Check (D25): payees, links, live verification. */
export function PayeeDashboard() {
  const admin = usePayeeAdmin();
  const [active, setActive] = useState<{ payeeId: string; name: string; token: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [justVerified, setJustVerified] = useState<ReadonlySet<string>>(new Set());
  const inviteRef = useRef<HTMLDivElement>(null);

  // Poll only while the payee we just invited hasn't signed (and only in a visible tab).
  const [watching, setWatching] = useState(false);
  const { state, refresh } = usePayeeOrg({ watch: watching });

  const activePayee = useMemo(
    () =>
      state.status === 'success' && active
        ? state.data.payees.find((p) => p.id === active.payeeId)
        : undefined,
    [state, active],
  );
  const activeVerified = activePayee?.status === 'verified';

  useEffect(() => {
    if (!active || !activeVerified || !watching) return;
    setWatching(false);
    setJustVerified((prev) => new Set(prev).add(active.payeeId));
    setAnnouncement(`${active.name} verified their wallet.`);
  }, [active, activeVerified, watching]);

  const showInvite = useCallback((payeeId: string, name: string, token: string) => {
    setActive({ payeeId, name, token });
    setWatching(true);
    requestAnimationFrame(() => focusWhenShown(inviteRef.current));
  }, []);

  const addPayee = useCallback(
    async (name: string, expected: string) => {
      const r = await admin.createPayee(name, expected);
      if (!r.ok) return r.message;
      await refresh();
      showInvite(r.value.payee.id, r.value.payee.name, r.value.token);
      setAnnouncement(`${r.value.payee.name} added. Verification link ready.`);
      return null;
    },
    [admin, refresh, showInvite],
  );

  const newLink = useCallback(
    async (p: PayeeView) => {
      const r = await admin.newLink(p.id);
      if (!r.ok) return setError(r.message);
      setError(null);
      showInvite(p.id, p.name, r.value.token);
    },
    [admin, showInvite],
  );

  const reset = useCallback(async () => {
    const r = await admin.reset();
    if (!r.ok) return r.message;
    setActive(null);
    setWatching(false);
    setJustVerified(new Set());
    await refresh();
    return null;
  }, [admin, refresh]);

  const url =
    active && typeof window !== 'undefined'
      ? `${window.location.origin}/business/verify/${encodeURIComponent(active.token)}`
      : '';

  return (
    <VStack gap={4}>
      <AccessibilityAnnouncer message={announcement} />
      <VStack gap={1}>
        <HStack gap={1} alignItems="center" flexWrap="wrap">
          <Tag colorScheme="blue">Payee Check</Tag>
          <Tag colorScheme="gray">Demo organization (fictional)</Tag>
        </HStack>
        <Text as="h1" font="title2">
          {state.status === 'success' ? state.data.org.name : 'Payees'}
        </Text>
        <Text as="p" font="body" color="fgMuted">
          Each payee proves they control their wallet by signing a free message from it. A name
          never makes an address trusted on its own; only that signature does.
        </Text>
      </VStack>

      <PresenterBar passcode={admin.passcode} onPasscode={admin.setPasscode} onReset={reset} />

      <Grid
        templateColumns="repeat(auto-fit, minmax(min(100%, 380px), 1fr))"
        gap={4}
        alignItems="start"
      >
        <VStack gap={2} as="section" aria-labelledby="payees-heading">
          <Text as="h2" font="title3" id="payees-heading">
            Payees
          </Text>
          {error && (
            <Text as="p" font="label2" color="fgNegative" role="alert">
              {error}
            </Text>
          )}
          {state.status === 'loading' && <Spinner size={2} accessibilityLabel="Loading payees" />}
          {state.status === 'error' && (
            <Banner
              variant="error"
              startIcon="error"
              startIconAccessibilityLabel="Error"
              styleVariant="contextual"
              title={
                <Text as="p" font="label1">
                  Could not load payees
                </Text>
              }
            >
              <Text as="p" font="label2">
                {state.error.message}
              </Text>
            </Banner>
          )}
          {state.status === 'success' && (
            <PayeeList payees={state.data.payees} highlight={justVerified} onNewLink={newLink} />
          )}
        </VStack>

        <VStack gap={3}>
          {active && (
            <Box ref={inviteRef}>
              <InviteCard payeeName={active.name} url={url} verified={activeVerified} />
            </Box>
          )}
          <AddPayeeForm onAdd={addPayee} />
        </VStack>
      </Grid>
    </VStack>
  );
}
