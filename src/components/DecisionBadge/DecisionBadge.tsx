import { Icon } from '@coinbase/cds-web/icons';
import { HStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import { DECISION_LABEL } from './decisionLabel';
import type { DecisionKind } from './decisionLabel';

const STYLE = {
  ALLOW: { icon: 'checkmark', fg: 'fgPositive', bg: 'bgPositiveWash' },
  HOLD: { icon: 'warning', fg: 'fgWarning', bg: 'bgWarningWash' },
  WARN: { icon: 'warning', fg: 'fgWarning', bg: 'bgWarningWash' },
  BLOCK: { icon: 'error', fg: 'fgNegative', bg: 'bgNegativeWash' },
} as const;

export type StatusTone = keyof typeof STYLE;

/**
 * A status in the decision colors (--ss-allow, --ss-warn, --ss-block through the
 * CDS theme), never the brand teal, with its own words. For states that aren't a
 * send decision (a scan finding, a frozen payee), so they don't borrow a
 * decision's label. The icon is decorative; the words carry the meaning.
 */
export function StatusBadge({ tone, label }: { tone: StatusTone; label: string }) {
  const s = STYLE[tone];
  return (
    <HStack
      as="span"
      display="inline-flex"
      alignItems="center"
      gap={0.5}
      paddingX={1}
      paddingY={0.25}
      borderRadius={200}
      background={s.bg}
      bordered
      borderColor={s.fg}
    >
      <Icon name={s.icon} size="xs" color={s.fg} aria-hidden />
      <Text as="span" font="label1" color={s.fg}>
        {label}
      </Text>
    </HStack>
  );
}

/**
 * A decision as VOICE.md names it: its own icon, label and status color. The
 * label carries the meaning; color is never the only signal.
 */
export function DecisionBadge({ decision, count }: { decision: DecisionKind; count?: number }) {
  const label = DECISION_LABEL[decision].label;
  return <StatusBadge tone={decision} label={count === undefined ? label : `${count} ${label}`} />;
}
