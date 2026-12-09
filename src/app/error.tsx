'use client';

import { Button } from '@coinbase/cds-web/buttons';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';

/** Anything a page didn't handle, most likely code that didn't download: never a blank screen. */
export default function ErrorPage() {
  return (
    <VStack as="main" gap={2} padding={3} background="bg" minHeight="100vh">
      <Text as="h1" font="title2">
        This page didn’t load properly
      </Text>
      <Text as="p" font="body" role="alert">
        Most likely the connection dropped. Nothing was sent.
      </Text>
      <HStack gap={2} flexWrap="wrap">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <Button as="a" href="/" variant="secondary">
          Go to the homepage
        </Button>
      </HStack>
    </VStack>
  );
}
