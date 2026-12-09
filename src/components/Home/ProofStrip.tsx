import type { ReactNode } from 'react';
import { Grid, VStack } from '@coinbase/cds-web/layout';
import { Link, Text } from '@coinbase/cds-web/typography';
import { PROOF } from '@/config/proof';

const PAPER = 'https://arxiv.org/abs/2501.16681';

/** Three numbers anyone can check: a paper, and two real test runs (src/config/proof.ts). */
export function ProofStrip() {
  return (
    <Grid
      as="ul"
      aria-label="The numbers"
      templateColumns="repeat(auto-fit, minmax(min(100%, 220px), 1fr))"
      gap={3}
      paddingY={3}
      borderedTop
      borderedBottom
    >
      <Item value="$83.8M">
        <Link href={PAPER} openInNewWindow display="inline-block" paddingY={1.5}>
          stolen through lookalike addresses
        </Link>
      </Item>
      <Item value={String(PROOF.unitTests)}>unit tests, all passing</Item>
      <Item value={String(PROOF.browserTests)}>browser test runs, on desktop and phone</Item>
    </Grid>
  );
}

function Item({ value, children }: { value: string; children: ReactNode }) {
  return (
    <VStack as="li" gap={0}>
      <Text as="p" font="title1" tabularNumbers>
        {value}
      </Text>
      <Text as="p" font="body" color="fgMuted">
        {children}
      </Text>
    </VStack>
  );
}
