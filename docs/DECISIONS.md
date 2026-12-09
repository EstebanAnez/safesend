# Decisions

Short records of choices that a reviewer might question. Newest last.

## D1. Start from the official CDS Next.js template

- **What:** Bootstrapped with `npx -y gitpick coinbase/cds/tree/master/templates/next-app .`
  (CDS web 9.30.1, Next.js 15.4.8, React 19.1.2). Removed the template's sample screens
  (asset list, staking cards, sidebar).
- **Why:** It's the same component system and tokens Coinbase product teams use, so we don't
  re-create them with custom CSS.

## D2. npm with two scoped peer overrides (React 19 comes from the template)

- **What:** The template assumes yarn. We use npm (`npm run eval` etc.) and add `overrides` that
  let `framer-motion@10` and `@react-spring/web@9` (both pulled in by `@coinbase/cds-web@9`) accept
  React 19 as a peer.
- **The React version is the template's, not ours.** The official template's own `package.json`
  pins `react` and `react-dom` to `19.1.2` (see the bootstrap commit `abb0ff6`). The conflict is
  between the template and its own transitive peers, which declare React ≤18. yarn only warns
  about that; npm rejects it. We don't pin React 18, because that would diverge from the template
  CDS ships and tests.
- **Scope:** the overrides cover those two packages only, so peer checks stay on for everything
  else (no global `legacy-peer-deps`).
- **Risk accepted:** those two packages aren't officially tested on React 19. Mitigation: every
  CDS component we use is exercised by unit or e2e tests (including axe), and both run in CI.
- **Revisit when:** CDS publishes a release with a React 19 peer range.

## D3. Canonical USDC on Base Sepolia

- **Address:** `0x036CbD53842c5426634e7929541eC2318f3dCF7e`, 6 decimals, chain id 84532.
- **Source:** Circle, "USDC Contract Addresses", Testnet table, row "Base Sepolia"
  (<https://developers.circle.com/stablecoins/usdc-contract-addresses>), checked 2026-11-23.
  Cross-checked on Blockscout (`/api/v2/tokens/<address>`: symbol `USDC`, decimals `6`).
- **Where:** `src/config/chain.ts` is the only place it is defined.

## D4. Blockscout as the explorer provider

- **What:** `https://base-sepolia.blockscout.com/api/v2` (address token transfers, tokens,
  transactions, verified contract ABIs).
- **Checked 2026-11-23:** works without an API key (HTTP 200).
- **Caveat:** rate limits are not documented. The provider must handle HTTP 429 and fall back to
  the RPC provider, and the UI must label that coverage as partial.

## D5. Who signed a transfer, including Coinbase Smart Wallet (ERC-4337)

- **Problem:** A past send only becomes a trust anchor if the user signed it. A Coinbase Smart
  Wallet is an ERC-4337 account: a bundler submits its transactions, so `tx.from` is the bundler.
  A bundle can also carry user operations from **other accounts** in the same transaction, so
  "the user's op is somewhere in this tx" proves nothing about a given transfer.
- **Rule:** implemented in `src/risk/signer.ts` as `resolveTransferSigner`. A send counts as the
  user's only if `isConfirmedUserSend` also holds.
  1. **The tx has no canonical EntryPoint logs:** the signer is `tx.from`. It counts as the user's
     send only if `tx.from` is the user and `Transfer.from` is the user.
  2. **The tx has canonical EntryPoint logs (a bundle):** the transfer is attributed to a user
     operation only if **all** of these hold:
     - The `UserOperationEvent` was emitted **by a canonical EntryPoint**. Anyone can emit an event
       with the same signature from their own contract.
     - `success == true`.
     - The Transfer log falls strictly inside that op's log range. That means after the previous
       boundary from the **same** EntryPoint, and before this op's `UserOperationEvent`. The
       previous boundary is the previous op's `UserOperationEvent`, or `BeforeExecution` for the
       first op.
     - `Transfer.from == sender`.
  3. **Anything not verifiable gives `{ status: "unknown" }`, which is never a trust anchor.**
     That covers a failed op, a transfer during validation (before `BeforeExecution`), a transfer
     inside another account's op, mismatched EntryPoints, and logs that can't be decoded.
- **Stricter than "tx.from is the user OR ...":** in a bundle, `tx.from == user` is **not**
  accepted on its own. Otherwise a user EOA acting as a bundler would vouch for another account's
  operation that moves the user's tokens. A test covers this.
- **Canonical EntryPoints:** defined in `src/config/entrypoints.ts`, from the
  eth-infinitism/account-abstraction GitHub releases, checked 2026-11-23:

  | Version | Address                                      |
  | ------- | -------------------------------------------- |
  | 0.6     | `0x5FF137D4b0FDCD49DcA30c7CF57E578a026d2789` |
  | 0.7     | `0x0000000071727De22E5E9d8BAf0edAc6f37da032` |
  | 0.8     | `0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108` |
  | 0.9     | `0x433709009B8330FDa32311DF1C2AFA402eD8D009` |

  Each one is a verified contract named "EntryPoint" on base-sepolia.blockscout.com. Each one's
  verified ABI declares the same two events, `BeforeExecution()` and
  `UserOperationEvent(bytes32 indexed userOpHash, address indexed sender, address indexed
paymaster, uint256 nonce, bool success, uint256 actualGasCost, uint256 actualGasUsed)`.
  The Coinbase Smart Wallet README refers to EntryPoint v0.6.

- **Tests** (`src/risk/signer.test.ts`):
  - EOA send
  - zero-value `transferFrom` by an attacker
  - **multi-op bundle where another account's op moves the user's tokens in the same tx**
  - a later op not covered by an earlier user op
  - failed op
  - a fake EntryPoint emitting look-alike events
  - a transfer before `BeforeExecution`
  - `Transfer.from` not equal to the sender
  - a range opened by one EntryPoint and closed by another
  - a user EOA acting as the bundler

## D6. Architecture rules are enforced by lint, not convention

- `src/risk/**` cannot import React, Next, wagmi, TanStack, hooks, components or providers. It
  also cannot use `fetch`, `window`, `document` or `localStorage`.
- `src/components/**` and `src/app/**` cannot import `src/providers/**`, `wagmi/actions` or
  `viem/actions`, and cannot call `fetch`. They go through hooks in `src/hooks/`.
- `any` is a lint error. See `eslint.config.mjs`.

## D7. Address input rules

- Trim surrounding whitespace and require the `0x` prefix plus 40 hex characters.
- All-lowercase or all-uppercase hex is accepted. Mixed case must be a valid EIP-55 checksum,
  otherwise it is rejected, never silently "corrected".
- Normalized with viem `getAddress`. Comparisons are case-insensitive on hex.
- Implemented in `src/risk/address.ts`, with unit tests.

## D8. WARN confirmations are proportional and never use the first or last characters

- **The decision stays WARN** for a first send to a new address. ALLOW is reserved for trust
  anchors with no risk signals.
- **Never confirm with the last (or first) characters.** Lookalikes are generated to match exactly
  those, so "type the last 4" is a check the attacker has already passed. The S1 version did this.
  It's gone now, and a test asserts the last 4 characters don't unlock a WARN.
- **Two confirmation levels** (`RiskResult.confirmation`):
  - `acknowledge`: a new recipient **at or below** the first-send threshold with **no other
    signal**. The user ticks one checkbox: "I confirmed this address with the recipient through
    another channel".
  - `middle-characters`: every other WARN (above the threshold, lookalike, unknown provenance,
    amount anomaly). The user types 4 characters at positions drawn at random **for every review**
    with `crypto.getRandomValues`. Positions come from the middle range, which excludes at least 6
    characters at each end, and more when a lookalike matches a longer prefix or suffix.
- **Not color-only:** the challenge positions are outlined in the comparison or address view and
  also listed in text ("Type characters 17, 26, 27 and 29").
- **Test-send nudge** (`RiskResult.testSendSuggested`): shown for a new recipient that needs the
  middle-character confirmation. It offers a one-tap "Send 1 USDC as a test" and warns that
  attackers strike right after test sends. It's never shown for a trusted contact.
- **Honest limit:** the characters are on screen, so the challenge forces the user to look at the
  middle of the address and compare it with what the person sent. It doesn't prove the comparison
  happened. The copy says so: "Check them against the address the person gave you, not against
  your history."
- **The engine stays deterministic:** it returns the range, and `useChallengePositions` picks the
  random positions with an injectable RNG, so tests are reproducible.

## D9. No uppercase text styles anywhere an address or hash can appear

- CDS `caption` and `legal` fonts apply `text-transform: uppercase`, which rendered `0x7a3f…` as
  `0X7A3F…`. In an app whose job is reading addresses exactly, that is a correctness bug, not a
  style choice. Metadata uses `label2`, and an e2e test asserts `text-transform: none`.
- CDS `Banner` clamps string children to 3 lines. Reasons are passed as `Text` nodes so an
  explanation is never cut off mid-sentence. This is also covered by e2e.

## D10. A past send does not make a previously poisoned address trusted

- Suppose the user already sent to an address that **first entered their history through a
  planting technique** (dust, zero-value, counterfeit). That address is **not** a
  confirmed-recipient anchor. That's what a victim who already fell for a lookalike once looks
  like, and trusting it would ALLOW every later send to the attacker. Instead, the lookalike check
  runs against the real contact, and the send BLOCKs.
- "First appearance" means the earliest entry, by block number and then log index. An address
  first seen through ordinary activity and dusted later gets WARN, not BLOCK, because the policy
  says "first appeared through".

## D11. Amount anomaly: per-recipient baseline, global fallback

- WARN when the amount is more than 5× the usual send:
  1. **Per recipient:** the median of signer-confirmed sends to **this** recipient, once there are
     at least **3** (`amountRecipientMinSends`).
  2. **Otherwise global:** the median of all signer-confirmed sends, once there are at least **3**
     (`amountBaselineMinSends`).
  3. **Otherwise no signal.** Missing data isn't evidence.
- **Why per recipient** (changed in S3): a global median mixes rent with family transfers. In
  holdout v1, a 400 USDC "emergency" to the sister (usually 40–60) passed, because rent payments
  pulled the global median up to 175.
- Sends with unknown signers are excluded, so forged history can't shift either baseline.
- This applies to trusted contacts too: a large, unusual payment to "your sister" is a classic
  social-engineering pattern.

## D12. Component tests render real CDS

- Vitest bundles `@coinbase/cds-*` (`server.deps.inline`), because CDS ships ESM with
  extensionless imports that Node's resolver rejects.
- Component tests render the real CDS components inside the same providers the app uses
  (`src/test/render.tsx`), not mocks.

## D13. Test-send follow-up

- SafeSend records the test sends it makes (`RiskInput.testSends`). A recorded test-send recipient
  is in the trust set, so the rest of the payment to the same address is ALLOWed. That changes if
  the address itself first appeared through planting (D10).
- **Any** lookalike of a test-send recipient that appears in history **after** the test send is
  high risk (BLOCK), whatever the amount or token. Attackers mirror the test amount ("1 USDC back")
  to look like a reply, so a dust threshold would miss them.
- **UI:** after a test send, the screen sends the rest to the remembered address or a contact,
  never to an address copied from history. The history list shows a caution banner, and
  after-test lookalikes are collapsed.

## D14. Trust and protection are separate sets

- **Trust set** (narrow, unchanged): contacts, signer-confirmed past recipients, and recorded test
  sends. It is the only path to ALLOW.
- **Protected set** (broader): the trust set plus **inbound senders** with at least
  `protectInboundMinTransfers` (default 1) canonical-USDC transfers to the user. Each transfer must
  be above the dust threshold, signed by the sender, and have verified provenance. Lookalikes are
  compared against this set.
- **Why:** people who pay you are people you'll pay back, so attackers imitate them (holdout v1
  case H-A16: a lookalike of her son). But receiving money from an address proves nothing about
  paying it, so inbound senders never become trusted for sending.
