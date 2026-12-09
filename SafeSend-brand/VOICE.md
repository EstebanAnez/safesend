# SafeSend voice and copy

## Name
Always **SafeSend**: one word, capital S twice. In the logo, "Safe" is ink and "Send" is teal (white and aqua on dark).

## Tagline
**Check before you send.**

## Lines to use
| Where | Copy |
|---|---|
| Hero headline | Pay the right wallet, every time. |
| Hero subline | Confirmation of Payee for stablecoin payouts. Every address is signed by its owner before money moves. |
| What the mark means | Verify first, then send. The S becomes the arrow that sends the money. |
| Primary button | Verify a payee |
| Secondary button | Watch the demo |
| Trust badge | Payee verified by SafeSend |
| Address change | A new address only counts when the old verified wallet approves it. |
| Lookalike warning | This address looks like one you trust, but it is not the same. |
| Footer | Check before you send. |

## Decisions
| State | Label | One line |
|---|---|---|
| ALLOW | Verified payee | Signed by the owner and matches your saved payee. |
| HOLD (payouts) | Needs approval | Something changed. A teammate or the old wallet has to approve it. |
| WARN (consumer demo) | Confirm first | No separate line: the demo's confirmation step explains what to check (D8). |
| BLOCK | Do not send | This address is not the payee you verified. |

## Tone
Calm, plain and exact, like a good bank teller. Short sentences. Say what happened and what to do next. No hype, no fear words, no exclamation marks in product copy.
