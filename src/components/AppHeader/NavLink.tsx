'use client';

import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import { Text } from '@coinbase/cds-web/typography';
import { isCurrent } from './navLinks';

interface Props {
  href: string;
  label: string;
  /** Fill the row, with a comfortable touch target (the phone menu). */
  block?: boolean;
  /** 44 px tall and at least as wide, where the links show on a phone. */
  tall?: boolean;
  onClick?: () => void;
}

/** The current page is bold and underlined, and marked for assistive tech: never only a color. */
export function NavLink({ href, label, block = false, tall = false, onClick }: Props) {
  const current = isCurrent(href, usePathname());
  return (
    <NextLink
      href={href}
      aria-current={current ? 'page' : undefined}
      {...(onClick ? { onClick } : {})}
      style={{
        textDecoration: 'none',
        ...(block ? { display: 'block' } : {}),
        ...(tall
          ? {
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 44,
              minWidth: 44,
            }
          : {}),
      }}
    >
      <Text
        as="span"
        display={block ? 'block' : 'inline'}
        font={current ? 'headline' : 'body'}
        color={current ? 'fgPrimary' : 'fg'}
        underline={current}
        noWrap
        {...(block ? { paddingX: 2, paddingY: 1.5 } : {})}
      >
        {label}
      </Text>
    </NextLink>
  );
}
