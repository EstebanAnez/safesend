'use client';

import NextLink from 'next/link';
import { Button } from '@coinbase/cds-web/buttons';
import { Grid, HStack, VStack } from '@coinbase/cds-web/layout';
import { Tag } from '@coinbase/cds-web/tag';
import { Link, Text } from '@coinbase/cds-web/typography';
import { AddressCheck } from '@/components/AddressCheck/AddressCheck';
import { DemoShell } from '@/components/DemoShell/DemoShell';
import { DemoVideo } from '@/components/DemoVideo/DemoVideo';
import { HeroCard } from '@/components/Home/HeroCard';
import { ProofStrip } from '@/components/Home/ProofStrip';

const REPO = 'https://github.com/EstebanAnez/safesend';
const LINKEDIN = 'https://www.linkedin.com/in/esteban-anez';
const TWO_COLUMNS = 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))';

export default function HomePage() {
  return (
    <DemoShell>
      <VStack gap={5}>
        <Grid
          templateColumns={TWO_COLUMNS}
          gap={5}
          alignItems="center"
          paddingTop={{ base: 2, tablet: 5, desktop: 5 }}
        >
          <VStack gap={2}>
            <Text as="p" font="label1" color="fgPrimary">
              Payee Check
            </Text>
            <Text as="h1" font={{ base: 'display3', desktop: 'display2' }} fontWeight="title1">
              Check before you send.
            </Text>
            <Text as="p" font="title4" fontWeight="body" color="fgMuted">
              Know the wallet is your vendor’s before you pay it in USDC.
            </Text>
            <HStack gap={2} flexWrap="wrap" alignItems="center" paddingTop={1}>
              <Button as={NextLink} href="/business/payouts">
                Try the payout check
              </Button>
              <Button as={NextLink} href="/business" variant="secondary">
                Verify a payee
              </Button>
              <Tag colorScheme="gray">Testnet</Tag>
            </HStack>
            <Text as="p" font="label2" color="fgMuted">
              Testnet prototype. No real money.
            </Text>
          </VStack>
          <HeroCard />
        </Grid>

        <ProofStrip />

        <AddressCheck />

        <Grid templateColumns={TWO_COLUMNS} gap={5} alignItems="center">
          <VStack gap={3}>
            <VStack gap={1} as="section" aria-labelledby="why-heading">
              <Text as="h2" font="title2" id="why-heading">
                Why a signature
              </Text>
              <Text as="p" font="body" color="fgMuted">
                An email can say “we changed our wallet”, but it can’t produce a signature from the
                vendor’s previously verified address. SafeSend requires that signature for any
                address change.
              </Text>
            </VStack>
            <VStack gap={1} as="section" aria-labelledby="engine-heading">
              <Text as="h2" font="title2" id="engine-heading">
                The engine
              </Text>
              <Text as="p" font="body" color="fgMuted">
                Payee Check is built on SafeSend’s consumer send screen, which detects lookalike
                recipients by tracking where every address in a person’s history came from.
              </Text>
              <HStack paddingTop={1}>
                <Button as={NextLink} href="/demo" variant="secondary">
                  Try the consumer demo
                </Button>
              </HStack>
            </VStack>
          </VStack>
          <DemoVideo id="demo" />
        </Grid>

        <HStack gap={2} flexWrap="wrap">
          <Text as="p" font="label2">
            Built by{' '}
            <Link href={LINKEDIN} openInNewWindow>
              Esteban Anez
            </Link>
          </Text>
          <Text as="p" font="label2">
            <Link href={REPO} openInNewWindow>
              View the code on GitHub
            </Link>
          </Text>
        </HStack>
      </VStack>
    </DemoShell>
  );
}
