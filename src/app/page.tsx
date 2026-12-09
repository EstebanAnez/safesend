'use client';

import NextLink from 'next/link';
import { Button } from '@coinbase/cds-web/buttons';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Link, Text } from '@coinbase/cds-web/typography';
import { AppFooter } from '@/components/AppFooter/AppFooter';
import { AppHeader } from '@/components/AppHeader/AppHeader';
import { DemoVideo } from '@/components/DemoVideo/DemoVideo';

const PAPER = 'https://arxiv.org/abs/2501.16681';
const REPO = 'https://github.com/EstebanAnez/safesend';
const LINKEDIN = 'https://www.linkedin.com/in/esteban-anez';

export default function HomePage() {
  return (
    <VStack background="bg" minHeight="100vh">
      <AppHeader />
      <VStack
        as="main"
        flexGrow={1}
        gap={4}
        padding={3}
        maxWidth={720}
        width="100%"
        alignSelf="center"
      >
        {/* Hero: copy from SafeSend-brand/VOICE.md. */}
        <VStack gap={2} paddingTop={3}>
          <Text as="p" font="label1" color="fgPrimary">
            Check before you send.
          </Text>
          <Text as="h1" font="display3" fontWeight="title1">
            Pay the right wallet, every time.
          </Text>
          <Text as="p" font="title4" fontWeight="body" color="fgMuted">
            Confirmation of Payee for stablecoin payouts. Every address is signed by its owner
            before money moves.
          </Text>
          <HStack gap={2} flexWrap="wrap" paddingTop={1}>
            <Button as={NextLink} href="/business">
              Verify a payee
            </Button>
            <Button as="a" href="#demo" variant="secondary">
              Watch the demo
            </Button>
          </HStack>
        </VStack>

        <VStack gap={2}>
          <Text as="p" font="body">
            Each payee proves, with a free signature, that they control their wallet. Every payout
            row is then marked Verified payee, Needs approval or Do not send before anything is
            sent. An email can say “we changed our wallet”, but it can’t produce a signature from
            the vendor’s previously verified address. SafeSend requires that signature for any
            address change.
          </Text>
          <Text as="p" font="body">
            Lookalike addresses are a large-scale attack: about 270 million address-poisoning
            attacks against 17 million victims on Ethereum and BSC, with at least $83.8 million lost
            (
            <Link href={PAPER} openInNewWindow>
              Tsuchiya et al., Carnegie Mellon, arXiv 2501.16681
            </Link>
            ).
          </Text>
          <NextLink href="/business/payouts">
            <Text as="span" font="headline" color="fgPrimary" underline>
              Try the payout check
            </Text>
          </NextLink>
        </VStack>

        <VStack gap={1} as="section" aria-labelledby="engine-heading">
          <Text as="h2" font="title3" id="engine-heading">
            The engine
          </Text>
          <Text as="p" font="body" color="fgMuted">
            Payee Check is built on SafeSend’s consumer send screen, which detects lookalike
            recipients by tracking where every address in a person’s history came from.{' '}
            <NextLink href="/demo">
              <Text as="span" font="body" color="fgPrimary" underline>
                Try the consumer demo
              </Text>
            </NextLink>
          </Text>
        </VStack>

        <DemoVideo id="demo" />

        <VStack gap={1}>
          <Text as="p" font="label2" color="fgMuted">
            Prototype on Base Sepolia testnet with one fictional demo organization. No real money.
          </Text>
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
      </VStack>
      <AppFooter />
    </VStack>
  );
}
