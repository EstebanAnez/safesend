'use client';

import type { ReactNode } from 'react';
import { SpotSquare } from '@coinbase/cds-web/illustrations';
import type { SpotSquareName } from '@coinbase/cds-web/illustrations';
import { Box, VStack } from '@coinbase/cds-web/layout';
import { Spinner } from '@coinbase/cds-web/loaders';
import { Text } from '@coinbase/cds-web/typography';
import { SlowNotice } from './SlowNotice';

/**
 * Decorative: the words next to it say everything. `applyTheme` draws it from
 * the app's own bundle in the brand colors, instead of fetching an image from
 * Coinbase's CDN. The box keeps its space while it loads.
 */
function Picture({ name }: { name: SpotSquareName }) {
  return (
    <Box width={96} height={96} aria-hidden="true">
      <SpotSquare name={name} applyTheme />
    </Box>
  );
}

export function EmptyState({
  picture,
  title,
  children,
  action,
}: {
  picture: SpotSquareName;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <VStack
      alignItems="center"
      gap={2}
      paddingX={2}
      paddingY={4}
      bordered
      borderRadius={400}
      background="bg"
    >
      <Picture name={picture} />
      <VStack gap={0.5} alignItems="center">
        <Text as="p" font="headline" textAlign="center">
          {title}
        </Text>
        {children && (
          <Text as="p" font="body" color="fgMuted" textAlign="center">
            {children}
          </Text>
        )}
      </VStack>
      {action}
    </VStack>
  );
}

/** Same picture while loading, with a labelled spinner, so the page doesn't jump. */
export function LoadingState({ picture, label }: { picture: SpotSquareName; label: string }) {
  return (
    <VStack alignItems="center" gap={2} paddingX={2} paddingY={4} bordered borderRadius={400}>
      <Picture name={picture} />
      <Spinner size={2} accessibilityLabel={label} />
      <Text as="p" font="body" color="fgMuted" aria-hidden="true">
        {label}…
      </Text>
      <SlowNotice />
    </VStack>
  );
}
