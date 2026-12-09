# SafeSend Payee Check: PRD

> **Status:** testnet prototype (Base Sepolia). Payees, verification, address changes, the payout
> check, the API and the audit log work in the demo; paying the allowed rows is built (S13) and
> waits for its first testnet payment. Nothing
> here has been measured with real customers. The consumer send flow that came first is documented
> in `docs/PRD-consumer.md`.

## Summary

SafeSend Payee Check is **Confirmation of Payee for stablecoin payouts**. A business invites each
payee to prove, with a free signature, that they control their wallet. Every payout row is then
checked before anything is sent: **ALLOW** (verified payee, exact verified address), **HOLD** (a
person must resolve it first) or **BLOCK** (a lookalike of a verified payee or an invalid
destination; no override). A verified address only changes when the old wallet approves and the new
wallet signs too. An email can say "we changed our wallet"; it can't produce that signature.

## Problem

- **Stablecoin payouts are irreversible,** and the providers put the check on the business: "verify
  the wallet address and blockchain network with the recipient" (Stripe), "Always verify the
  recipient wallet address and network before initiating a transfer" (Airwallex). Sources and quotes
  in `docs/MARKET.md` and `docs/BUSINESS.md`.
- **Finance teams paste addresses** from spreadsheets, invoices and emails. A changed address in an
  email looks the same as a real change.
