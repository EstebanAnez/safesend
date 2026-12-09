'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AccessibilityAnnouncer } from '@coinbase/cds-web/AccessibilityAnnouncer';
import { Banner } from '@coinbase/cds-web/banner';
import { Button } from '@coinbase/cds-web/buttons';
import { Box, Grid, HStack, VStack } from '@coinbase/cds-web/layout';
import { Spinner } from '@coinbase/cds-web/loaders';
import { Tag } from '@coinbase/cds-web/tag';
import { Text } from '@coinbase/cds-web/typography';
import type { Address } from 'viem';
import { usePayeeAdmin } from '@/hooks/usePayeeAdmin';
import { usePayeeOrg } from '@/hooks/usePayeeOrg';
import type { PayeeView } from '@/payee/views';
import { focusWhenShown } from '@/components/a11y/focus';
import { AddPayeeForm } from './AddPayeeForm';
import { AlertOutbox } from './AlertOutbox';
import { InviteCard } from './InviteCard';
import { ManualReverifyForm } from './ManualReverifyForm';
import { EmptyState, LoadingState } from '@/components/EmptyState/EmptyState';
import { PayeeList } from './PayeeList';
import { PresenterBar } from './PresenterBar';
import { UnfreezeForm } from './UnfreezeForm';
import { WalletUnavailable } from './WalletUnavailable';

/** The wallet SDK loads only when the payer publishes a stamp (like PayWallet on payouts). */
const PublishWallet = dynamic(
  () => import('./PublishWallet').catch(() => ({ default: WalletUnavailable })),
  {
    ssr: false,
    loading: () => <Spinner size={3} accessibilityLabel="Loading the wallet" />,
  },
);

/** What the right-hand panel is doing for one payee. */
type Task =
  | { kind: 'verify'; payeeId: string; name: string; token: string }
  /** `from` is the verified address when the change started: done once it has moved. */
  | { kind: 'change'; payeeId: string; name: string; token: string; from: Address | null }
  | { kind: 'manual'; payeeId: string; name: string }
  /** "Was this you?" messages (D35). */
  | { kind: 'alerts'; payeeId: string; name: string }
  | { kind: 'unfreeze'; payeeId: string; name: string }
  /** Publish a verification onchain from the payer wallet (D34). */
  | { kind: 'publish'; payeeId: string; name: string; address: Address }
  /** Revoke the stamp of an address the payee no longer uses. */
  | { kind: 'revoke'; payeeId: string; name: string; address: Address; uid: string };

type Progress = 'waiting' | 'approved-by-old-key' | 'done';

function progressOf(task: Task, payee: PayeeView | undefined): Progress {
  if (
    !payee ||
    task.kind === 'manual' ||
    task.kind === 'alerts' ||
    task.kind === 'unfreeze' ||
    task.kind === 'publish' ||
    task.kind === 'revoke'
  )
    return 'waiting';
  if (task.kind === 'verify') return payee.status === 'verified' ? 'done' : 'waiting';
  if (payee.status === 'change-pending') return 'approved-by-old-key';
  const moved = payee.status === 'verified' && payee.verifiedAddress !== task.from;
  return moved && payee.method === 'signature' ? 'done' : 'waiting';
}