- An attacker can't buy protection cheaply. Dust doesn't count, and a protected attacker address
  only adds comparisons; it never adds trust.

## D15. Lookalike rule: "total ≥ 6, ≥ 2 each end" (shipped), 3/4 (previous)

- The rule is configurable (`RiskConfig.lookalike`) as either prefix/suffix minimums or a total
  with a per-end minimum.
- **History:** 3/4 shipped first. It matches the CMU criterion. The total rule was derived from the
  threat model (users often check only one end) and developed on the dev set.
- **Now shipped: total ≥ 6, ≥ 2 each end.** The product owner switched to it after holdout v2.
  - **What it catches:** 2/4, 2/5 and 4/2 lookalikes by their own signal. That includes V2-E05,
    which 3/4 stopped only because of the amount.
  - **Cost:** one extra middle-character WARN on a benign 2/4 overlap in v2.
  - **Collision rate:** about 1 in 5.8 million per protected address, versus 1 in 268 million for
    3/4 (RISK_MODEL.md).
- **Evaluation consequence:** v2 informed the switch, so v2 is no longer a clean holdout for the
  shipped rule. Future claims need a holdout v3 (EVAL.md).
- `eval/baseline.json` was re-recorded deliberately for the new rule. A unit test pins the shipped
  default.

## D16. Adding a contact is deliberate, and stricter for lookalikes

- **Every contact needs:** a name, the full address typed or pasted (never prefilled, never taken
  from history), and an explicit confirmation ("I got this address directly from <name>").
- **If the address resembles a protected address** (same rule as send time), the user must also
  type the full address a second time and confirm they verified it through another channel, like
  a phone call. The contact is recorded as `verifiedOutOfBand`.
- **From a BLOCK screen,** "This is a different person" opens the same form in its strictest mode,
  with nothing prefilled. Saving it **never** resumes, approves or retries the blocked send. The
  form is cleared, and the user starts a new send from contacts. That is the only way past a
  lookalike BLOCK, and it requires deliberate effort.
- Rules live in `src/risk/contacts.ts` (pure, unit-tested). The UI is in `src/components/Contacts/`.
  Demo contacts last for the session only. Persistence comes with live mode (S6).

## D17. The comparison is the hero

- **Order on BLOCK and lookalike WARN screens:** heading, then the comparison, then the recovery
  action, then the detailed reasons. The "why" comes before the "what".
- **Three layers, readable in two seconds:**
  1. A sentence: "Same start and end. Different middle."
  2. A 40-cell strip. Hollow cells mean same; solid cells mean different. **Shape, not only
     color**, carries the meaning, so it reads in grayscale and for color-blind users.
  3. The two addresses aligned in groups of 4, five groups per line, so it fits a phone without
     horizontal scrolling. Differing characters are bold, underlined and tinted.
- **Screen readers** get the sentence and a text description through `aria-describedby`. The
  strip and grid are `aria-hidden` duplicates.
- **WARN challenge positions** are outlined in the primary color, and also listed in text.

## D18. Group contacts instead of a higher first-send threshold (pasanaku)

- **Problem:** in a pasanaku (a Bolivian rotating savings group), Daniela pays a different, often
  new, member every month, with addresses shared in the group chat. Each payment is above the
  first-send threshold, so it got the strongest WARN every month: warning fatigue built into a
  normal habit (holdout v2 case V2-E06).
- **Rejected:** raising the first-send threshold. That would weaken protection for every new
  recipient, not just group members.
- **Decision:** "Add group" (for example "Pasanaku Mayo") lets the user add several members in one
  deliberate session.
  - Every member follows the D16 contact rules: full address entered (never prefilled), explicit
    confirmation, and re-entry plus out-of-band confirmation for a lookalike of a protected
    address.
  - **Members are also checked against each other.** Every earlier member with a valid address
    protects the later ones, even before that member is confirmed. A member who looks like another
    member needs re-entry and a phone check. The same address twice is rejected.
- **Effect:** members become ordinary contacts tagged with the group name, so monthly payments are
  ALLOWed. Grouping grants no extra trust: the group tag is a label, not a permission.
- **Rules:** `checkNewGroup` in `src/risk/contacts.ts` (unit-tested). **UI:**
  `src/components/Contacts/AddGroupForm.tsx`. **Demo:** the "Pasanaku" scenario, covered by e2e.

## D19. Accessibility: focus follows the journey, decisions are announced, motion is optional

- **Focus (WCAG 2.4.3).** Every user action that replaces the send panel moves focus to the new
  panel's heading: the decision, the add-contact and add-group forms, the "saved" notice and the
  sent screen. "Go back" returns focus to the recipient field. Panels are code-split (D20), so the
  helper (`focusWhenShown` in `src/components/a11y/focus.ts`) waits up to 3 seconds for the heading
  to appear instead of letting focus fall to `<body>`.
