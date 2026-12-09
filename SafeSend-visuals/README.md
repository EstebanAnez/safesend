# SafeSend visuals (v3 brand)

SVG for the app (crisp at any size), PNG for slides and docs (spots 1440 px, slides and pattern 3200 px, icons 480 px).

## Spot illustrations (480 x 360)

| File | Where it goes |
|---|---|
| spot-verified-payee | Payee profile, success screen after a payee signs |
| spot-lookalike-address | Do not send screen, attack slide |
| spot-fake-email | Problem slide, landing page hero |
| spot-key-handoff | Change address flow, how it works |
| spot-cooling-off | Cooling off hold on a payout row |
| spot-payout-batch | Payouts page header, how it works |
| spot-empty-payees | Empty state on the payee list |
| spot-wallet-scan | Wallet scan page, loading state |
| spot-change-alert | Was this you? alert page |
| spot-onchain-stamp | Publish to EAS panel |

## Decision icons (120 x 120)

icon-verified-payee (ALLOW), icon-needs-approval (HOLD), icon-confirm-first (WARN), icon-do-not-send (BLOCK). Always shown next to the text label, never alone.

## Slides (1600 x 900)

slide-cover, slide-divider, slide-how-it-works, slide-try-it-live (real QR code to safesend-one.vercel.app), pattern-discs.

## Notes

- Illustrations are decorative: in the app use `alt=""` (or `aria-hidden`) when the text next to them already says the same thing.
- Text inside the SVGs uses system fallback fonts; the PNGs were rendered with Inter and JetBrains Mono fallbacks. Slide headlines are outlined, so they need no font.