/** The payer's view of Payee Check (D25–D27): payees, links, live verification and changes. */
export function PayeeDashboard() {
  const admin = usePayeeAdmin();
  const [task, setTask] = useState<Task | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [justVerified, setJustVerified] = useState<ReadonlySet<string>>(new Set());
  const panelRef = useRef<HTMLDivElement>(null);

  // Poll only while a link we just created is waiting for the payee (and the tab is visible).
  const [watching, setWatching] = useState(false);
  const { state, refresh, stale, timedOut, resume } = usePayeeOrg({ watch: watching });

  const taskPayee = useMemo(
    () =>
      state.status === 'success' && task
        ? state.data.payees.find((p) => p.id === task.payeeId)
        : undefined,
    [state, task],
  );
  const progress: Progress = task ? progressOf(task, taskPayee) : 'waiting';

  const lastProgress = useRef<Progress>('waiting');
  useEffect(() => {
    if (!task || progress === lastProgress.current) return;
    lastProgress.current = progress;
    if (progress === 'approved-by-old-key') {
      setAnnouncement(
        `${task.name} approved the change from their verified wallet. Waiting for the new wallet.`,
      );
    }
    if (progress === 'done') {
      setWatching(false);
      setJustVerified((prev) => new Set(prev).add(task.payeeId));
      setAnnouncement(
        task.kind === 'change'
          ? `${task.name} moved to a new address, approved by both wallets.`
          : `${task.name} verified their wallet.`,
      );
    }
  }, [task, progress]);

  const startTask = useCallback((next: Task) => {
    lastProgress.current = 'waiting';
    setTask(next);
    // Polling picks up a payee's answer too, so keep it on while their messages are open.
    setWatching(next.kind === 'verify' || next.kind === 'change' || next.kind === 'alerts');
    setError(null);
    requestAnimationFrame(() => focusWhenShown(panelRef.current));
  }, []);

  const addPayee = useCallback(
    async (name: string, expected: string) => {
      const r = await admin.createPayee(name, expected);
      if (!r.ok) return r.message;
      await refresh();
      startTask({
        kind: 'verify',
        payeeId: r.value.payee.id,
        name: r.value.payee.name,
        token: r.value.token,
      });
      setAnnouncement(`${r.value.payee.name} added. Verification link ready.`);
      return null;
    },
    [admin, refresh, startTask],
  );

  const newLink = useCallback(
    async (p: PayeeView) => {
      const r = await admin.newLink(p.id);
      if (!r.ok) return setError(r.message);
      startTask({ kind: 'verify', payeeId: p.id, name: p.name, token: r.value.token });
    },
    [admin, startTask],
  );

  const changeLink = useCallback(
    async (p: PayeeView) => {
      const r = await admin.changeLink(p.id);
      if (!r.ok) return setError(r.message);
      startTask({
        kind: 'change',
        payeeId: p.id,
        name: p.name,
        token: r.value.token,
        from: p.verifiedAddress,
      });
    },
    [admin, startTask],
  );

  const lostKey = useCallback(
    (p: PayeeView) => startTask({ kind: 'manual', payeeId: p.id, name: p.name }),
    [startTask],
  );

  const showAlerts = useCallback(
    (p: PayeeView) => startTask({ kind: 'alerts', payeeId: p.id, name: p.name }),
    [startTask],
  );
  const startUnfreeze = useCallback(
    (p: PayeeView) => startTask({ kind: 'unfreeze', payeeId: p.id, name: p.name }),
    [startTask],
  );
  const loadAlerts = useCallback(
    () =>
      task?.kind === 'alerts'
        ? admin.listAlerts(task.payeeId)
        : Promise.resolve({ ok: false as const, message: 'No payee selected.' }),
    [admin, task],
  );
  const submitUnfreeze = useCallback(
    async (body: { by: string; note: string }) => {
      if (task?.kind !== 'unfreeze') return null;
      const r = await admin.unfreeze(task.payeeId, body);
      if (!r.ok) return r.message;
      await refresh();
      setAnnouncement(`${task.name}'s payouts are unfrozen.`);
      setTask(null);
      return null;
    },
    [admin, refresh, task],
  );

  const publish = useCallback(
    (p: PayeeView) => {
      if (!p.verifiedAddress) return;
      startTask({ kind: 'publish', payeeId: p.id, name: p.name, address: p.verifiedAddress });
    },
    [startTask],
  );

  const revoke = useCallback(
    (p: PayeeView, stale: PayeeView['staleAttestations'][number]) =>
      startTask({
        kind: 'revoke',
        payeeId: p.id,
        name: p.name,
        address: stale.address,
        uid: stale.uid,
      }),
    [startTask],
  );

  const submitManual = useCallback(
    async (body: { newAddress: string; note: string; by: string }) => {
      if (task?.kind !== 'manual') return null;
      const r = await admin.manualReverify(task.payeeId, body);
      if (!r.ok) return r.message;
      await refresh();
      setJustVerified((prev) => new Set(prev).add(task.payeeId));
      setAnnouncement(`${task.name} re-verified manually. Marked as weaker than a signature.`);
      setTask(null);
      return null;
    },
    [admin, refresh, task],
  );

  const reset = useCallback(async () => {
    const r = await admin.reset();
    if (!r.ok) return r.message;
    setTask(null);
    setWatching(false);
    setJustVerified(new Set());
    await refresh();
    return null;
  }, [admin, refresh]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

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
          never makes an address trusted on its own; only that signature does. Changing a verified
          address needs both the old and the new wallet to sign.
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
          {state.status === 'loading' && (
            <LoadingState picture="confirmIDCard" label="Loading payees" />
          )}
          {state.status === 'success' && state.data.payees.length === 0 && (
            <EmptyState picture="confirmIDCard" title="No payees yet">
              Add your first payee and send them a link to verify their wallet.
            </EmptyState>
          )}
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
              <Button compact minHeight={44} variant="secondary" onClick={() => void refresh()}>
                Try again
              </Button>
            </Banner>
          )}
          {state.status === 'success' && stale && (
            <Text as="p" font="label2" role="status">
              The connection dropped. This is the last list that loaded.
            </Text>
          )}
          {state.status === 'success' && state.data.payees.length > 0 && (
            <PayeeList
              payees={state.data.payees}
              highlight={justVerified}
              onNewLink={newLink}
              onChange={changeLink}
              onLostKey={lostKey}
              onShowAlerts={showAlerts}
              onUnfreeze={startUnfreeze}
              onPublish={publish}
              onRevoke={revoke}
            />
          )}
        </VStack>

        <VStack gap={3}>
          {task && (
            <Box ref={panelRef}>
              {task.kind === 'alerts' ? (
                <AlertOutbox
                  key={task.payeeId}
                  payeeName={task.name}
                  origin={origin}
                  load={loadAlerts}
                  onClose={() => setTask(null)}
                />
              ) : task.kind === 'unfreeze' ? (
                <UnfreezeForm
                  payeeName={task.name}
                  onSubmit={submitUnfreeze}
                  onCancel={() => setTask(null)}
                />
              ) : task.kind === 'revoke' ? (
                state.status === 'success' && (
                  <PublishWallet
                    mode="revoke"
                    payeeName={task.name}
                    verifiedAddress={task.address}
                    payer={state.data.org.payerAddress}
                    plan={() => admin.revocationPlan(task.payeeId, task.uid)}
                    record={(txHash) => admin.recordRevocation(task.payeeId, task.uid, txHash)}
                    onDone={() => {
                      setTask(null);
                      setAnnouncement(`${task.name}'s old onchain stamp is revoked.`);
                      void refresh();
                    }}
                    onCancel={() => setTask(null)}
                  />
                )
              ) : task.kind === 'publish' ? (
                state.status === 'success' && (
                  <PublishWallet
                    mode="publish"
                    payeeName={task.name}
                    verifiedAddress={task.address}
                    payer={state.data.org.payerAddress}
                    plan={() => admin.attestationPlan(task.payeeId)}
                    record={(txHash) => admin.recordAttestation(task.payeeId, txHash)}
                    onDone={() => {
                      setTask(null);
                      setAnnouncement(`${task.name}'s verification is published onchain.`);
                      void refresh();
                    }}
                    onCancel={() => setTask(null)}
                  />
                )
              ) : task.kind === 'manual' ? (
                <ManualReverifyForm
                  payeeName={task.name}
                  onSubmit={submitManual}
                  onCancel={() => setTask(null)}
                />
              ) : (
                <VStack gap={1}>
                  <InviteCard {...cardCopy(task, progress, origin)} />
                  {timedOut && watching && (
                    <HStack gap={1} alignItems="center" flexWrap="wrap">
                      <Text as="p" font="label2" color="fgMuted" role="status">
                        Stopped checking after 10 minutes.
                      </Text>
                      <Button compact minHeight={44} variant="secondary" onClick={resume}>
                        Check again
                      </Button>
                    </HStack>
                  )}
                </VStack>
              )}
            </Box>
          )}
          <AddPayeeForm onAdd={addPayee} />
        </VStack>
      </Grid>
    </VStack>
  );
}

