# The stage demo

Under 3:15, on `/business/present`. The script lives in
[`src/fixtures/presenterScript.ts`](../src/fixtures/presenterScript.ts), and tests keep it under the
limit and check that each step leaves enough time to say its words at 140 a minute.

**The timings are estimates until someone rehearses it out loud.** The rehearsal timer on
`/business/present` shows whether you're ahead or behind.

## The script

| Time        | Step                   | Do                                                                                                                          | Say                                                                                                                                                                                                                                                                       |
| ----------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00 – 0:35 | Paste an address       | Homepage, "Paste any address": tap **A lookalike**. Show **Do not send**. Tap **Use Textiles Sucre SRL's verified address** | "Stablecoin payouts can't be reversed, so the address has to be right before you send. This one looks like our supplier's: same start, same end. The middle is different, and nobody reads the middle. SafeSend does. Do not send, and one tap puts in the real address." |
| 0:35 – 1:10 | Check the batch        | **Try the payout check**, **Load the sample batch**, **Check 8 rows**                                                       | "Now the same check on a whole payment run, before any money moves. Eight payouts. Three go to verified payees, four need a person, and one must not be sent. Every row says why, in plain words."                                                                        |
| 1:10 – 1:45 | The blocked row        | Scroll to the red row, already open. Click **Send to Textiles Sucre SRL instead**                                           | "This invoice came with an address that copies our supplier's first and last characters. There's no override here. Nobody can approve it because they're in a hurry. But there is a way forward: one click pays the supplier at the address they verified."               |
| 1:45 – 2:20 | The "new wallet" email | Café Yungas, "We updated our wallet": click **Why?**                                                                        | "This is the attack finance teams really get: an email that says 'we changed our wallet'. An email can say that, but it can't produce a signature from the vendor's previously verified address. SafeSend requires that signature for any address change."                |
| 2:20 – 2:35 | The audit log          | Open **Audit**                                                                                                              | "Every decision is logged with its reasons, so you can show an auditor why you paid."                                                                                                                                                                                     |
| 2:35 – 2:55 | Close honestly         | Stay there                                                                                                                  | "This is a testnet prototype on Base Sepolia. Every evaluation number is synthetic. It helps a finance team catch a wrong address before it sends. It doesn't stop every scam."                                                                                           |

That leaves 20 seconds spare. Verifying a vendor by phone, the stolen phone and the onchain payment
are in **Q&A only**: they need a wallet and a good connection.

## Before you go on

1. `npm run presenter -- reset`
2. On good Wi-Fi, on the device that shows the demo: **Save the stage pages** on `/business/present`.
   Do it again after every deployment.
3. In the tab you'll show, open Payouts and type the presenter passcode at the bottom. It's kept for
   that tab only.
4. Walk the six steps once in that tab. Then reset again and go back to the homepage.

## On bad Wi-Fi

| Step        | Needs                                           | If it's slow or down                                                                                                    |
| ----------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Page loads  | Vercel                                          | Opens the copy saved on this device. Without one, the browser's own error                                               |
| Paste check | Nothing: it runs in the browser                 | Works                                                                                                                   |
| Load batch  | `/api` (the batch is sized to the payer, D42)   | After 3 seconds, uses the same sample batch built into the app                                                          |
| Check batch | `/api` and Upstash                              | Says it's still waiting after 3 seconds. After 6, checks the sample rows in the browser and says so. They can't be paid |
| Block view  | Nothing once the batch is checked               | Works, including "Send to … instead"                                                                                    |
| Audit log   | `/api` and Upstash                              | Says it's still waiting after 3 seconds. After 12, says it didn't load and why. It's never shown from a saved copy      |
| Basenames   | The RPC                                         | The name just isn't shown                                                                                               |
| Wallet scan | Blockscout and the RPC (Q&A only)               | Says the explorer didn't answer                                                                                         |
| Paying      | The wallet, the RPC, `/api`, Upstash (Q&A only) | Says what went wrong and whether anything was sent. Show the rehearsal payment instead                                  |

A CSV, or a row typed by hand, is never checked in the browser: those need the server's real payees.

[`e2e/bad-wifi.spec.ts`](../e2e/bad-wifi.spec.ts) walks the stage path with those services blocked,
with the server hanging, with the database down, and with the network off.

## Staging an attack (dry run only)

`npm run stage-attack` shows the one transaction that would plant a lookalike in our own payer's
history, simulated on Base Sepolia, with its addresses and cost. It can't send anything. Sending it
for real needs Esteban's approval, a separate staging wallet, and a first payment to Textiles Sucre:
until the payer has paid the real address, the scan has nothing to compare the lookalike with.
