'use client';

import { Box, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import { DEMO_ATTACK, DEMO_ORG } from '@/fixtures/payeeDemo';

/** A code sample. It scrolls sideways on a phone, so it is focusable for keyboard users (WCAG 2.1.1). */
function Code({ label, children }: { label: string; children: string }) {
  return (
    <Box
      as="pre"
      background="bgAlternate"
      borderRadius={300}
      padding={2}
      overflow="auto"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <Text as="code" font="label2" mono>
        {children}
      </Text>
    </Box>
  );
}

/** The rail-neutral check (D29): one call any payout platform can make before it sends. */
export function ApiDocs() {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://safesend-one.vercel.app';
  return (
    <VStack gap={3} maxWidth={760}>
      <VStack gap={1}>
        <Text as="h1" font="title2">
          API: check a payout before you send it
        </Text>
        <Text as="p" font="body" color="fgMuted">
          Any payout platform, treasury tool or finance team can call this in front of any send. It
          answers with the same decision the dashboard shows (ALLOW, HOLD or BLOCK, shown there as
          Verified payee, Needs approval or Do not send), with plain-language reasons. It is
          read-only and never sends money. Demo: one fictional organization, no keys, rate-limited;
          amounts are synthetic.
        </Text>
      </VStack>

      <VStack gap={1} as="section" aria-labelledby="api-request">
        <Text as="h2" font="title3" id="api-request">
          Request
        </Text>
        <Text as="p" font="body">
          <Text as="span" font="body" mono>
            POST /api/v1/check
          </Text>{' '}
          with JSON:{' '}
          <Text as="span" font="body" mono>
            orgId
          </Text>
          ,{' '}
          <Text as="span" font="body" mono>
            payeeId
          </Text>{' '}
          or{' '}
          <Text as="span" font="body" mono>
            name
          </Text>
          ,{' '}
          <Text as="span" font="body" mono>
            address
          </Text>
          , and{' '}
          <Text as="span" font="body" mono>
            amount
          </Text>{' '}
          in USDC as a string.
        </Text>
        <Code label="Example request (curl)">{`curl -s ${origin}/api/v1/check \\
  -H 'content-type: application/json' \\
  -d '{"orgId":"${DEMO_ORG.id}","name":"Textiles Sucre SRL","address":"${DEMO_ATTACK.textilesLookalike}","amount":"1200"}'`}</Code>
      </VStack>

      <VStack gap={1} as="section" aria-labelledby="api-response">
        <Text as="h2" font="title3" id="api-response">
          Response
        </Text>
        <Text as="p" font="body">
          That address only looks like the one Textiles Sucre verified, so the answer is a block:
        </Text>
        <Code label="Example response">{`{
  "decision": "BLOCK",
  "reasons": [
    {
      "code": "LOOKALIKE",
      "severity": "block",
      "title": "This address looks like Textiles Sucre SRL, but it is not theirs",
      "explanation": "The start and end match Textiles Sucre SRL, but the middle is different. …"
    }
  ],
  "payee": { "id": "textiles-sucre", "name": "Textiles Sucre SRL" },
  "verifiedAddress": "0x…",
  "verifiedAt": 1796050800,
  "verificationMethod": "seeded"
}`}</Code>
        <Text as="p" font="body">
          <Text as="span" font="body" mono>
            decision
          </Text>{' '}
          is ALLOW (verified payee, exact verified address), HOLD (a person must resolve it first:
          an unverified payee, an address that isn’t the verified one, or an unusual amount) or
          BLOCK (a lookalike of a verified payee or an invalid destination; never overridable).
          Every call is written to the audit log.
        </Text>
      </VStack>
    </VStack>
  );
}
