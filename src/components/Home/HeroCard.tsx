'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import { DecisionBadge } from '@/components/DecisionBadge/DecisionBadge';
import { DECISION_KIND } from '@/components/PayeeCheck/decisionTag';
import { heroRows } from './demoCheck';

const ROWS = heroRows();

/** Three payouts, one per decision. Rows appear one by one, once; all at once with reduced motion. */
export function HeroCard() {
  const reduce = useReducedMotion();
  return (
    <VStack
      as="section"
      aria-labelledby="hero-card-heading"
      background="bgElevation1"
      bordered
      borderRadius={500}
      elevation={2}
      overflow="hidden"
      width="100%"
    >
      <HStack
        justifyContent="space-between"
        alignItems="center"
        gap={1}
        padding={2}
        borderedBottom
        flexWrap="wrap"
      >
        <Text as="h2" font="headline" id="hero-card-heading">
          Today’s payouts
        </Text>
        <Text as="p" font="label2" color="fgMuted">
          Example data
        </Text>
      </HStack>
      <VStack as="ul">
        {ROWS.map((r, i) => (
          <motion.li
            key={r.payeeId}
            style={{ listStyle: 'none' }}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reduce ? { duration: 0 } : { duration: 0.35, delay: 0.3 + i * 0.45, ease: 'easeOut' }
            }
          >
            <Box padding={2} borderedBottom={i < ROWS.length - 1}>
              <VStack gap={1} width="100%">
                <HStack justifyContent="space-between" alignItems="baseline" gap={2}>
                  <Text as="p" font="headline">
                    {r.name}
                  </Text>
                  <Text as="p" font="headline" tabularNumbers noWrap textAlign="end">
                    {r.amount} USDC
                  </Text>
                </HStack>
                <HStack justifyContent="space-between" alignItems="center" gap={1} flexWrap="wrap">
                  <Text as="p" font="label2" color="fgMuted">
                    {r.note}
                  </Text>
                  {/* No icon: this card is on first paint (D20). The words carry the meaning. */}
                  <DecisionBadge decision={DECISION_KIND[r.decision]} icon={false} />
                </HStack>
              </VStack>
            </Box>
          </motion.li>
        ))}
      </VStack>
    </VStack>
  );
}
