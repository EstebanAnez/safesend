/**
 * Recorded with every Payee Check decision in the audit log, so a decision can
 * be traced to the rules that made it. Bump when the policy or the shipped
 * lookalike rule changes (and re-record eval/baseline.json if the rule changed).
 */
export const ENGINE_VERSION =
  'safesend-engine/1.2 (lookalike total>=6, >=2 each end; D23 block-all; D24 names)';
