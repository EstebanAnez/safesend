# Business case: SafeSend Payee Check

> A capstone prototype, not a company. Facts are cited; everything else is labelled
> **Hypothesis** and would need customer interviews or a pilot to test. No revenue, customer
> counts or pilots exist.

## The need

- **Stablecoin payouts are irreversible, and the providers say so.** Airwallex's docs: "Sending
  stablecoins to an incorrect wallet address or unsupported network will result in the irreversible
  loss of funds" [1].
- **Today the check is on the business.** Stripe's docs say to "verify the wallet address and
  blockchain network with the recipient" before a payout [2]; Airwallex says "Always verify the
  recipient wallet address and network before initiating a transfer" [1]. Neither describes a
  shared mechanism to prove the payee controls the wallet.
- **Payment redirection fraud is already large for bank payments.** The FBI's 2025 Internet Crime
  Report put business email compromise at $3 billion in losses, per the ABA Banking Journal's
  summary [3]. Banks answered the bank-account version with services like Confirmation of
  Payee [4].
- **Hypothesis:** as businesses pay in stablecoins, the same "we changed our details" fraud will
  target wallet addresses. The sources read do **not** yet measure BEC that redirects to crypto
  wallets [3], so this is a reasoned expectation, not a finding.
- **Address poisoning is measured and costly.** Researchers at Carnegie Mellon counted about 270
  million address-poisoning attacks against 17 million victims on Ethereum and BSC, with at least
  $83.8 million lost [5].
  Payee Check reuses SafeSend's lookalike engine against a payer's verified payees.

## Market size (one cited estimate)

- A survey by Artemis, co-authored with Castle Island and Dragonfly, of 31 stablecoin payment firms
  estimated **B2B stablecoin payments at a $36 billion annual run rate**, with B2B volume "over $3.0
  billion" per month by early 2025, as reported by The Block (May 29, 2025) [6].
- It's a survey-based estimate of payment volume, not of spending on payment security. SafeSend's
  addressable market would be a fraction of the platforms and businesses behind that volume. **We
  don't estimate that fraction.**

## Customers

- **Payout and payroll platforms** that send stablecoins on behalf of businesses (Payee Check sits in
  front of their send).
- **Remittance apps and marketplaces** paying many recipients.
- **Companies paying contractors and suppliers in USDC,** for example US firms paying Latin American
  contractors. The persona is Carla, AP lead at a 40-person US importer paying 25 suppliers in
  USDC (`docs/PRD.md`).

## Why they would pay (Hypothesis)

- **Irreversible losses** with no chargeback [1].
- **Finance controls and audit evidence:** a signed record of who verified which address, and a log
  of every decision and release, is the kind of evidence auditors and approvers ask for. Whether
  buyers will pay for it is untested.
- **Less manual checking** than the "verify with the recipient" step the providers ask for [1][2].

## Pricing (Hypothesis)

- **A fee per API check** (each `POST /api/v1/check`) plus **a dashboard subscription** for the
  verified-payee directory, change approvals and the audit log.
- No price points are proposed. They need willingness-to-pay interviews with AP leads and payout
  platforms.

## Go to market (Hypothesis)

1. **Start as the check in front of an existing payout API:** one call before each send, no change of
   payout provider. `POST /api/v1/check` is that call in the prototype.
2. Pilot with one payout or payroll platform serving Latin American contractors, measuring the
   counter-metrics in the PRD (false holds, time to verify a payee).
3. Add the dashboard for AP teams that pay directly from their own wallets.

## Risks

| Risk                                            | Evidence                                                                                                                                                               | Answer (and its limits)                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Wallets or payout providers build it themselves | WalletConnect already offers signature-based wallet verification with an audit record via API [7]; Stripe Connect requires identity verification on wallet changes [8] | **Rail neutrality:** one check across providers. **Key continuity and payee-specific lookalike checks** aren't described by them today [7][8]. **Hypothesis:** a verified-payee network that grows with each customer (a payee verified once for one payer is easier to onboard for the next). It's unproven, and an incumbent with more wallets has a head start. |
| Payees won't take part                          | None yet                                                                                                                                                               | One free signature, on a phone, no app or fees. Needs a pilot to measure completion.                                                                                                                                                                                                                                                                               |
| A payee is talked into approving an attacker    | None yet                                                                                                                                                               | Warning copy on the approval page (D28); can't be fully prevented.                                                                                                                                                                                                                                                                                                 |
| Trust in a new vendor in the payment path       | None yet                                                                                                                                                               | Read-only API (never moves funds), an exportable audit log; would need security reviews and a SOC 2-type process before real use.                                                                                                                                                                                                                                  |
| Regulation                                      | Not researched                                                                                                                                                         | Out of scope for the prototype; flagged for a real launch.                                                                                                                                                                                                                                                                                                         |

## Sources

1. Airwallex Docs, "Transfers in Stablecoin",
   https://www.airwallex.com/docs/payouts/transfers/transfers-via-stablecoin
2. Stripe Docs, "Send payouts with stablecoins",
   https://docs.stripe.com/global-payouts/send-money/stablecoins
3. ABA Banking Journal, "FBI: Cybercrime losses increased 26% in 2025" (Apr 7, 2026),
   https://bankingjournal.aba.com/2026/04/fbi-cybercrime-losses-increased-26-in-2025/
4. Pay.UK, "Confirmation of Payee",
   https://www.wearepay.uk/what-we-do/overlay-services/confirmation-of-payee/
5. Tsuchiya et al., "Blockchain Address Poisoning", arXiv 2501.16681,
   https://arxiv.org/abs/2501.16681
6. The Block, "B2B stablecoin payments surge to $36 billion annual pace, survey finds" (May 29, 2025),
   https://www.theblock.co/post/356231/b2b-stablecoin-payments-surge-to-36-billion-annual-pace-survey-finds
7. WalletConnect, "Wallet Verification", https://walletconnect.com/compliance/wallet-verification
8. Stripe Support, "Stablecoin payouts for Connect",
   https://support.stripe.com/express/questions/stablecoin-payouts-for-connect
