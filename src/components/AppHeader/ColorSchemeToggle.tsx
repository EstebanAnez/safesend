'use client';

import { Button } from '@coinbase/cds-web/buttons';
import { useColorScheme } from '@/app/providers';

/**
 * Text, not an icon: no icon renders on first paint, so the 275 KB icon font stays off
 * the critical path (docs/DECISIONS.md D20). The visible text is inside the name (WCAG 2.5.3).
 */
export function ColorSchemeToggle() {
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const nextScheme = colorScheme === 'light' ? 'dark' : 'light';
  return (
    <Button
      compact
      minHeight={44}
      variant="secondary"
      transparent
      onClick={toggleColorScheme}
      accessibilityLabel={`Switch to ${nextScheme} mode`}
    >
      {nextScheme === 'dark' ? 'Dark mode' : 'Light mode'}
    </Button>
  );
}
