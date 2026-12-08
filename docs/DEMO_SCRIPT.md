# SafeSend Payee Check: stage demo script

> **Draft.** This file starts with the wallet plan (D33). The full minute-by-minute script comes in
> S17, after the presenter route and rehearsal mode (S16). Testnet only (Base Sepolia); nothing on
> stage uses mainnet or real funds.

## Wallets on stage

Most judges won't have MetaMask, and Coinbase Wallet currently refuses recently created accounts on
Base Sepolia ([base/account-sdk#363](https://github.com/base/account-sdk/issues/363)). So the demo
never depends on a judge's own wallet.

| Device                        | Wallet                                                                   | Role                                                                  |
| ----------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Presenter laptop (projected)  | MetaMask extension, the **payer** account                                | Dashboard, payout check, paying the batch                             |
| **Spare phone** (handed over) | MetaMask app preinstalled, a **vendor** account                          | A judge plays the vendor: scans the QR code and signs inside MetaMask |
| Backup phone (presenter's)    | MetaMask app, a second vendor account                                    | Same role if the spare phone fails                                    |
| A judge's own phone           | Only if they already have MetaMask (or, later, any WalletConnect wallet) | Optional; never required for the demo to work                         |

### Spare phone setup (the day before)

1. Install MetaMask and create a **new** account used only for the demo. Keep its recovery phrase
   off the phone's notes and out of this repo.
2. Add Base Sepolia (the app adds it on first connect, or add it in MetaMask's network settings).
   Signing needs no funds; the vendor account never pays.
3. Open the live site once **inside MetaMask's built-in browser** (Browser tab), so the first
   connection prompt is not a surprise on stage.
4. Charge it, turn off auto-lock, set the screen to stay on, and silence notifications.

### Payer setup (the day before, and again one hour before)

1. The payer is the MetaMask account in `DEMO_PAYER_ADDRESS` (Vercel Production).
2. Balances on Base Sepolia: testnet USDC above `DEMO_BATCH_TOTAL_USDC` (default 24) plus a margin,
   and enough testnet ETH for gas. With one approval per row, that is one transaction per row.
3. **Decide the approval mode in rehearsal, not on stage.** If MetaMask offers to upgrade the payer
   to a smart account, accept it during rehearsal; on stage the page then says "pays every row in one
   approval". If it can't, the page says "one approval per row", and the script says that too.
4. Reset the demo (`npm run presenter -- reset`) so the dashboard starts from the fixtures.

### What to say about approvals

Say only what the page says before signing:

- One approval when the wallet can batch: "SafeSend pays every allowed row in one approval."
- Otherwise: "This wallet approves each row separately; SafeSend still checks every row again first."

Don't say "one click" or "one approval" unless the pay panel shows it.

### If something fails

- **The judge's phone can't open the link:** hand over the spare phone.
- **MetaMask mobile won't connect:** use the backup phone; if both fail, sign from the laptop with a
  second MetaMask profile, and say so.
- **Venue Wi-Fi fails:** phone hotspot for the laptop.
- **A payment doesn't confirm in two minutes:** the page says to check before paying again; open the
  audit log and the explorer link, and don't re-send on stage.

## Slide copy (approvals)

- "Every allowed row is checked again just before you sign."
- "One approval for the whole batch when the wallet supports batching (EIP-5792); otherwise one
  approval per row. The page says which before you sign."