- **Announcements.** One polite live region (CDS `AccessibilityAnnouncer`) carries what the focused
  heading does not: the verdict and the reasons ("Blocked. This send cannot go ahead. This address
  imitates Lucía (sister)."), the simulated send result, and history load or failure after a user
  action. "Sending" is announced by the CDS Spinner, which is itself a status region, so it is not
  announced twice. Message text lives in `src/lib/announce.ts` (unit-tested).
- **Headings.** One `h1` per page and no skipped levels: the decision is an `h3` inside the "Send
  USDC" `h2`, and group members are `h4`. The scenario header stays on the sent screen. An e2e test
  checks the outline at each step.
- **Reduced motion (WCAG 2.3.3).** `<MotionConfig reducedMotion="user">` covers CDS's framer-motion
  animations. CDS also animates in CSS (Spinner, skeleton shimmer, press feedback), so
  `src/app/reduced-motion.css` stops those under `prefers-reduced-motion: reduce`. It is the only
  global CSS in the app: an exception to "CDS only", because no CDS prop covers it.
- **Tested:** `e2e/keyboard-journey.spec.ts` runs the full journey with the keyboard alone (Tab,
  Shift+Tab, Enter, Space, arrows, typing; no clicks): BLOCK and recovery, the WARN
  middle-character challenge, Add group, "This is a different person", and a history outage with
  retry. It also records what the live region said. `e2e/a11y.spec.ts` runs axe (WCAG 2.2 AA tags)
  in dark mode and in the loading, empty and error states. Both run on desktop and Pixel 7.
- **Not done:** no manual pass with a real screen reader (NVDA, VoiceOver) yet. The tests check
  roles, names, focus and live-region text, not how a given screen reader speaks them.

## D20. Performance: keep the icon font off the critical path

- **Measured** with Lighthouse 12 (mobile defaults: Moto G Power emulation, simulated slow 4G, 4×
  CPU), production build, on the development laptop.
- **Finding.** The CDS icon font is 275 KB, almost half the page weight. Any icon in the first
  render (the theme toggle, "+ Add contact") put it on the critical path, and Lighthouse charged it
  to FCP and LCP.
- **Decision.** No icon renders on first paint. The theme toggle is a text button ("Dark mode",
  accessible name "Switch to dark mode"; the visible text is inside the name, WCAG 2.5.3), and the
  Contacts buttons dropped their `+`. Icons still appear in banners and checkboxes, after a user
  action. The font is fetched when the browser is idle (`document.fonts.load` in
  `requestIdleCallback`), so it is normally cached before the first banner shows.
- **Also:** panels that only appear after a click (DecisionPanel, AddContactForm, AddGroupForm)
  are code-split and prefetched when idle. It saved only about 4.5 KB of first-load JS, because
  most of it is shared CDS code. The history result is applied in `startTransition`, so rendering
  the list is time-sliced. A favicon fixed the only best-practices failure (a 404).
- **Tried and rejected:**
  - `experimental.inlineCss`: FCP improved only from 2.7 to 2.4 s, and the HTML grew to 477 KB.
  - Suspense boundaries to split hydration: they delayed hydration enough that early clicks landed
    before React was attached (a native form submit, a radio that did not toggle).
- **Results.** The laptop's CPU speed varied by up to 4× between runs (Lighthouse `benchmarkIndex`
  from about 550 to 2,600), which moves Total Blocking Time and the score a lot. So the comparison
  that counts is an **interleaved A/B**: `main` and this branch served side by side, 5 runs each,
  alternating order, same machine state.

  | Page (median of 5)     | Build    | Perf | A11y | Best practices | FCP   | LCP   | TBT    |
  | ---------------------- | -------- | ---- | ---- | -------------- | ----- | ----- | ------ |
  | `/demo`                | baseline | 68   | 100  | 96             | 3.0 s | 4.8 s | 398 ms |
  | `/demo`                | S5       | 73   | 100  | 100            | 1.2 s | 3.7 s | 568 ms |
  | `/demo/dust-poisoning` | baseline | 62   | 100  | 96             | 2.7 s | 4.5 s | 801 ms |
  | `/demo/dust-poisoning` | S5       | 71   | 100  | 100            | 1.2 s | 3.7 s | 711 ms |
  - In a faster machine state (`benchmarkIndex` about 2,500), the S5 build scored a median of 90
    (`/demo`) and 91 (scenario).
  - **Performance is not reliably at 90 or above.** What remains is Total Blocking Time from
    hydrating React, Next and CDS. `/demo` TBT was higher on S5 in this sample (568 vs 398 ms);
    per-run differences were within the noise, so it is not proven either way.
  - **Next step:** re-measure with PageSpeed Insights on the deployed demo, which runs on
    consistent hardware, and decide then whether TBT needs more work.

## D21. History list: dense rows, details on demand, honest loading and error states

- **Before:** every transfer was a ~190 px card with its own "Use as recipient" button, so the page
  offered "copy an address from history" eleven times: the exact habit address poisoning exploits.
- **Now:** one ~80 px row per transfer (who, amount, when, provenance). Each row is a disclosure
  button (`aria-expanded`). The details (full address, signer, source, tx) and "Use as recipient"
  appear only for the row the user opens. Planted entries stay collapsed behind their explanation,
  as before. An entry from a suspicious origin that imitates nobody now gets an "Unusual origin"
  tag (the classification already existed but was not shown).
- **States:**
  - Loading: text ("Loading activity…") plus a skeleton hidden from assistive tech.
  - Empty: says what will appear there.
  - Error: says what it means for safety (lookalikes of contacts are blocked; past recipients
    cannot be checked, see known gap V2-C10) and offers "Try again".
- **Demo control:** "Simulate the activity source" (normal, slow, outage where the first load
  fails, no activity), so reviewers can see each state and try a send while history is
  unavailable. It is implemented in the fixture provider, not the UI.

## D22. The public demo: static, no secrets, baseline security headers

- **What is deployed:** the demo routes only. Every page is static (SSG), runs on fixture data, and
  needs no environment variables, keys or RPC. Nothing is signed or broadcast.
- **Headers** (`next.config.ts`): `X-Content-Type-Options: nosniff`, a strict referrer policy,
  `X-Frame-Options: DENY` (no framing, so no clickjacking of the send flow), a Permissions-Policy
  that denies camera, microphone, geolocation and payment, and no `X-Powered-By`.
- **Not yet:** a Content-Security-Policy. Next's inline bootstrap scripts need per-request nonces,
  which means giving up static rendering. Worth doing before live mode handles real wallet
  connections (S6), not for a static demo.

## D23. Every lookalike of a protected address is a BLOCK (closes V2-C05)

