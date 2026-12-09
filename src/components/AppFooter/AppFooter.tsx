'use client';

import { HStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import { useColorScheme } from '@/app/providers';
import { Logo } from '@/components/Logo/Logo';

/** The brand sign-off on every page: the logo and the tagline (VOICE.md). */
export function AppFooter() {
  const { colorScheme } = useColorScheme();
  return (
    <HStack
      as="footer"
      alignItems="center"
      gap={2}
      flexWrap="wrap"
      paddingX={3}
      paddingY={3}
      borderedTop
    >
      <Logo variant={colorScheme} height={22} />
      <Text as="p" font="label2" color="fgMuted">
        Check before you send.
      </Text>
    </HStack>
  );
}
