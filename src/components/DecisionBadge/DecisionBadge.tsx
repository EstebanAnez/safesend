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

/**
 * A decision as VOICE.md names it: its own icon, label and status color
 * (--ss-allow, --ss-warn (HOLD and WARN), --ss-block through the CDS theme), never the brand
 * teal. The label carries the meaning; the icon is decorative and color is never
 * the only signal.
 */
export function DecisionBadge({ decision, count }: { decision: DecisionKind; count?: number }) {
  const s = STYLE[decision];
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
        {count === undefined
          ? DECISION_LABEL[decision].label
          : `${count} ${DECISION_LABEL[decision].label}`}
      </Text>
    </HStack>
  );
}