- **Address poisoning targets copied addresses.** Carnegie Mellon researchers measured about 270
  million poisoning attacks against 17 million victims on Ethereum and BSC, with at least $83.8
  million lost ([arXiv 2501.16681](https://arxiv.org/abs/2501.16681)).
- **Hypothesis:** the "we changed our bank details" fraud that costs businesses billions on bank
  payments will move to wallet addresses as businesses pay in stablecoins. The FBI's 2025 numbers
  cover business email compromise overall, not this variant yet (`docs/BUSINESS.md`).

## Why now

- **Bolivia is shifting to dollar stablecoins.** During the dollar shortage, people are moving savings
  into USDC and getting paid in it, including contractors paid by US companies. Many are first-time
  users.
- **Stablecoins and payments are a 2026 priority for Coinbase.** Brian Armstrong listed "scaling
  stablecoins and payments" as one of the company's three priorities for 2026
  ([Yahoo Finance, January 2026](https://finance.yahoo.com/news/coinbase-plans-one-exchange-crypto-150515140.html)).
- **B2B is the growing use.** A survey by Artemis with Castle Island and Dragonfly estimated B2B
  stablecoin payments at a $36 billion annual run rate in early 2025
  ([The Block](https://www.theblock.co/post/356231/b2b-stablecoin-payments-surge-to-36-billion-annual-pace-survey-finds)).

## Personas

**Carla, AP lead at a 40-person US importer, paying 25 suppliers in USDC.** She runs a payout batch
twice a month from a spreadsheet. Suppliers send invoices by email, sometimes with "new banking
details". She answers to a controller who wants evidence that each payment went to the right
supplier. She is not a crypto expert and has no time to check 42-character addresses by hand.

**Daniela, a contractor in Santa Cruz, Bolivia, who gets paid.** She designs for a US client and is
paid in USDC to a Coinbase smart wallet on her phone. She wants to be paid on time without
paperwork, and she does not want a scammer's "new wallet" email to redirect her pay.

## Goals and non-goals

**Goals**

1. Prove payee wallet control once, with a free signature on the payee's phone (smart wallets
   included).
2. Make an address change impossible to complete by email alone: both the old and the new wallet
   sign.
3. Give every payout row one clear decision with plain-language reasons, before anything is sent.
4. Block lookalikes of verified payees with the character comparison and a one-click recovery.
5. Leave evidence: an append-only audit log a controller can export.
6. Work in front of any payout tool via one API call.

**Non-goals:** mainnet writes or real money, custody, real user accounts or authentication (one
demo organization, labelled), KYC, our own smart contract, other chains. Not a replacement for
sanctions screening.

## User journeys

1. **Verify a new supplier.** Carla adds "Textiles Sucre SRL" and sends the link (or shows the QR
   code). The supplier opens it on a phone, connects a wallet and signs. The row turns Verified on
   Carla's screen.
2. **Run the batch.** Carla uploads the CSV. Most rows are Allow. A lookalike is Block with the
   comparison and "Pay Textiles Sucre SRL at their verified address instead". An emailed "new
   wallet" is Hold: "This isn't the address Café Yungas verified. An email can't change this. Ask
   Café Yungas to approve the change from their verified wallet."
3. **A real address change.** Daniela gets a new wallet. Carla sends a change link; Daniela approves
   from her current wallet, then verifies the new one. Payouts move only after both signatures.
4. **Lost wallet.** Daniela's phone is gone. Carla calls her on the number on file and re-verifies
   manually, with a note. The payee shows "Verified manually (weaker)", and it's logged.
5. **An unusual amount.** A supplier asks for 10× the usual amount. It's held; Carla's controller
   releases it with a note, which is logged.
6. **A payout platform integrates.** It calls `POST /api/v1/check` before each send and only sends on
   ALLOW.

## Requirements

Priority: **P0** in the demo now; **P1** next (execution, storage, the stage demo); **P2** later.

| ID  | Priority | Requirement                                                                                                                                                                                                | Where                                             |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| B1  | P0       | Payee verification by EIP-712 signature, including ERC-1271 and ERC-6492 smart wallets; one-time links with nonce and expiry                                                                               | D25, D26, `src/payee/`, `src/server/signature.ts` |
| B2  | P0       | Address change needs the current verified key, then the new key; a manual path for lost keys, marked weaker                                                                                                | D26, D28                                          |
| B3  | P0       | Payout check per row: ALLOW / HOLD / BLOCK with reasons; BLOCK reuses the lookalike engine with verified payees as anchors; per-payee amount rule; only an amount HOLD can be released, with a logged note | D25, D29, `src/payee/payout.ts`                   |
| B4  | P0       | CSV upload, manual rows, problems by line                                                                                                                                                                  | D29                                               |
| B5  | P0       | `POST /api/v1/check`, read-only, documented at `/business/api`                                                                                                                                             | D29                                               |
| B6  | P0       | Append-only audit log with engine version, CSV export (injection-safe)                                                                                                                                     | D29                                               |
| B7  | P0       | Accessibility: keyboard-only, screen-reader announcements, axe on every page, phone widths                                                                                                                 | D19 and the e2e suite                             |
| B8  | P1       | Pay every ALLOW row from the payer's wallet, re-verified before signing, with per-row status: one approval when the wallet can batch (EIP-5792), otherwise one per row, stated before signing              | S13, D41                                          |
| B9  | P1       | Shared storage (Upstash Redis) so a phone and a projector see the same state                                                                                                                               | S13 pause                                         |
| B10 | P1       | The stage demo: presenter route, live attack, rehearsal mode                                                                                                                                               | S15, S16                                          |
| B11 | P1       | WalletConnect for any mobile wallet                                                                                                                                                                        | Next slice (D41)                                  |
| B12 | P2       | Read-only threat feed of suspected poisoning on Base mainnet                                                                                                                                               | S18                                               |
| B13 | P2       | Portable verifications as onchain attestations (EAS)                                                                                                                                                       | S19                                               |

**Non-functional:** testnet only; secrets server-side (`DEMO_ADMIN_KEY`, `BASE_SEPOLIA_RPC_URL`, the Upstash token);
rate limits that survive a room of phones on one Wi-Fi (D27); every number in docs cited or labelled
as a hypothesis.

## Success metrics (for a pilot; not measured)

**Primary**

- **Verified-payee coverage:** the share of payout volume going to verified payees.
- **Interceptions:** HOLDs and BLOCKs later confirmed as fraud or error, by reason.

**Counter-metrics**

- **False holds:** HOLDs that turn out to be legitimate, and the time to resolve them.
- **Payee verification completion and time:** links sent vs. signed.
- **Release rate:** amount HOLDs released (too high means the rule is noise).

**Guardrail:** no increase in late payments to suppliers attributable to Payee Check.

## Pilot design (for a real launch)

- One payout or payroll platform serving Latin American contractors, in shadow mode first: decisions
  are logged but don't stop payouts, to measure false holds before enforcing.
- Then enforce BLOCK and the address-change HOLD, keeping the amount rule in shadow mode until its
  false-hold rate is known.

## Risks

See `docs/BUSINESS.md` (incumbents, payee participation, social engineering) and `docs/MARKET.md`
(where SafeSend is weaker).

## Open questions

- **Storage and persistence** for real organizations (Upstash in the demo).
- **Payee identity:** a signature proves control of a wallet, not who the person is. Should a
  verification also bind to an email or phone the payer already has?
- **Shared verification across payers** (a payee verified once, reused by the next payer): the
  network effect in `docs/BUSINESS.md`, with its own consent and threat model. EAS attestations (P2)
  are one way.
- **Holdout v3** for any claim about the lookalike rule's performance (`docs/EVAL.md`).