- **Before:** a lookalike with no planting or timing evidence (for example, pasted from a "my
  address changed" message) got a middle-character WARN. A user who typed the 4 characters from the
  attacker's own message could send (V2-C05).
- **Decision (product owner):** BLOCK any lookalike of a protected address under the shipped rule,
  with or without planting evidence. No override, as with every BLOCK.
- **Why:** by the base-rate math (RISK_MODEL.md), an innocent address matches a given protected
  address on ≥ 6 characters (≥ 2 each end) about 1 in 5.8 million times. A "new address" that
  resembles a contact is almost certainly an attack, and "my address changed" messages are a common
  delivery path. The middle-character challenge does not help there: the user checks the characters
  against the attacker's message.
- **The legitimate path is unchanged:** "This is a different person" opens the strict add-contact
  form (D16): full address typed or pasted, entered twice, and confirmed through another channel.
  The blocked send never resumes.
- **Implementation:** `lookalikeReason` in `src/risk/evaluate.ts` always returns severity `block`.
  The codes still differ (`LOOKALIKE_HIGH_CONFIDENCE` with evidence, `LOOKALIKE` without), so the
  explanation never claims planting it has no evidence for, and evaluation attribution is
  unchanged. `middleRange` still widens the challenge past long matches; it is unreachable from a
  lookalike now, but kept and tested in case the policy is ever relaxed.
- **Results, post-hoc** (both holdouts had been seen; report:
  `eval/reports/policy-d23-POSTHOC.md`). Shipped rule, before → after:
  - v1 attacks blocked 17 → 20 of 20. v1 legitimate sends blocked 1 → 6 of 20: H-L06 (a cousin
    being paid back, 3/4 overlap), H-L07, H-L08, H-L09 (coincidental 3/3, 4/4, 4/5 overlaps), H-L19
    (a merchant invoice, 3/4 with the landlord) and H-L16 (as before).
  - v2 attacks blocked 13 → 14 of 15 (V2-C05 now blocked). v2 legitimate sends blocked 0 → 1 of
    15 (V2-C13, a benign 2/4 overlap).
  - The holdouts deliberately over-sample coincidental overlaps, so the legitimate-BLOCK rate is far
    higher than in real use (about 1 in 290,000 first sends at 20 protected addresses).
  - **A clean claim needs holdout v3.**
- **Regression baseline** (`eval/baseline.json`) re-recorded deliberately in this change: v1
  blocked attacks 17 → 20, blocked legitimate sends 1 → 6; strong and flagged unchanged.

## D24. Never show a known person as truncated hex; a BLOCK leads with its reason only

From the review of the live demo (2026-11-24).

- **Problem:** the history list showed the real "Sent to 0x7A3f…e4d2" (Lucía) and the planted
  "Received from 0x7a3f…e4d2" identically. Truncated hex is exactly what poisoning exploits, and
  SafeSend was using it.
- **Names.** A _name book_ (`src/risk/names.ts`) holds contacts plus names the user gave known
  addresses ("Mateo (son)", "Landlord"). It is keyed by the **exact full address**, so a lookalike
  never inherits a name. It is display only: a name never grants trust (only the trust set does,
  D14). History rows, "Signed by", decision copy, the comparison and the recovery button
  ("Send to Mateo (son) instead") all use it. The engine receives it in `RiskInput.names` for its
  explanations; it never affects a decision.
- **Unnamed addresses** show first 4, middle 4 and last 4 hex characters (`0x7A3f…1C3e…e4d2`),
  never the `0x7A3f…e4d2` short form. `shortAddress` was removed. `anchorLabel` no longer prints
  the short form either ("someone who has sent you USDC (0x5b0E…2D07)" was the same flaw).
  - **Limit:** an attacker who also matches the 4 middle characters (12 chosen characters,
    16^12 ≈ 2.8 × 10^14 tries) would share this form too. Names are the real fix; the middle group
    only raises the cost. Planted entries are also hidden and the send is blocked either way.
  - **Test:** for every demo scenario, a planted entry's label never equals its target's label, and
    a planted address is never named (`src/fixtures/scenarios.test.ts`).
- **A BLOCK shows only the blocking reason.** Secondary signals ("first send, large amount") can't
  change the outcome, and next to a BLOCK they read like a way forward. They are folded under a
  collapsed "Other signals (n)" disclosure, and the screen-reader announcement reads only the
  blocking reasons.
- **Comparison rows.** Every row of the grouped comparison is labelled, continuation rows included
  ("You entered (characters 21–40)", "Lucía (sister) (characters 21–40)").
- **Home page:** one line of scale with its source, the demo as a 240 KB muted MP4 (the GIF is
  5 MB), author and code links. The clip has native controls so it can be paused (WCAG 2.2.2), and
  it does not autoplay under `prefers-reduced-motion`.

## D25. Pivot: SafeSend Payee Check, Confirmation of Payee for stablecoin payouts

- **Why:** consumer lookalike detection is becoming a standard wallet feature, so it no longer
  differentiates on its own (the sourced market comparison goes in `docs/MARKET.md`, slice S14). The gap
  is businesses paying vendors, contractors and payroll in stablecoins: finance teams paste
  addresses from spreadsheets, invoices and emails, and an email can claim "we changed our
  wallet". Banks address this for wires with Confirmation of Payee; stablecoin payouts have no
  equivalent.
- **The product:** a payer invites each payee to sign a free EIP-712 message from their wallet.
  Every payout row is then checked: **ALLOW** (verified payee, exact verified address), **HOLD**
  (unknown or unverified payee, an address that isn't the verified one, or an amount far above
  that payee's history), **BLOCK** (the existing engine: a lookalike of any verified payee, or a
  structural error; no override). Execution, an audit log and a rail-neutral API follow in later
  slices.
- **What stays:** the consumer `/demo` and the risk engine. Verified payees are the engine's trust
  anchors (contacts), so lookalike detection, D23 and the comparison carry over unchanged. A payee
  name is display only, as in D14 and D24.
- **Architecture (lint-enforced):**
  - `src/payee/`: pure Payee Check policy (EIP-712 messages, verification and key continuity, the
    payout decision). Same purity rule as `src/risk/`.
  - `src/server/`: the `PayeeStore` (in-memory for tests, dev and previews; Upstash Redis in
    production only), signature verification and the Base Sepolia client. Only API routes and
    scripts may import it.
  - Every audit entry records `ENGINE_VERSION`.
- **Signature verification:** a regular wallet is recovered offline. Otherwise viem's
  `verifyTypedData` checks ERC-1271 (deployed smart wallet) or ERC-6492 (an undeployed Coinbase
  Smart Wallet created minutes earlier, the main path on stage). An RPC failure is reported as
  "unavailable", never as an invalid signature. `BASE_SEPOLIA_RPC_URL` is server-only;
  `npm run check:6492` verifies a real counterfactual signature against it and refuses the public
  endpoint.
- **Amount HOLD: D11's rule, per payee only** (`src/risk/amount.ts`, shared with the engine).
  More than 5× the median of this payee's own payouts, once there are at least 3 of them; otherwise
  no amount signal. Businesses pay suppliers of very different sizes, so the org-wide median is not
  a baseline: with it, the first large invoice to a new supplier was held because other payouts were
  small (dev case B-20). The first payout to a payee shows an informational "First payout to [name]"
  note instead. Decided by the product owner on 2026-12-07; the consumer engine keeps D11's global
  fallback.
- **Business dev set:** 20 synthetic cases in `eval/dev/business-cases.ts`, reported by
  `npm run eval` as raw counts. Dev only, never a holdout; the CI regression guard stays on holdout
  v1.

## D26. Verification and key continuity rules

- **Invites are one-time bearer links.** A per-invite bytes32 nonce, an expiry (7 days to verify,
  24 hours for a change) and an atomic "consume" in the store make every signature usable once.
  The server rebuilds the signed message from the stored invite; the client only sends the wallet
  and the signature, so it can't choose any field.
- **The payer's expected address** (optional) must match on the first verification.
- **A verification is refused** for the zero address, the token contract, the payer's own wallet,
  an address already verified for another payee, or **a lookalike of another verified payee's
  address**. Otherwise a leaked invite could plant a lookalike that later looks like an exact
  match.
- **Change of address needs both keys.** The currently verified address signs an `AddressChange`
  naming the new address; payouts still go only to the old one. Then the new address completes a
  verification. Until both have signed, a payout to the new address is a HOLD.
- **Lost key:** a manual re-verification needs who approved it and a note on how (at least 15
  characters, e.g. "called +1 555 0100 on Dec 9"). It is recorded as `manual`, always shown as
  weaker than a signature, and logged.
- **Releasing a HOLD:** only an amount HOLD, with a logged note of who approved it and why. An
  unverified payee or an address change is resolved only by verification. A BLOCK is never
  released.

## D27. Payees and verification (S10): wallet, polling, limits, passcode

- **Wallet connector: Base Account** (`baseAccount` from `wagmi/connectors`, package
  `@base-org/account`). Coinbase Developer Platform's wagmi setup uses it and calls it "the
  current recommendation for interacting with Coinbase Wallet". The older `coinbaseWallet`
  connector (smart-wallet-only preference) is not deprecated but is not recommended for new work.
  Not yet confirmed in the docs, so tested by hand: creating an account with a passkey in a mobile
  browser, and Base Sepolia support. WalletConnect comes after Base Account works (product owner's
  call).
- **The wallet SDK loads only where it's used.** `/business/verify/[token]` loads it in the browser
  (`next/dynamic`, `ssr: false`). The SDK's Node entry imports `@coinbase/cdp-sdk` and its
  optional `@x402` peers, so the server build aliases `@base-org/account` to an empty module. The
  browser build is unchanged. `/demo` and `/` never ship it (their bundle sizes are unchanged). Build
  warnings from connectors we don't use (MetaMask, Safe, WalletConnect, Tempo) are silenced by
  exact module name only.
- **The vendor never chooses what is signed.** The page rebuilds the EIP-712 message from the
  invite with the same pure function the server uses (`verificationTypedData`), and shows the
  statement before the wallet prompt. It says plainly: a free message, not a transaction.
- **Polling:** the dashboard polls `/api/payee/state` every 1.5 seconds only while a payee it just
  invited hasn't signed and the tab is visible. It stops after the verification (e2e: no requests in
  the 4 seconds after). The vendor page never polls.
- **Rate limits (open vendor routes):** 300 requests per minute per IP and 15 per minute per invite
  link. Per-IP alone was wrong: at a venue every phone on the same Wi-Fi shares one public IP, and an
  e2e run with a 20-per-minute limit locked tests out the same way. Limits are per process (several
  serverless instances raise the effective limit), which is fine for a demo.
- **Presenter passcode:** create payee, new link and reset need `x-demo-admin-key` to match
  `DEMO_ADMIN_KEY` (server-only, constant-time comparison). Unset in production, payer actions are
  refused; unset locally, they're allowed. The passcode lives in the presenter's tab
  (sessionStorage) only. e2e uses a fixed test value (`playwright.config.ts`), never the real one.
- **Storage:** in-memory until Upstash is connected, so on Vercel production a verification made on
  one serverless instance may not be visible on another yet. Cross-device verification on the live
  site waits for the Upstash pause.

## D28. Change of address on screen (S11)

