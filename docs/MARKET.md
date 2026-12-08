# Market comparison

> Read on 2026-12-07. Every row cites the page it comes from, and each claim was checked against
> that page before it was written here. "Not described" means the pages read don't mention it,
> **not** that the product lacks it. Vendors change fast; re-check before quoting.

## What each product does

| Product                                             | Lookalike / poisoning detection                                                                                                                          | Proves the payee controls the wallet                                                                                                                               | Address change needs the previous key                                                                                   | Where it works                                                                           | Audit record                                                                         |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **MetaMask** (wallet)                               | **Yes.** Blocking warning when a destination "closely resembles a previously used one" in the user's own history [1]                                     | No                                                                                                                                                                 | No                                                                                                                      | Inside MetaMask                                                                          | Not described                                                                        |
| **Trust Wallet** (wallet)                           | **Yes.** Side-by-side comparison, blocking for high-severity threats, checked against the Intel Security API; 32 EVM chains at launch (Mar 10, 2026) [2] | No                                                                                                                                                                 | No                                                                                                                      | Inside Trust Wallet                                                                      | Not described                                                                        |
| **Blockaid** (security vendor)                      | **Yes.** Address Scanning to "protect users from address poisoning" [3]                                                                                  | Not described                                                                                                                                                      | Not described                                                                                                           | Integrated into wallets and apps; "Use our API" [3]                                      | Not described                                                                        |
| **Web3 Antivirus** (security vendor)                | **Yes.** An API to "instantly detect fake addresses"; "Start for free" [4]                                                                               | Not described                                                                                                                                                      | Not described                                                                                                           | API                                                                                      | Not described                                                                        |
| **WalletConnect** (payouts and Wallet Verification) | Not described                                                                                                                                            | **Yes.** "Signature-based check", 700+ wallets, "before any pay-in or payout" [5][6]                                                                               | Not described                                                                                                           | API and hosted page, "built into any transaction flow", on the WalletConnect network [6] | **Yes.** Signed message, timestamp, chain and session, available through the API [6] |
| **Trustpair** (B2B vendor fraud)                    | n/a (bank accounts)                                                                                                                                      | **Bank accounts**, not wallets: validates company and bank account information "and the correlation between the two" [7]                                           | **For bank details:** validates ownership "for vendors requesting bank changes" [7]                                     | Bank payments; no mention of crypto or stablecoins [7]                                   | Not described                                                                        |
| **Stripe** (stablecoin payouts)                     | Not described                                                                                                                                            | **Manual:** "verify the wallet address and blockchain network with the recipient" [8]. Connect: a one-time verification of a new wallet, content not described [9] | **Identity, not key:** Connect requires "identity verification when you change your wallet address" (ID and selfie) [9] | Inside Stripe                                                                            | Not described                                                                        |
| **Airwallex** (stablecoin payouts, early access)    | Not described                                                                                                                                            | **Manual:** "Always verify the recipient wallet address and network before initiating a transfer" [10]                                                             | Not described                                                                                                           | Inside Airwallex (API only) [10]                                                         | Its approval workflow applies [10]                                                   |
| **SafeSend Payee Check** (this prototype)           | **Yes, against the payer's verified payees.** Any lookalike is a BLOCK with no override, and the character comparison is shown (D23, D25)                | **Yes.** EIP-712 signature, including undeployed smart wallets (ERC-6492), tested against Base Sepolia (D25, D27)                                                  | **Yes.** The verified key approves the change, then the new key verifies (D26, D28)                                     | `POST /api/v1/check` that any payout tool can call; dashboard (D29)                      | **Yes.** Append-only, engine version per decision, CSV export (D29)                  |

**For context, banks:** UK Confirmation of Payee is "an account name-checking service designed to
help reduce misdirected payments", checking the account name before a payment [11]. Stablecoin
payouts have no shared equivalent; each provider above asks the business to check, or checks
inside its own product.

## Where SafeSend is different, stated carefully

