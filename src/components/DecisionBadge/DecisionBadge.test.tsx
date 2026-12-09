import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithTheme } from '@/test/render';
import { DecisionBadge, StatusBadge } from './DecisionBadge';

describe('DecisionBadge', () => {
  it.each([
    ['ALLOW', 'Verified payee'],
    ['HOLD', 'Needs approval'],
    ['WARN', 'Confirm first'],
    ['BLOCK', 'Do not send'],
  ] as const)('%s reads "%s" in words, not only color', (decision, label) => {
    renderWithTheme(<DecisionBadge decision={decision} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('puts a count in front of the label', () => {
    renderWithTheme(<DecisionBadge decision="HOLD" count={4} />);
    expect(screen.getByText('4 Needs approval')).toBeInTheDocument();
  });
});

describe('StatusBadge', () => {
  it('shows its own words, never a decision label, for states that are not a send decision', () => {
    renderWithTheme(<StatusBadge tone="BLOCK" label="Suspected poisoning" />);
    expect(screen.getByText('Suspected poisoning')).toBeInTheDocument();
    expect(screen.queryByText('Do not send')).toBeNull();
  });
});
