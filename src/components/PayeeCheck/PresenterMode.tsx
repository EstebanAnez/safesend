'use client';

import { useCallback, useEffect, useState } from 'react';
import { AccessibilityAnnouncer } from '@coinbase/cds-web/AccessibilityAnnouncer';
import { Button } from '@coinbase/cds-web/buttons';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Link, Text } from '@coinbase/cds-web/typography';
import {
  clampStep,
  formatClock,
  PRESENTER_PREP,
  PRESENTER_QA,
  PRESENTER_STEPS,
  PRESENTER_TARGET_SECONDS,
  rehearsalTxUrl,
  stepWindow,
} from '@/fixtures/presenterScript';
import { usePayeeAdmin } from '@/hooks/usePayeeAdmin';
import { OfflineReady } from './OfflineReady';
import { PresenterBar } from './PresenterBar';

/**
 * Presenter mode (D40): the stage demo's talk track, one step at a time, on the
 * presenter's screen while the demo runs in another tab or on the projector.
 * Arrow keys move between steps; a rehearsal timer compares against targets.
 */
export function PresenterMode() {
  const admin = usePayeeAdmin();
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const step = PRESENTER_STEPS[index] ?? PRESENTER_STEPS[0]!;
  const last = PRESENTER_STEPS.length - 1;
  const { start, end: targetSoFar } = stepWindow(index);

  const go = useCallback((to: number) => {
    const next = clampStep(to);
    setIndex(next);
    const s = PRESENTER_STEPS[next];
    if (s) setAnnouncement(`Step ${next + 1} of ${PRESENTER_STEPS.length}: ${s.title}`);
  }, []);

  // Arrow keys move between steps, except while typing (the passcode field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, index]);

  useEffect(() => {
    if (!running) return;
    const started = Date.now() - elapsed * 1000;
    const id = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 500);
    return () => window.clearInterval(id);
    // Restart the interval only when the timer starts or stops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const reset = useCallback(async () => {
    const r = await admin.reset();
    return r.ok ? null : r.message;
  }, [admin]);

  const behind = elapsed > targetSoFar;
  const rehearsalUrl = rehearsalTxUrl();

  return (
    <VStack gap={3}>
      <AccessibilityAnnouncer message={announcement} />
      <VStack gap={1}>
        <Text as="h1" font="title2">
          Presenter mode
        </Text>
        <Text as="p" font="body" color="fgMuted">
          The talk track for a live demo. Keep this on your screen and open each step’s page in
          another tab or on the projector. Use the arrow keys or the buttons to move between steps.
        </Text>
      </VStack>

      <PresenterBar passcode={admin.passcode} onPasscode={admin.setPasscode} onReset={reset} />

      <VStack gap={1} as="section" aria-labelledby="prep-heading">
        <Text as="h2" font="headline" id="prep-heading">
          Before you start
        </Text>
        <VStack as="ol" gap={0.5} paddingStart={3}>
          {PRESENTER_PREP.map((line) => (
            <Text as="li" font="body" key={line}>
              {line}
            </Text>
          ))}
        </VStack>
      </VStack>

      <OfflineReady />

      <VStack
        gap={1}
        padding={2}
        borderRadius={300}
        bordered
        as="section"
        aria-label="Rehearsal timer"
      >
        <HStack gap={2} alignItems="center" flexWrap="wrap">
          <Text as="p" font="title3" role="timer" aria-live="off">
            {formatClock(elapsed)}
          </Text>
          <Text as="p" font="label2" color={behind ? 'fgNegative' : 'fgMuted'}>
            {behind ? 'Behind' : 'On time'}: target {formatClock(targetSoFar)} by the end of this
            step, {formatClock(PRESENTER_TARGET_SECONDS)} in all.
          </Text>
        </HStack>
        <HStack gap={1} flexWrap="wrap">
          <Button compact minHeight={44} variant="secondary" onClick={() => setRunning((r) => !r)}>
            {running ? 'Pause timer' : elapsed > 0 ? 'Resume timer' : 'Start timer'}
          </Button>
          <Button
            compact
            minHeight={44}
            variant="secondary"
            onClick={() => {
              setRunning(false);
              setElapsed(0);
            }}
          >
            Reset timer
          </Button>
        </HStack>
      </VStack>

      <VStack
        as="section"
        gap={2}
        padding={3}
        borderRadius={400}
        background="bgAlternate"
        aria-labelledby="step-heading"
      >
        <Text as="p" font="label1" color="fgMuted">
          Step {index + 1} of {PRESENTER_STEPS.length} · {formatClock(start)} to{' '}
          {formatClock(targetSoFar)}
        </Text>
        <Text as="h2" font="title1" id="step-heading">
          {step.title}
        </Text>
        <Text as="p" font="body">
          <Link href={step.href} openInNewWindow>
            Open {step.href} in a new tab
          </Link>
        </Text>
        <VStack gap={1}>
          <Text as="h3" font="headline">
            Do
          </Text>
          <VStack as="ol" gap={0.5} paddingStart={3}>
            {step.doThis.map((d) => (
              <Text as="li" font="body" key={d}>
                {d}
              </Text>
            ))}
          </VStack>
        </VStack>
        <VStack gap={1}>
          <Text as="h3" font="headline">
            Say
          </Text>
          <VStack gap={1}>
            {step.say.map((line) => (
              <Text as="p" font="title3" key={line}>
                {line}
              </Text>
            ))}
          </VStack>
        </VStack>
        {step.fallback && (
          <VStack gap={1}>
            <Text as="h3" font="headline">
              If it fails
            </Text>
            {step.fallback.map((line) => (
              <Text as="p" font="body" key={line}>
                {line}
              </Text>
            ))}
          </VStack>
        )}
      </VStack>

      <HStack gap={1} justifyContent="space-between" flexWrap="wrap">
        <Button variant="secondary" disabled={index === 0} onClick={() => go(index - 1)}>
          Previous step
        </Button>
        <Button disabled={index === last} onClick={() => go(index + 1)}>
          Next step
        </Button>
      </HStack>

      <VStack as="nav" aria-label="All steps" gap={1}>
        <Text as="h2" font="headline">
          All steps
        </Text>
        <ol
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          {PRESENTER_STEPS.map((s, i) => (
            <li key={s.id}>
              <Button
                compact
                minHeight={44}
                variant={i === index ? 'primary' : 'secondary'}
                aria-current={i === index ? 'step' : undefined}
                onClick={() => go(i)}
              >
                {`${i + 1}. ${s.title}`}
              </Button>
            </li>
          ))}
        </ol>
      </VStack>

      <VStack as="section" gap={2} aria-labelledby="qa-heading">
        <Text as="h2" font="headline" id="qa-heading">
          Q&amp;A only
        </Text>
        <Text as="p" font="body" color="fgMuted">
          Not in the timed demo. Open one if someone asks, or if there’s time and the Wi-Fi is good.
        </Text>
        {PRESENTER_QA.map((q) => (
          <VStack key={q.id} gap={1} padding={2} bordered borderRadius={300}>
            <Text as="h3" font="headline">
              {q.title}
            </Text>
            <Text as="p" font="body">
              <Link href={q.href} openInNewWindow>
                Open {q.href} in a new tab
              </Link>
            </Text>
            {[...q.doThis, ...q.say, ...(q.fallback ?? [])].map((line) => (
              <Text as="p" font="body" key={line}>
                {line}
              </Text>
            ))}
            {q.id === 'pay' && (
              <Text as="p" font="body">
                {rehearsalUrl ? (
                  <Link href={rehearsalUrl} openInNewWindow>
                    Open the rehearsal payment on the explorer
                  </Link>
                ) : (
                  'No rehearsal payment is recorded yet. After the rehearsal run, set REHEARSAL_TX_HASH in src/fixtures/presenterScript.ts.'
                )}
              </Text>
            )}
          </VStack>
        ))}
      </VStack>
    </VStack>
  );
}