- **Key continuity on address changes.** None of the pages read describe requiring a signature from
  the _previously verified_ wallet before a payee's address can change. Stripe Connect protects
  changes with identity verification [9]; Trustpair does it for bank details [7]. SafeSend's claim:
  _an email can say "we changed our wallet", but it can't produce a signature from the vendor's
  previously verified address, and SafeSend requires that signature for any address change._
- **Lookalike detection tied to verified payees.** Wallets and security vendors compare against a
  user's history or a threat-intelligence database [1][2][3][4]. SafeSend compares each payout row
  against the payer's own verified payees, so it can say "this looks like Textiles Sucre, but it
  isn't theirs" and offer to pay the verified address instead.
- **One decision per payout row, before sending.** ALLOW / HOLD / BLOCK with reasons, plus the
  HOLD rules that matter for finance teams (unverified payee, unapproved change, unusual amount
  with a logged release).

## Where SafeSend is weaker (honestly)

- **WalletConnect already does the verification part, at scale.** Signature-based ownership
  checks across 700+ wallets, an API and hosted page, and an audit record [6]. An earlier draft of
  our pitch said WalletConnect's verification "only works inside their payout product"; its own page
  says otherwise, so that claim is withdrawn (D30). If WalletConnect adds key continuity or
  lookalike checks, much of SafeSend's difference narrows.
- **No network or threat intelligence.** Blockaid, Trust Wallet's provider and Web3 Antivirus see
  attacks across many users [2][3][4]. SafeSend only knows one payer's verified payees, so it can't
  flag a scam address that imitates no one the payer has verified.
- **Payees must take part.** Verification needs each payee to open a link and sign. That's
  onboarding friction that a bank's name check doesn't have [11].
- **A prototype.** One fictional demo organization, no real accounts or authentication, one chain
  (Base Sepolia testnet) and one token (USDC). Nothing here has been used by a real finance team.
- **Social engineering of the payee.** If a vendor is talked into approving an attacker's wallet
  from their own verified wallet, key continuity passes. The phone page warns against it (D28), but
  can't prevent it.
- **Lost keys fall back to a weaker path.** Manual re-verification is only as good as the payer's
  out-of-band check (D26).

## Sources

1. MetaMask Help Center, "Address poisoning scams",
   https://support.metamask.com/stay-safe/protect-yourself/wallet-and-hardware/address-poisoning-scams
2. Trust Wallet, "Introducing Address Poisoning Protection on Trust Wallet" (published Mar 10, 2026;
   updated Jul 17, 2026),
   https://trustwallet.com/blog/announcements/introducing-address-poisoning-protection-on-trust-wallet
   (the body lists 31 chains; the FAQ adds Fantom)
3. Blockaid, "Crypto Address Validation Engine", https://blockaid.io/address-scanning, and
   "Platform Overview", https://blockaid.io/platform (developer docs require a login; not read)
4. Web3 Antivirus, "Free Web3 Security API to Stop Address Poisoning Attacks",
   https://web3antivirus.io/address-poisoning-protection (free-tier limits not stated)
5. WalletConnect, "Secure Stablecoin Payouts in Seconds", https://walletconnect.com/payments/payouts
6. WalletConnect, "Wallet Verification", https://walletconnect.com/compliance/wallet-verification
7. Trustpair, "Vendor Fraud Prevention", https://trustpair.com/gb/vendor-fraud-prevention/
8. Stripe Docs, "Send payouts with stablecoins",
   https://docs.stripe.com/global-payouts/send-money/stablecoins
9. Stripe Support, "Stablecoin payouts for Connect",
   https://support.stripe.com/express/questions/stablecoin-payouts-for-connect
10. Airwallex Docs, "Transfers in Stablecoin" (early access),
    https://www.airwallex.com/docs/payouts/transfers/transfers-via-stablecoin
11. Pay.UK, "Confirmation of Payee",
    https://www.wearepay.uk/what-we-do/overlay-services/confirmation-of-payee/
