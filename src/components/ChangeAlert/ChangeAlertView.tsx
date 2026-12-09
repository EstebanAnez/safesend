'use client';

import { Banner } from '@coinbase/cds-web/banner';
import { Button } from '@coinbase/cds-web/buttons';
import { VStack } from '@coinbase/cds-web/layout';
import { Spinner } from '@coinbase/cds-web/loaders';
import { Text } from '@coinbase/cds-web/typography';
import { useChangeAlert } from '@/hooks/useChangeAlert';
import type { AlertViewJson } from '@/hooks/useChangeAlert';
import { formatTime } from '@/lib/format';
import { BrandName } from '@/components/Logo/Logo';

/**
 * The payee's "Was this you?" page (D35). Opened from a message sent to the
 * contact the payer already had, so a thief holding the payee's wallet can't
 * intercept it. "This wasn't me" freezes payouts until the payer calls them.
 */
export function ChangeAlertView({ token }: { token: string }) {
  const { state, answer, sending, answerError } = useChangeAlert(token);

  if (state.status === 'loading') return <Spinner size={3} accessibilityLabel="Loading" />;
  if (state.status === 'error') {
    return (
      <Text as="p" font="body" role="alert">
        {state.error.message}
      </Text>
    );
  }
  if (state.status !== 'success') return null;
  const a = state.data;

  return (
    <VStack gap={3}>
      <VStack gap={1}>
        <Text as="p" font="label1" color="fgMuted">
          From {a.org.name}, via <BrandName /> Payee Check
        </Text>
        <Text as="h1" font="title2">
          Was this you, {a.payee.name}?
        </Text>
        <Text as="p" font="body">
          {describe(a)} If you didn’t ask for this, someone may be trying to redirect your payments.
        </Text>
      </VStack>

      <VStack gap={1} padding={2} bordered borderRadius={300}>
        <Text as="p" font="label2" color="fgMuted">
          Current payout wallet
        </Text>
        <Text as="p" font="body" mono>
          {a.fromAddress ? grouped(a.fromAddress) : 'None yet'}
        </Text>
        <Text as="p" font="label2" color="fgMuted">
          New payout wallet
        </Text>
        <Text as="p" font="body" mono>
          {grouped(a.toAddress)}
        </Text>
        <Text as="p" font="label2" color="fgMuted">
          {formatTime(a.createdAt)}
        </Text>
      </VStack>

      <div aria-live="polite">
        {a.state === 'open' && (
          <VStack gap={1}>
            <Button
              block
              variant="negative"
              onClick={() => void answer('not-me')}
              loading={sending}
            >
              No, this wasn’t me
            </Button>
            <Button block variant="secondary" onClick={() => void answer('me')} disabled={sending}>
              Yes, that was me
            </Button>
            {answerError && (
              <Text as="p" font="label2" color="fgNegative" role="alert">
                {answerError}
              </Text>
            )}
          </VStack>
        )}
        {a.state === 'answered' && a.answer === 'not-me' && (
          <Banner
            variant="error"
            startIcon="error"
            startIconAccessibilityLabel="Reported"
            styleVariant="contextual"
            title={
              <Text as="p" font="label1">
                Reported. Your payouts are frozen.
              </Text>
            }
          >
            <Text as="p" font="label2">
              {a.org.name} won’t pay any wallet for you until they’ve spoken to you on a number they
              already have. Any change still waiting was cancelled. If your wallet or phone was
              taken, secure them now.
            </Text>
          </Banner>
        )}
        {a.state === 'answered' && a.answer === 'me' && (
          <Text as="p" font="headline">
            Thanks, confirmed. Nothing else to do.
          </Text>
        )}
        {a.state === 'expired' && (
          <Text as="p" font="body">
            This link has expired. If something is wrong, contact {a.org.name} directly.
          </Text>
        )}
      </div>
    </VStack>
  );
}

function describe(a: AlertViewJson): string {
  return a.kind === 'change-approved'
    ? `Your current wallet just approved moving your payouts from ${a.org.name} to a new wallet.`
    : `${a.org.name} just changed your payout wallet by hand, after being told you lost access to the old one.`;
}

/** The full address in groups of 4, so it wraps on a phone and is easier to compare. */
function grouped(address: string): string {
  return `0x ${(address.slice(2).match(/.{1,4}/g) ?? []).join(' ')}`;
}
