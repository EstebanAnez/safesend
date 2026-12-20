# SafeSend Payee Check

**Confirmation of Payee for stablecoin payouts.** A business invites each payee to prove, with a free
signature, that they control their wallet. Then every payout row is checked before anything is
sent: **Verified payee**, **Needs approval** or **Do not send**, with the reason.

An email can say "we changed our wallet", but it can't produce a signature from the vendor's
previously verified address. SafeSend requires that signature for any address change.

> **Testnet prototype.** Base Sepolia only, one fictional demo organization, synthetic data. Nothing
> on the live site moves real money. Paying the allowed rows (testnet USDC, one approval) is built
> and tested against mocks; it has not yet made its first onchain payment.

**Live:** [safesend-one.vercel.app/business](https://safesend-one.vercel.app/business) (Payee
Check) and [/demo](https://safesend-one.vercel.app/demo) (the consumer engine it builds on).

![Payout check: three rows to verified payees, four that need approval, and a lookalike of a verified supplier marked Do not send, with a character comparison and a one-click recovery](docs/screenshots/s12-payout-check.png)

## The problem

- **Stablecoin payouts are irreversible, and the check is on the business.** Stripe's docs: "verify
  the wallet address and blockchain network with the recipient." Airwallex: "Always verify the
  recipient wallet address and network before initiating a transfer," because a wrong address means
  "the irreversible loss of funds." Sources in [docs/MARKET.md](docs/MARKET.md).
- **Finance teams paste addresses** from spreadsheets, invoices and emails, so a "we updated our
  wallet" email looks like a real change.
- **Lookalike addresses are a measured, large-scale attack.** Researchers at Carnegie Mellon counted
  about **270 million** address-poisoning attacks targeting **17 million** victims on Ethereum and
  BSC, with at least **$83.8 million** lost (Tsuchiya et al., "Blockchain Address Poisoning",
  [arXiv 2501.16681](https://arxiv.org/abs/2501.16681)). Single victims lost **$50 million**
  (December 2025) and **$12.2 million** (January 2026), the latter by copying the wrong address from
  their transaction history, per Scam Sniffer
  ([via Cointelegraph, February 2026](https://cointelegraph.com/news/over-62m-lost-address-poisoning-since-december-scam-sniffer)).
- **Hypothesis:** the "we changed our bank details" fraud behind business email compromise (about
  $3 billion in 2025 losses per the FBI) will move to wallet addresses as businesses pay in
  stablecoins. That variant isn't measured yet ([docs/BUSINESS.md](docs/BUSINESS.md)).

## What Payee Check does

1. **Verify each payee once.** A link or QR code; the payee connects a wallet on their phone and signs
   a free EIP-712 message, with no transaction. Smart wallets work too, including a Coinbase smart
   wallet created minutes earlier and never deployed (ERC-6492). A name never makes an address
   trusted on its own.
2. **Change an address only with both keys.** The verified wallet approves the new address, then the
   new wallet verifies. A lost wallet has a manual path that needs who confirmed it and how, and it's
   shown as weaker.
3. **Check every payout row,** from a CSV or typed in:

| Decision           | When                                                                                                                                                                                                                      | Can it be released?                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Verified payee** | A verified payee at the exact address they verified                                                                                                                                                                       | n/a                                                                                          |
| **Needs approval** | Unknown or unverified payee; an address that isn't the verified one ("An email can't change this"); a new address in its 48-hour cooling-off after a change; a payee who reported a change as "not me"; an unusual amount | Only the amount, by an approver with a logged note (two different approvers from 1,000 USDC) |
| **Do not send**    | A lookalike of any verified payee (with the character comparison), or an invalid destination                                                                                                                              | **Never.** One click pays the verified address instead                                       |

4. **An API any payout tool can call** before it sends: `POST /api/v1/check`
   ([/business/api](https://safesend-one.vercel.app/business/api)).
5. **An audit log** of every verification, change, decision (with the engine version) and release,
   exportable as CSV.
6. **"Was this you?" alerts:** an address change (or a manual re-verification) sends the payee a
   message with a link. If they answer "this wasn't me", their payouts freeze until the payer calls
   them (D35). The demo shows the message on the dashboard instead of emailing it.
7. **A wallet scan** ([/business/scan](https://safesend-one.vercel.app/business/scan)): paste any
   Base Sepolia wallet and see who it verifiably paid and which entries in its real history are
   planted look-alikes (dust, 0 USDC transfers, fake tokens), read from the chain (D33).
8. **Onchain verification stamps** (optional): the payer can publish a verified payee as an
   Ethereum Attestation Service attestation on Base Sepolia, so anyone can check it without trusting
   SafeSend, and revoke it when the payee changes wallets (D34). No names go onchain (the payee is a
   salted hash), but the stamp publicly and permanently links the payer and payee wallets.
9. **A color fingerprint for every address** (D36): 8 cells from a hash of the whole address, so a
   lookalike that copies the first and last characters still looks different at a glance.
10. **Basenames, display only** (D39): a verified wallet's `basetest.eth` name is shown next to it
    (after a forward check), never next to an unverified address, and never as a reason to trust.
11. **A risk dashboard** ([/business/insights](https://safesend-one.vercel.app/business/insights),
    D38): how many checks were allowed, held and blocked, which rule caught them, and the latest
    holds and blocks, all from the audit log.
12. **Presenter mode** ([/business/present](https://safesend-one.vercel.app/business/present),
    D40): the live demo’s talk track, step by step, with a
    rehearsal timer, what to do on bad Wi-Fi and a Q&A list ([docs/DEMO.md](docs/DEMO.md)).

## How it compares

Wallets (MetaMask, Trust Wallet) and security vendors (Blockaid, Web3 Antivirus) detect lookalikes.
WalletConnect already verifies wallet ownership with a signature and keeps an audit record. Stripe
protects wallet changes with identity checks inside Stripe. What none of the pages we read describe
is **requiring the previously verified key for an address change**, or **lookalike checks against a
payer's own verified payees**. That's SafeSend's contribution, and it's also where SafeSend is weaker
(no network-wide threat data, a prototype, one chain). The full table with sources:
[docs/MARKET.md](docs/MARKET.md). The business case: [docs/BUSINESS.md](docs/BUSINESS.md).

## Why I built this

I'm Esteban Anez, from Santa Cruz, Bolivia, and an MBA/MSBA student at the University of Kansas.
During Bolivia's dollar shortage, people are moving their savings into dollar stablecoins. Many are
new to crypto and send money to family every month, which makes them prime targets for a scam
that exploits copying an address from history. SafeSend is my attempt at the send screen I'd want
my own family to use. [linkedin.com/in/esteban-anez](https://www.linkedin.com/in/esteban-anez)

## The engine: the consumer demo

Payee Check is built on SafeSend's first product, a consumer send screen that detects lookalike
recipients by tracking where every address in a person's history came from. Its lookalike rule and
BLOCK policy now run inside every payout check. The consumer demo stays live at
[/demo](https://safesend-one.vercel.app/demo).

![Dust poisoning: the planted entry is hidden, sending to it is blocked with a character comparison, and one click recovers to the real contact](docs/screenshots/demo.gif)

### What the engine does

1. **Tracks provenance.** Every address in history is labeled by how it got there: a transfer the
   user signed (including through a Coinbase Smart Wallet, D5), a verified inbound payment, or a
   planting technique.
2. **Separates trust from protection** (D14). Only contacts, signer-confirmed past recipients and
   SafeSend-recorded test sends can be sent to without friction. A wider set (including people who
   have paid you) is _protected_: lookalikes of it are caught.
3. **Decides at send time,** with one of three outcomes:

| Decision  | When                                                                                                                                      | What the user does                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **ALLOW** | An exact trusted address, no other signal                                                                                                 | Sends                                                                                   |
| **WARN**  | A new recipient or an unusual amount                                                                                                      | Confirms in proportion: a checkbox for small first sends, otherwise 4 middle characters |
| **BLOCK** | Any lookalike of someone you know or have been paid by, planted or not (D23), or a structural error (wrong network, token contract, self) | Can't send. One click to the real contact instead. **No override anywhere**             |

The middle-character confirmation never uses the first or last characters, because those are
exactly what a lookalike is built to match (D8). If a lookalike really is a different person, the
only path is to add them as a contact: the full address entered twice and confirmed by phone
(D16). The blocked send never resumes.

### Next to a wallet's own tools

Coinbase already offers an address book and address allowlisting. Those help when people use
them. SafeSend's contribution is for the moment they don't:

- **Provenance for every history entry:** how each address got there (a payment you signed, a
  verified inbound payment, or dust, zero-value and counterfeit planting).
- **An explainable decision at send time:** ALLOW, WARN or BLOCK, with the reason and a
  character comparison readable in two seconds.
- **Recovery UX:** a blocked send is one click away from the real contact, with no override.

### Try the scenarios

`/demo` lists eight scenarios from the point of view of Daniela, who lives in Santa Cruz,
Bolivia, receives USDC from her son in Kansas and sends some to her sister.

| Scenario                    | What happens                                                             |
| --------------------------- | ------------------------------------------------------------------------ |
| Clean wallet                | Paying her sister as usual: no friction                                  |
| Dust poisoning              | A tiny transfer plants a fake "Lucía" next to her real payment: BLOCK    |
| Zero-value poisoning        | A fake "you sent 0 USDC to your landlord" entry appears: BLOCK           |
| Counterfeit USDC            | A fake token called "USDC" arrives from a lookalike of Lucía: BLOCK      |
| "My address changed"        | A message with Lucía's "new wallet", nothing planted in history: BLOCK   |
| New recipient, large amount | A first payment of 200 USDC: middle-character WARN and a test-send nudge |
| Unusual amount              | 400 USDC to her sister, who usually gets 40 to 50: WARN                  |
| Pasanaku (savings group)    | A new group member every month, without warning fatigue (group contacts) |

Each scenario page also has a demo control to simulate a slow, failing or empty history source.

### How well does the engine work?

**All numbers are synthetic.** They describe how the rules behave on hand-written cases, not fraud
prevented or money saved. Details, every case and every caveat: [docs/EVAL.md](docs/EVAL.md).

Current policy (every lookalike is a BLOCK, D23), **post-hoc** on both holdouts:

| Holdout                                   | Attacks blocked             | Legitimate sends blocked | Legit middle-character WARN |
| ----------------------------------------- | --------------------------- | ------------------------ | --------------------------- |
| v1 (20 attacks, 20 legitimate)            | 20 of 20 (100%, CI 84–100%) | 6 of 20                  | 3 of 20                     |
| v2 (15 + 15; 10 cases written by Esteban) | 14 of 15 (93%, CI 70–99%)   | 1 of 15                  | 3 of 15                     |

- **Post-hoc means optimistic.** Both holdouts had been seen before this policy and the shipped
  lookalike rule were chosen. **A clean claim needs a new holdout (v3)**, written and frozen
  before it runs.
- **The cost is visible on purpose.** The legitimate BLOCKs are deliberate coincidental overlaps
  (for example, a cousin whose address happens to share 3 + 4 characters with Lucía's). The
  holdouts over-sample them to probe the boundary; the base-rate math puts them at about 1 in
  290,000 first sends for someone with 20 protected addresses
  ([RISK_MODEL.md](docs/RISK_MODEL.md)).
- **At this sample size, differences of one or two cases are not meaningful.**
- **Known gap:** with history unavailable, past recipients can't be compared against (V2-C10). The
  "my address changed" gap (V2-C05) was closed by D23.

## Quality

- **Accessibility:** the full consumer journey is tested with the keyboard alone, and every Payee
  Check page passes axe (WCAG 2.2 AA) on desktop and phone widths. Focus moves to each new panel,
  decisions and verifications are announced to screen readers, and motion follows
  `prefers-reduced-motion` (D19).
- **Architecture rules are lint-enforced:** the risk engine (`src/risk/`) and the Payee Check policy
  (`src/payee/`) are pure, the server layer (`src/server/`, which holds secrets) is reachable only
  from API routes, components never touch the network, and there is no `any`.
- **Tests:** 434 unit and component tests (Vitest, rendering real CDS), 117 browser test runs (Playwright
  with axe, desktop and Pixel 7), and an eval regression check in CI.
- **Security:** payer actions need a server-side presenter passcode; vendor routes are rate-limited
  per IP and per link; one-time links with nonces; the audit CSV neutralises spreadsheet formulas.

## Run it

Requires Node 22+.

```sh
npm ci
npm run dev          # http://localhost:3000, then open /business or /demo
```

| Script                              | What it does                                                               |
| ----------------------------------- | -------------------------------------------------------------------------- |
| `npm run ci`                        | Format check, lint, typecheck, unit tests, eval regression                 |
| `npm run build && npm run test:e2e` | Playwright e2e plus axe, desktop and phone                                 |
| `npm run eval`                      | Evaluate the rules on the holdouts and the business dev set                |
| `npm run stage-attack`              | Dry run only: show how a lookalike would be staged on testnet              |
| `npm run check:6492`                | Verify an undeployed smart-wallet signature against `BASE_SEPOLIA_RPC_URL` |

Server-only environment variables (none are `NEXT_PUBLIC_`):

- `DEMO_ADMIN_KEY`: the presenter passcode (optional locally).
- `BASE_SEPOLIA_RPC_URL`: smart-wallet signature checks and reading payout receipts (locally the
  public RPC is used without it).
- `DEMO_PAYER_ADDRESS`: the demo org's payer wallet (a public address; a synthetic placeholder
  without it).
- `DEMO_BATCH_TOTAL_USDC`: the most the sample batch adds up to (default 24), so the payer can
  pay it (D42).
- `KV_REST_API_URL` and `KV_REST_API_TOKEN`: Upstash Redis, used only on Vercel Production. Local
  runs, tests and previews use memory.

## Built with

Next.js 15 (App Router), React 19, TypeScript (strict), the
[Coinbase Design System](https://github.com/coinbase/cds) (`@coinbase/cds-web`), viem and wagmi
with Base Account on Base Sepolia (chain 84532, canonical USDC
`0x036CbD53842c5426634e7929541eC2318f3dCF7e`).

## Project layout

```
src/
  app/                 Routes: /business (Payee Check), /demo (engine), /api (route handlers)
  components/          UI built from CDS. No network access (lint-enforced)
  hooks/               The only bridge from UI to the API and the wallet
  payee/               Pure Payee Check policy: EIP-712, verification, key continuity, payouts
  risk/                Pure decision engine: parsing, comparison, policy, re-verification
  server/              Store, signature verification, chain client (API routes only)
  domain/, config/     Shared types; chain id and canonical USDC (single source of truth)
  fixtures/            Deterministic demo data
eval/                  Frozen holdouts, dev sets (consumer and business), reports, CI baseline
e2e/                   Playwright and axe
docs/                  PRD, MARKET, BUSINESS, RISK_MODEL, EVAL, DECISIONS
```

## How this was built

**How AI was used.** This note covers my work; Ameya's is in Ameya's own pull requests.

- **What I decided.** The problem, the pivot from a consumer wallet to payouts, and the rules: a
  lookalike is blocked with no override, what counts as trust, and group contacts. I also wrote 10 of the
  30 cases in the second evaluation set, which was frozen before anything ran on it.
- **What Claude wrote.** Most of the code, tests and docs, through Claude Code, one slice and one pull
  request at a time, from my specs.
- **How it was checked.** Every pull request has to pass formatting, lint, types, unit tests, the
  evaluation and browser tests with accessibility checks before it merges. I set pause points: Claude
  can't make an onchain transaction, change a deployment setting or spend money without asking me.
- **What that doesn't prove.** Claude wrote most of the tests too, so they can share its blind spots. No
  one outside the team has audited the code, and the first real wallet payment hasn't been made yet.

The reasoning behind each decision is in [docs/DECISIONS.md](docs/DECISIONS.md).

## Read more

- [docs/PRD.md](docs/PRD.md): Payee Check: personas (Carla and Daniela), requirements, metrics.
- [docs/MARKET.md](docs/MARKET.md): comparison with wallets, security vendors and payout providers,
  with sources, and where SafeSend is weaker.
- [docs/BUSINESS.md](docs/BUSINESS.md): customers, pricing and go-to-market hypotheses, risks.
- [docs/RISK_MODEL.md](docs/RISK_MODEL.md) and [docs/EVAL.md](docs/EVAL.md): the engine's policy,
  base-rate math and evaluation.
- [docs/DECISIONS.md](docs/DECISIONS.md): every decision and why.
- [docs/DEMO.md](docs/DEMO.md): the timed stage script, and what happens on bad Wi-Fi.
- [docs/PRD-consumer.md](docs/PRD-consumer.md): the consumer product the engine came from.

## Status

Done: the engine, its evaluation and consumer demo; Payee Check verification, address changes, the
payout check, the API, the audit log and the stage demo. Next: the first real testnet payment.

## Contributors

SafeSend is the KUBI (KU Blockchain Institute) Accelerator capstone of
[Esteban Anez](https://github.com/EstebanAnez) and [Ameya](https://github.com/ameya-d5). It started
as Esteban's consumer send screen in November 2026
([v1.0](https://github.com/EstebanAnez/safesend/releases/tag/v1.0-solo)). Ameya added the cooling-off
period, wallet scan, onchain stamps, "Was this you?" alerts, address fingerprints, two-person
approval, risk dashboard, Basenames and presenter mode (D32 to D40).
