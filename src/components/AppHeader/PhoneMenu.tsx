'use client';

import { useId, useState } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { Box, VStack } from '@coinbase/cds-web/layout';
import { PopoverPanel } from '@coinbase/cds-web/overlays/popover/PopoverPanel';
import { ColorSchemeToggle } from './ColorSchemeToggle';
import { NavLink } from './NavLink';
import { MAIN_LINKS } from './navLinks';

/**
 * The main links on a phone. CDS's PopoverPanel moves focus in when it opens,
 * keeps it there, closes on Escape or a tap outside, and gives focus back to
 * the button.
 */
export function PhoneMenu() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <PopoverPanel
      accessibilityLabel="Menu"
      controlledElementAccessibilityProps={{ id: panelId }}
      contentPosition={{ placement: 'bottom-end', gap: 1 }}
      panelWidth={240}
      maxPanelHeight={480}
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
      content={({ closePopover }) => (
        <VStack gap={1} padding={1}>
          <VStack as="nav" aria-label="Main">
            {MAIN_LINKS.map((l) => (
              <NavLink key={l.href} {...l} block onClick={closePopover} />
            ))}
          </VStack>
          <Box borderedTop paddingTop={1} paddingX={1}>
            <ColorSchemeToggle />
          </Box>
        </VStack>
      )}
    >
      {/* Text, not an icon (D20). */}
      <Button
        compact
        minHeight={44}
        variant="secondary"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
      >
        Menu
      </Button>
    </PopoverPanel>
  );
}
