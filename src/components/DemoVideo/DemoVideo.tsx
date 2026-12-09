'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Box, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';

/**
 * The dust-poisoning journey as a short muted clip (a fraction of the GIF's size).
 * - Native controls, so it can always be paused (WCAG 2.2.2).
 * - Below the fold, so neither the poster nor the clip loads until it's nearly in view (D46).
 * - Autoplays only when the user has not asked for reduced motion (WCAG 2.3.3).
 */
export function DemoVideo({ id }: { id?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const captionId = useId();

  const [near, setNear] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        setNear(true);
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        void video.play().catch(() => undefined);
      },
      { rootMargin: '300px' },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <VStack as="figure" id={id} gap={1} aria-labelledby={captionId}>
      <Box bordered borderRadius={400} overflow="hidden">
        <video
          ref={ref}
          muted
          loop
          playsInline
          controls
          preload="none"
          poster={near ? '/demo-poster.webp' : undefined}
          width={800}
          height={524}
          aria-describedby={captionId}
          // Only layout: scale to the column. No CDS component wraps <video>.
          style={{ display: 'block', width: '100%', height: 'auto' }}
        >
          {/* MP4 first (340 KB, against 296 for the WebM): it plays everywhere. */}
          <source src="/demo.mp4" type="video/mp4" />
          <source src="/demo.webm" type="video/webm" />
        </video>
      </Box>
      <Text as="figcaption" font="label2" color="fgMuted" id={captionId}>
        Demo, no sound: a planted lookalike of Lucía is hidden in the history. Sending to it is
        blocked with a character comparison, and one click sends to the real Lucía instead.
      </Text>
    </VStack>
  );
}