function cardCopy(
  task: Extract<Task, { kind: 'verify' | 'change' }>,
  progress: Progress,
  origin: string,
) {
  const path = task.kind === 'verify' ? 'verify' : 'change';
  const url = `${origin}/business/${path}/${encodeURIComponent(task.token)}`;
  const qrLabel = `QR code for ${task.name}'s ${task.kind === 'verify' ? 'verification' : 'address change'} link`;
  if (task.kind === 'verify') {
    return progress === 'done'
      ? {
          heading: `${task.name} is verified`,
          body: `${task.name} signed from their wallet. Payouts to that exact address can now be allowed.`,
          url,
          qrLabel,
          waiting: null,
        }
      : {
          heading: `Send this link to ${task.name}`,
          body: `${task.name} opens it on their phone, connects a wallet and signs a free message. No transaction, no fees. The link works once and expires in 7 days.`,
          url,
          qrLabel,
          waiting: `Waiting for ${task.name} to sign…`,
        };
  }
  if (progress === 'done') {
    return {
      heading: `${task.name} moved to a new address`,
      body: `Both the old and the new wallet signed. Payouts now go only to the new verified address.`,
      url,
      qrLabel,
      waiting: null,
    };
  }
  return {
    heading: `Send this change link to ${task.name}`,
    body: `${task.name} approves the new address from the wallet that is verified now, then verifies the new wallet. Until both sign, payouts only go to the current verified address. The link works once and expires in 24 hours.`,
    url,
    qrLabel,
    waiting:
      progress === 'approved-by-old-key'
        ? `Approved by the current wallet. Waiting for the new wallet to sign…`
        : `Waiting for ${task.name} to approve from their verified wallet…`,
  };
}