- **Two links, two signatures.** The payer creates a one-time **change link** (24 hours). On the
  payee's phone, the wallet that is verified now connects, names the new address and signs an
  `AddressChange`. That consumes the link and issues a **completion link** whose verification
  must come from exactly the new address. Until it is signed, the dashboard shows "Address
  change pending → new address (waiting for the new wallet)", and payouts to the new address are
  a HOLD (D25).
- **What the dashboard watches:** it polls while the change is in flight and stops once the verified
  address has actually moved and was signed for. It announces both steps in the live region.
- **The phone page warns against approving for someone else** ("Only approve a wallet you
  control"). A social engineer could ask a payee to approve the attacker's wallet; the old-key rule
  can't stop a payee who is talked into it, so the copy names that case.
- **Lost wallet:** the manual form says it is weaker than a signature, asks for a channel the payer
  already trusts (a number on file, never one from the same email), and needs who and how. The
  payee then shows "Verified manually (weaker)".
- **Seeded demo payees** have no real key behind them, so they get no "Change address" button (no
  one could approve it). They keep "Lost wallet".
- **Shared wallet hook:** `useBaseAccount` (connect and sign) serves both the verify and change
  pages, which share `WalletProviders` and load in the browser only (D27).

## D29. Payout check, rail-neutral API and audit log (S12)

- **Batch:** a CSV (`name, address, amount, memo`; loose header names, RFC 4180 quoting, Excel's
  BOM, up to 500 rows) or rows typed by hand. Unreadable rows are listed by line and never become
  payouts. A sample batch shows every outcome: three ALLOW, an amount HOLD, a lookalike BLOCK, an
  emailed "new wallet" HOLD, an unverified payee and an unknown vendor.
- **Each row shows its decision first, then the reasons on demand.** A lookalike BLOCK reuses the
  character comparison and the recovery action "Send to [name] instead"
  (which re-checks the row). An amount HOLD has a release form; nothing else can be released.
- **Releases can't be smuggled in.** The batch route needs the presenter passcode, and a row that
  carries a release must say who and why (at least 10 characters) and is written to the audit log
  before it is checked. `POST /api/v1/check` is read-only and ignores any release.
- **`POST /api/v1/check`** (`{ orgId, payeeId or name, address, amount }`, amount in USDC as a
  string) returns `{ decision, reasons[], payee, verifiedAddress, verifiedAt,
verificationMethod }`. It's rate-limited per IP and documented with a curl example at
  `/business/api`; an e2e test sends that exact request and checks the documented answer.
- **Audit log:** every check (dashboard or API) is logged with its reasons and `ENGINE_VERSION`.
  Amounts in the log are plain decimals ("1200.5"); the human summary uses "1,200.50". Export is
  CSV with every field quoted, and cells starting with `= + - @` are prefixed with `'` so a payee
  name or memo can't run as a spreadsheet formula (CSV injection).
- **Demo data:** Café Yungas has three past payouts (about 250 USDC) so the per-payee amount rule
  has a baseline; the demo reset restores them. Attack addresses in the sample batch are synthetic.
- **Not yet:** paying the allowed rows (S13). The page says so; nothing is sent from it.

## D30. The pitch, checked against sources (S14)

Every claim in `docs/MARKET.md`, `docs/BUSINESS.md`, `docs/PRD.md` and the README was checked
against the page it cites on 2026-12-07. What changed:

- **Withdrawn: "WalletConnect's ownership verification only works inside their payout product."**
  Its Wallet Verification page says "built into any transaction flow" and "before any pay-in or
  payout": signature-based, via an API and hosted page, with an audit record. SafeSend's stated
  difference is now narrower and specific: **requiring the previously verified key for an address
  change**, and **lookalike checks against a payer's own verified payees**. Neither is described by
  WalletConnect, Stripe or Airwallex in the pages read. Stripe Connect protects wallet changes with
  identity verification (ID and selfie), which the comparison table states.
- **Corrected: the Scam Sniffer figures.** The article reports two single-victim losses ($50 million
  in December 2025, $12.2 million in January 2026), not monthly totals, and $12.2M rather than
  $12.25M. The README (live since PR #9) said otherwise; fixed here. The CMU figures are confirmed:
  "270M on-chain attacks targeting 17M victims" on Ethereum and BSC, "at least 83.8M USD".
- **Labelled a hypothesis: "invoice fraud has moved from bank details to wallet addresses."** The
  FBI's 2025 numbers (business email compromise about $3 billion) don't break out a crypto-wallet
  variant in the sources read.
- **Market size: one cited estimate only.** B2B stablecoin payments at a $36 billion annual run rate
  (Artemis survey with Castle Island and Dragonfly, via The Block, May 2025). A larger McKinsey and
  Artemis figure was found in search results but its page never loaded, so it isn't used.
- **Pricing, go-to-market and the verified-payee network effect** are hypotheses and labelled so; no
  invented market sizes, customers or revenue.
- **Docs:** the business PRD replaces `docs/PRD.md` (Carla as payer, Daniela as payee); the consumer
  PRD moves to `docs/PRD-consumer.md`. The README and home page lead with Payee Check and present the
  consumer demo as the engine.

## D31. Paying the allowed rows, shared storage, and a polling cap (S13)

**Execution.** `/business/payouts` pays the rows that are ALLOW, and only those, from the org's payer
wallet (a Base Account) in one approval.

- **Order, and nothing sent on a failure before the approval** (`src/payee/payFlow.ts`, pure, with
  the wallet and chain injected): check every row again on the server → the connected wallet must
  be the configured payer → the wallet must hold enough testnet USDC → one EIP-5792
  `wallet_sendCalls` with one canonical-USDC `transfer` per row → wait until mined → record.
- **Re-verify before signing.** Any row that is no longer ALLOW, or whose address or amount changed
  since review, aborts the whole batch (`reverifyBeforeSigning`). A partial batch would pay a set
  the payer didn't review.
- **Wallets without EIP-5792** fall back to one transaction per row (viem `experimental_fallback`);
  each transaction is recorded, and a row counts as paid if any of them paid it.
- **The server believes the chain, not the browser.** `POST /api/payee/payouts/executed`
  (passcode) takes a transaction hash and the rows; the server reads the receipt itself and counts a
  row as paid only if the receipt has a canonical-USDC `Transfer` **from the payer** to that address
  for exactly that amount, each log paying at most one row (`matchTransfers`). A reverted, pending
  or unreadable transaction records nothing. Each transaction is recorded once (`claimTransaction`,
  SET NX in Redis), and claims survive a demo reset. Paid rows go to the audit log with the
  transaction and an explorer link, and to the per-payee history the amount rule reads (D25).
- **Known limit:** if the server crashed between claiming a transaction and recording its rows,
  those rows would not be recorded; the audit log and explorer remain the reference. Acceptable
  for a testnet demo; a production version would record and claim in one transaction.
- **The payer wallet** is `DEMO_PAYER_ADDRESS` (server-side, public); without it the fixture's
  synthetic placeholder is used, so nothing can be paid from an arbitrary wallet. The wallet SDK
  loads only when there is something to pay.

**Storage.** Upstash Redis (`src/server/store/upstash.ts`) only when `VERCEL_ENV` is `production`
and both `KV_REST_API_URL` and `KV_REST_API_TOKEN` are set; memory everywhere else, including
previews (so a preview can never write to production data). Both stores pass one contract test
suite (`contract.test.ts`): seeding, replay protection, a concurrent race with exactly one winner,
audit order, reset, transaction claims. Values are JSON strings with automatic deserialization off,
so the in-memory fake behaves like the real client. A dashboard poll costs 2 commands; the audit
log keeps the newest 5,000 entries.

**Incident, the day it went live:** with automatic deserialization off, the real client returns
HGETALL as a flat `[field, value, …]` array, not an object. The in-memory fake returned an object,
so every test passed and production's payee list failed with HTTP 500. Fixed in the adapter
(`upstashClient.ts`), and `upstashClient.test.ts` now runs the real `@upstash/redis` client against
a stubbed REST endpoint that answers in Upstash's wire format (including auto-pipelined requests).
That test fails on the old adapter with the same error production logged.

**Polling cap.** The dashboard polls every 1.5 s only while visible and waiting, and now stops after
10 minutes with "Check again" (`MAX_WATCH_MS`). At 2 commands a poll that is at most 800 commands
per forgotten tab, against the free tier's 500K a month.

**Not yet done:** the first real testnet payment (paused for approval and funding), and a manual
signing test on a real phone.

## D32. A 48-hour cooling-off period after an address change

**Rule.** When a payee's verified address **replaces** an earlier one (a completed two-key change,
D26, or a manual re-verification after a lost wallet), payouts to the new address are **HOLD**
(`ADDRESS_COOLING_OFF`) for 48 hours from the moment it was verified
(`ADDRESS_CHANGE_COOLING_OFF_SECONDS` in `src/payee/continuity.ts`). After that the row is ALLOW as
before. A payee's first verification never starts a cooling-off period.

**Why.** Key continuity stops an email from changing an address, but not an attacker who holds the
payee's real wallet (a stolen or unlocked phone), and not a payer talked into a manual
re-verification. In both cases every check passes. A waiting period is the standard bank control for
a newly added or changed payee: it gives the real payee time to notice a change they didn't make
before money moves. It costs nothing when the change is genuine except a delay.

- **Not releasable.** Unlike the amount HOLD, no approver can release it: a release would be exactly
  what a social-engineering call asks for. The old address is no longer verified, so it is HOLD
  too (`ADDRESS_NOT_VERIFIED`); a payee who changes wallets can't be paid for 48 hours.
- **Lookalikes still BLOCK first.** The engine's BLOCK runs before every HOLD.
- **Data.** `VerifiedAddress.previousAddress` records the replaced address; `coolingOffEndsAt`
  derives the end. Stored with the payee, so it survives a restart in Upstash.
- **On screen.** The payee list shows "New address: cooling off" and "Payable from …"; the payout
  row explains how the change was made and about how many hours are left.
- **Evaluation.** Two dev cases (not a holdout): B-21, a stolen-phone change (attack, HOLD), and
  B-22, a genuine change (legit, HOLD: the cost of the rule).

**Open:** the length (48 hours) is a hypothesis borrowed from bank practice, not measured. A
notification to the payee's previous contact during the wait (alert on change) would make it much
stronger; planned separately.

## D33. Wallet scan: the engine on a real wallet's history

**What.** `/business/scan` takes any Base Sepolia wallet and runs the engine over its real history:
who the wallet verifiably paid, who paid it, and which entries are planted look-alikes of those
addresses, with the character comparison and an explorer link for each. `GET /api/scan?address=`
serves the same result. Read-only; nothing is signed or sent.

**How** (`src/server/walletScan.ts`, with the decisions in pure `src/risk/scan.ts`):

- **Blockscout lists, the chain decides.** Blockscout v2 (public, no key) gives the latest 50 ERC-20
  transfers, including tokens that aren't USDC. Each transaction's receipt then comes from the RPC
  (batched), and the existing signer rule (D5, ERC-4337 included) decides who authorized each
  transfer. A Transfer event naming the wallet as sender is never taken as proof on its own.
- **Same sets as the consumer engine, minus contacts.** Trust = canonical-USDC, non-zero sends
  signed by the wallet, excluding anything that first arrived by planting (D10). Protected = trust
  plus verified, above-dust inbound senders (D14). Each entry is then classified with
  `classifyHistoryEntry`: suspected poisoning (planted and imitates a protected address), suspicious
  origin (planted, imitates nobody we can see), or normal.
- **Honest coverage.** If the explorer has more pages, the page says only the latest 50 were read.
  A receipt that can't be read leaves that transfer's signer unknown, so it can't create trust,
  and the page counts those. An explorer failure is an error, never an empty "clean" scan.
- **Gasless transfers show as "signed by someone else".** Much testnet USDC moves by
  `transferWithAuthorization` (EIP-3009), submitted by a relayer. Under D5 the relayer is the
  transaction's sender, so those sends don't count as payments the wallet made. That is
  conservative: it can miss protection, never create false trust. Recognising EIP-3009
  authorizations is a possible follow-up.

- **Its own limits, because a scan spends our RPC quota.** One scan is a Blockscout call plus up to
  50 receipt reads on `BASE_SEPOLIA_RPC_URL`, the RPC that also confirms payouts. So `/api/scan`
  doesn't share the vendor limiter: 5 scans a minute per IP, a global cap of 60 fresh scans a
  minute, and a 60-second cache per address (`src/server/scanGuard.ts`; repeats are served from the
  cache and don't count against the global cap). The limits live in memory, per server instance:
  on several serverless instances the effective limits are a small multiple of these. That is
  enough to stop a casual script from starving payout confirmation; a determined attacker with
  many IPs is a reason for a separate RPC key, not a stronger in-memory limiter.

**Observed on testnet (2026-12-08, not a measurement):** three busy wallets each had 19 to 27
planted-looking dust entries and no look-alikes of their real counterparties. Testnet wallets are
rarely targeted; a staged attack (S15) is the way to show a positive on stage.

## D34. Verified payees as onchain attestations (EAS)

**What.** A payee verified with a signature can be published as an **Ethereum Attestation Service**
attestation on Base Sepolia: the payer wallet attests that it verified the payee's wallet. Anyone can
check it on EAS Scan or onchain without trusting SafeSend's database. This is the first step towards
the "verify once, reuse everywhere" open question in the PRD (P2, S19).

**Contracts.** EAS `0x4200…0021` and SchemaRegistry `0x4200…0020` (OP Stack predeploys), read from
the chain on 2026-12-08 (EAS 1.4.1-beta.3). No SafeSend contract is deployed.

**Schema** (`src/payee/attestation.ts`): `bytes32 payeeRef, string method, uint64 verifiedAt,
bytes32 signatureHash`, no resolver, revocable. The UID is derived from it, and the first stamp ever
registers it in the same approval.

- **Recipient:** the verified wallet. **Attester:** the org's payer wallet.
- **No names onchain, and no way back to one.** `payeeRef` is
  `keccak256(salt ‖ "safesend:<orgId>:<payeeId>")`. Payee ids are slugs of names and the org id is
  public, so without the salt anyone could hash guessed names and match them. The salt is 32 random
  bytes the server makes the first time a payee is published, stores with the payee, and never
  returns in a public view. Stamps of the same payee share the salt, so they can be linked to each
  other (old and new wallet after a change), but not to a name. The payee's EIP-712 signature
  appears only as a hash.
- **Public and permanent.** A stamp publicly links the payer wallet to the payee wallet for anyone
  to see. Revoking marks it withdrawn; the record and the link stay onchain. The Publish panel says
  so before the payer signs.
- **Only signature verifications** can be published. A manual re-verification or seeded demo data
  can't claim the payee proved control of the wallet.

**Who sends it.** The payer clicks **Publish onchain** and approves in their own wallet. The server
holds no key (decided with the team on 2026-12-08). Same pattern as paying (D31): the server returns
the calls, and after mining it **reads the receipt itself**. It records the stamp only if the
canonical EAS contract emitted `Attested` for our schema, from the payer, to the payee's verified
wallet.

**Address changes.** When a stamped payee moves to a new wallet (two-key change or manual), the old
stamp is kept as **stale**. The dashboard shows "Old stamp still onchain" with **Revoke**, which
sends the EAS revoke from the payer wallet, confirmed from the receipt the same way. Both actions are
in the audit log.

**Not yet done:** no stamp has been published on testnet yet. That needs the payer wallet with a
little Base Sepolia ETH. Reading stamps back (for example a public "is this wallet verified by this
payer?" check through the EAS GraphQL indexer) is a follow-up.

## D35. "Was this you?" alerts on address changes

**Rule.** When a payee's verified wallet approves a move to a new address, or the payer re-verifies
one manually after a lost wallet, SafeSend sends the payee a **"Was this you?"** message with a link
(`/business/alert/:token`). If the payee answers **"No, this wasn't me"**:

- **Every payout to them is HOLD** (`PAYEE_FROZEN`). It's not releasable, and lookalikes still BLOCK
  first.
- **The waiting change is cancelled,** so the new wallet can't complete it.
- **Only the payer can unfreeze,** after calling the payee on a number they already had, with who and
  how logged.

"Yes, that was me" only records the answer.

**Why.** Key continuity (D26) stops an email from changing a wallet, but not someone holding the
payee's real phone, and not a payer talked into a manual re-verification. Banks text the customer
when a payee's details change for the same reason. The message goes to a **contact the payer already
had**, a channel the attacker doesn't control.

- **Demo outbox.** The demo sends no email or SMS (it would cost money and need contact data). The
  payer's dashboard shows the message that would be sent, with its link, behind the passcode. In
  production it would go to the payee's email or phone on file.
- **Tokens stay private.** The org state is public, so it carries only `frozen` and `alertsWaiting`.
  The tokens come from a passcode route, and the alert link is rate-limited like an invite.
- **Data.** `Payee.alerts` and `Payee.frozen` are stored with the payee (no new store methods).
  Alerts expire after 7 days and take one answer.
- **Audit.** Alert queued (demo outbox, nothing is sent), confirmed, reported and unfrozen are all
  logged.

**Open:** there is no contact field on payees yet, and email or SMS delivery is out of scope for the
demo. An alert on first verification isn't sent, since there is no previous address to protect.

## D36. A visual fingerprint for every address

**Rule.** Next to a full address, SafeSend shows a row of 8 colored cells derived from
`keccak256` of the **whole** lowercase address (`src/risk/fingerprint.ts`): 4 CDS spectrum hues
(blue, indigo, purple, pink) × 3 shades per cell, about 4.3 × 10⁸ combinations. It appears in the lookalike comparison (candidate
and verified address), the payee list (verified address) and each payout row.

**Why.** A lookalike is built to match the characters people check: the first and last few. Its
hash shares nothing with the real address, so its fingerprint looks completely different, and
people compare colors faster than 40 hex characters. Wallets and explorers use identicons for the
same reason.

- **A recognition aid, never a trust signal.** It never changes a decision: an address with a
  familiar-looking fingerprint is still checked character by character by the engine, and BLOCK
  still has no override. Color is never the only signal: the cells are `aria-hidden` and always sit
  next to the text address and the decision.
- **Not collision-proof.** An attacker could grind for a partial color match, but matching both
  ends of the text and 8 cells at once is far harder than matching the ends alone. We make no
  claim that it stops anything; it is an extra cue.
- **No status colors.** Green, red, yellow, orange and chartreuse mean Allow, Warn or Block
  elsewhere, and teal is the brand, so the fingerprint never uses them: a mostly green row on a
  blocked payout must not read as "safe". This costs combinations (about 4.3 × 10⁸, down from
  6.6 × 10¹¹), which is fine for a recognition aid; people tell hues apart, not 30 shades.
- **Visible in both color schemes.** The lightest shade is under 3:1 against the page in light and
  dark mode, so those cells get a 1 px border in the same hue's darkest shade used (5.4:1 or more).
  `AddressFingerprint.test.ts` checks every cell or its border against white, the brand surface,
  the CDS dark background and brand ink.
- **Case-insensitive,** like the addresses themselves: a checksummed and a lowercase copy of the
  same address get the same fingerprint.

## D37. Two people to release a large unusual amount

**Rule.** An unusual-amount HOLD (D11, D25) of **1,000 USDC or more** is released only when **two
different people** approve it (`TWO_PERSON_RELEASE_MIN`, `releaseComplete` in
`src/payee/payout.ts`). The first approver gives their name and the reason; the row stays HOLD as
`AMOUNT_NEEDS_SECOND_APPROVER` ("Approved by Carla, needs a second approver"). A second approver,
whose name differs ignoring case and spacing, completes the release. Below 1,000 USDC one approver
is still enough.

**Why.** The amount HOLD is the one HOLD a person can lift, so it is where social engineering
lands: a fake "CEO" email asking for an urgent prepayment needs only one convinced employee.
Requiring a second person ("four eyes", dual control) is the standard control for payments in
accounts payable, and it costs one more click only on large, unusual payouts.

- **Only the amount.** Two approvers release nothing else: an address that isn't verified stays
  HOLD, a frozen payee stays HOLD, and BLOCK still has no override.
- **Logged.** The first approval is its own audit entry (`payout-release-approved`); the release
  (`payout-released`) names both people. The same name twice is refused.
- **Honest limit: names, not accounts.** The demo has one passcode for the payer, so an approver is
  a typed name and one person could type two names. This is a process control with an audit trail,
  not an authenticated one. A production version would tie each approval to a separate signed-in
  user (or a separate wallet signature).
- **Eval.** B-13 now has two approvers (ALLOW); B-23 is one approver alone on a 10× amount (HOLD).

## D38. A risk dashboard from the audit log

**Rule.** `/business/insights` shows what the payout check decided: the number of checks, Allow,
Hold and Block with their share, the deciding reason of every HOLD and BLOCK ranked by frequency,
and the latest holds and blocks. It is computed in the browser from the public audit log's
`payout-decision` entries by a pure function (`summarizeDecisions` in `src/payee/insights.ts`), so
there is no new route, store method or data.

**Why.** A payments risk team watches what its controls are doing: which rule fires most, whether
blocks are rising, which payees keep getting held. The audit log already records every decision
with its reason codes; the dashboard makes it readable at a glance.

- **Checks, not payments.** Re-checking a row (after a release or a recovery) logs another
  decision, and the dashboard counts it. It says so on the page rather than guessing which entries
  are the same row.
- **No "money saved".** Like every number in this project (EVAL.md), these are the demo's own
  decisions, not fraud prevented, and the page says that too.
- **Form.** Stat tiles for the four headline numbers, ranked horizontal bars in one hue for the
  reasons (the decision is a labelled tag, never only a color), and a list for the latest stops.
  Each bar carries its count and share as text.
- **The deciding reason** is the first reason code, so a lookalike BLOCK counts once as a
  lookalike. Both lookalike codes share one label.

## D39. Basenames, display only

**Rule.** Next to a **verified** address, in the payee list and on ALLOW payout rows, SafeSend shows
the wallet's primary Basename (e.g. `karatum.basetest.eth`), labelled "(name chosen by the wallet
owner)", because the owner picked it and nobody vetted it. It is never shown for an unverified address, never makes an address trusted, and never changes a
decision.

**Why display only.** Anyone can register a Basename, including one that reads like a supplier's
("textiles-sucre.basetest.eth"). Showing a name next to an unverified or lookalike address would
make a scam look legitimate; letting a name grant trust would replace a signature with something
anyone can buy. Next to an address that already passed verification, though, a name the payee
chose is a familiar cue that helps a person recognize it.

**How the lookup works** (`src/risk/basename.ts`, `src/server/basenames.ts`, `GET /api/names`).
Contracts checked onchain on Base Sepolia on 2026-12-08:

- **Registry** `0x1493b2567056c2181630115660963E13A8E32735`: `owner(namehash("basetest.eth"))` is
  the Basenames BaseRegistrar `0xa0c70ec36c010b55e3c434d6c6ebeec50c705794`.
- **L2Resolver** `0x6533C94869D28fAA8dF77cc63f9e2b2D6Cf77eBA`: the resolver of registered names. It
  stores primary names under the ENSIP-11 reverse node for Base Sepolia's coin type,
  `namehash("<addr>.80014a34.reverse")` (0x80000000 | 84532). The older ReverseRegistrar's
  `80002105.reverse` nodes were empty for the wallets tested.
- **Forward check.** A reverse record is a claim anyone can write for their own address, naming
  any string. A name is shown only if the registry's resolver for that name returns the same
  address. Tested live: `karatum.basetest.eth` and `velvetvance.basetest.eth` round-trip; the USDC
  contract has no name.
- **Plain names only:** lowercase letters, digits and hyphens directly under `basetest.eth`. A name
  with Unicode (a Cyrillic "а" looks like "a") or another parent is not shown.
- **Failure is silent.** An RPC error or timeout means no name, never an error on screen. Results
  are cached for 10 minutes per server instance. The route takes at most 25 addresses and is
  rate-limited like the other open routes.

**Seeing it.** The demo's seeded payees use synthetic addresses with no names, so a name appears
only after a payee verifies with a wallet that has a primary `basetest.eth` name.

## D40. Presenter mode for the stage demo

_The steps and times below were replaced by D47._

**Rule.** `/business/present` (the **Present** link) is the talk track for a live demo (PRD B10):
five timed steps, each with the page to open, what to click and what to say, plus a rehearsal timer
with a target per step. The talk is 6:00 with 2:00 of slides, so the demo has at most 4:00; the
steps add up to 3:50 (verify the phone vendor 1:00, a lookalike blocked and the real supplier paid
instead 0:50, the stolen phone 0:50, pay the allowed rows 0:50, close 0:20). The wallet scan, the
risk dashboard, the two-person release, publishing onchain and the audit log are a **Q&A only**
list. The presenter keeps it on their own screen and opens each step's page in another tab or on
the projector. The arrow keys move between steps (never while typing in a field), and it carries
the presenter bar, so the passcode and **Reset demo** are on the same screen.

**Why.** A live demo in front of reviewers has one chance, and six minutes leaves room for one
story: verify, catch a lookalike, survive a stolen phone, pay. A written track keeps every claim
the one the docs can back and makes rehearsal measurable. Everything else waits for a question.

- **Staged before the talk:** `npm run presenter -- reset`, then `npm run presenter --
stage-cooling-off` adds a payee and moves it to a new address through the real change flow, so
  it is cooling off when the stolen-phone step starts. It uses two throwaway keys held in memory
  for that run and signs EIP-712 messages only: no transaction, nothing onchain. The "Was this
  you?" link is shown as a QR code in the payee's **Messages**, for the phone to scan.
- **Fallback:** the payment step has an "If it fails" note. If the wallet or network stalls, the
  presenter opens a payment made at rehearsal (`REHEARSAL_TX_HASH`); until one is recorded the page
  says so instead of linking a made-up hash.
- **The script is data** (`src/fixtures/presenterScript.ts`), and a test checks that every step's
  page (Q&A included) exists and that any figure it says out loud appears in the README, where it
  is sourced. A renamed page or an unsourced number fails CI.
- **It closes honestly:** testnet prototype, synthetic evaluation numbers, "helps catch", never
  "stops" (a test checks the words).

## D42. The sample batch fits what the payer can pay

The deployed demo pays real (testnet) USDC, so the sample batch has to fit the payer wallet's
balance. `DEMO_BATCH_TOTAL_USDC` (server-side, default 24) caps the batch's total.

- **One scale for the rows and the history.** Every amount in the 9,670 USDC full-size batch, and
  Café Yungas's seeded payment history, is multiplied by `cap / 9,670`. The amount rule (D11, D25)
  compares ratios, so each row gets the same decision at any scale; a test checks this at full size,
  24 and 60 USDC.
- **Amounts look like invoices:** rounded down to cents (2.97, 0.64, 5.95), so the total never
  exceeds the cap (23.95 at 24).
- **Served by the server** (`GET /api/payee/sample-batch`), because the seed and the batch must use
  the same setting.
- **The two-person threshold doesn't scale.** Two approvers are needed from 1,000 USDC (D37), a
  policy amount, not a demo one. Scaled to the cap, the "URGENT prepayment" row (5.95 USDC at 24)
  needs only one approver. To show the two-person release, add a full-size row by hand (the e2e
  test does this with 2,400 USDC to Café Yungas); it's for the release only, not for paying.
- **Changing the cap needs a demo reset**, so the seeded history matches the new scale. A reset
  also clears payees added since; onchain transactions stay on the explorer.

## D43. Brand v3: the kit, the theme, and honest decision labels

**The kit** lives in `SafeSend-brand/` as the source of truth, kept byte for byte (it is in
`.prettierignore`). The images are copied to `public/brand/`; the favicon, SVG icon and Apple
touch icon use the app router file conventions in `src/app/`. Two deliberate edits to VOICE.md's
decisions table: it names both middle states, and WARN's line is "Confirm the characters SafeSend
asks for before you send." (below).

**Theme, not overrides.** Teal, ink and surface are mapped onto the CDS theme
(`src/config/theme.ts`), CDS's supported way to restyle; no component internals are overridden.
The colors are literal values mirrored from `brand-tokens.css` because CDS blends hover and pressed
states in JavaScript, which a `var()` cannot feed; `brand.test.ts` fails if they drift. Allow, Warn
and Block reach the CDS positive, warning and negative tokens, never teal. The kit has no dark
status colors, so dark mode keeps CDS's. Derived values, not kit colors: two mixes (a light
primary line and a dark primary wash) and dark muted text, raised to `rgb(160,170,176)` because
ink is lighter than the CDS dark background and axe measured the old gray at 4.36:1 on pressed
rows (now 6.99:1 there, 7.52:1 on ink).

**Labels by meaning, not by kit wording alone.** Payout HOLD is "Needs approval": a teammate or
the old wallet resolves it. Consumer WARN is "Confirm first": nobody else approves, the user
confirms (D8). Its line names the characters, so it shows only with the middle-characters
confirmation, never with the checkbox. A row shows VOICE's one-liner only where it is true for that
row: ALLOW says "Signed by the owner" only for a signature (manual and seeded payees say they
weren't signed); HOLD names an approver only for a changed address or an unusual amount; BLOCK says
"not the payee you verified" only when the address differs. The consumer ALLOW keeps "Ready to
send" (a trusted contact is not a payee who signed), and the lookalike line ("looks like one you
trust") is not shown when the imitated address is an inbound sender, which is protected but not
trusted (D14). Decision codes, API responses and test IDs are unchanged.

**The D32–D40 screens.** Holds an approval can't clear get their own line, under the same rule:
cooling-off says "New address. Payable from <UTC time> if the payee doesn't report it." (D32), a
release waiting for its second approver says a second teammate has to approve it (D37), and a
frozen payee says the payee reported the change and to call them before unfreezing (D35). All
three are HOLD, so they show "Needs approval". The risk dashboard uses the decision badges. States
that aren't a send decision (a scan finding, "Cooling off", "Payouts frozen", an alert's answer,
an old onchain stamp) use `StatusBadge`: the same status colors with their own words, so they
never borrow a decision's label. The fingerprint palette (D36) already avoids the status hues and
the brand teal.

## D44. Homepage, header and Block view

**One header for the main pages** (Payouts, Payees, Audit, Risk dashboard, Demo). On a phone the
links and the color toggle move into a menu built on CDS's `PopoverPanel`, which moves focus in,
keeps it there, and gives it back on Escape. The current page is bold, underlined and
`aria-current`, not only colored. Wallet scan, API and Present stay in a small second row. The
vendor's pages (verify, change, alert) have no links: the payer's dashboard isn't theirs.

**The homepage runs the real policy.** The hero's three decisions and the "Paste any address" check
both call `src/payee/` in the browser, against the seeded payees: no wallet, no request. A seeded
payee still says "not signed by the owner" (D43). The lookalike button there says "Use [name]'s
verified address instead", because that page sends nothing. The hero's badges have no icon, so the
icon font stays off first paint (D20).

**The two test counts** are written by hand in `src/config/proof.ts` from a real run, with its
date. The browser count is runs, not tests: each test runs on desktop and on a Pixel 7.

**The Block view.** A blocked payout shows why without a click, and "Send to [name] instead" comes
right after the comparison. Both addresses are large and never wrap, so each character sits above
its counterpart, with its fingerprint next to it. Characters that differ are bold and underlined in
both, and tinted in the suspect one. The heading is "This send is blocked": SafeSend's copy doesn't
claim to stop anything.

**Status colors** are for decisions and risk states only, always with words, so the Testnet tag is
gray and the CDS illustrations are recolored through the theme. `applyTheme` also draws them from
our own bundle instead of Coinbase's CDN.

## D45. The demo on bad Wi-Fi

**Rule.** A slow or missing service gets a plain message, never a blank screen or an endless
spinner. The homepage paste check and the sample batch work with no network at all. What needs what
is in [DEMO.md](DEMO.md).

- **Every request has a time limit** (`src/lib/request.ts`), and says whether it was offline, slow, a
  server problem or a refusal. If a change timed out, it says it may have gone through.
- **The sample batch can be checked in the browser,** with the same policy code, when the server
  doesn't answer or nobody typed a passcode (so a judge can try it from a phone). The page says so:
  it's checked against the demo's _starting_ payees, it isn't in the audit log, and it can't be
  paid. Only the sample rows qualify. A CSV needs the server's real payees, and a refusal from the
  server is an answer, so neither is worked around.
- **The stage pages can be saved on one device,** from a button on `/business/present`. It registers a
  small service worker (`public/sw.js`). Nobody else gets it: a service worker on every visitor's
  phone is a way to serve an old version for weeks. It never saves `/api` or a vendor's page, so a
  decision or an audit entry is never stale.
- **Two server bugs found on the way.** A failed first connection to Upstash was remembered, so every
  later request on that server failed too. And a hanging one had no time limit. Now it retries once,
  gives up after 4 seconds, and the page gets a 503 that says the database didn't answer.

## D46. Phones and loading

- **44 px targets** on every page of the stage path, and no sideways scrolling, at Pixel 7, iPhone 15
  and iPhone SE sizes (`e2e/phone.spec.ts`). CDS's compact buttons are 40 px tall, so they get a
  minimum height.
- **Loading the sample batch scrolls to it** on a phone. The rows used to appear below the form, off
  screen. The presenter's passcode box moved below the batch.
- **The demo clip and its poster load only when they're nearly in view,** and the address font isn't
  preloaded. The poster is _not_ preloaded: it's below the fold, so that would slow the headline,
  which is the largest thing painted.

## D47. The stage demo opens on the paste check

Replaces D40's steps. The demo opens with the fastest thing to understand, a lookalike that gets "Do
not send", then the batch, the blocked row, the "new wallet" email and the audit log: 2:55, under a
limit of 3:15. Verifying by phone, the stolen phone and the onchain payment moved to Q&A, because
each needs a wallet and a good connection. The times are estimates until it's rehearsed; a test
checks each step leaves enough time to say its words.

**The attack staging script (S15) has only a dry run.** `npm run stage-attack` simulates a zero-value
`transferFrom` in which our own payer is the victim. It holds no key and has no option to send.
