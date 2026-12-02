import { describe, expect, it } from 'vitest';
import { requiresRoleChangeConfirmation, roleChangeConfirmationMessage } from './roleChange';

describe('requiresRoleChangeConfirmation', () => {
  it('requires confirmation when a role is swapped', () => {
    expect(requiresRoleChangeConfirmation(['Ops'], ['Finance'])).toBe(true);
  });

  it('requires confirmation when a role is added or removed', () => {
    expect(requiresRoleChangeConfirmation(['Ops'], ['Ops', 'Finance'])).toBe(true);
    expect(requiresRoleChangeConfirmation(['Ops', 'Finance'], ['Ops'])).toBe(true);
  });

  it('does not require confirmation when the roles are unchanged, in any order or case', () => {
    expect(requiresRoleChangeConfirmation(['Ops'], ['Ops'])).toBe(false);
    expect(requiresRoleChangeConfirmation(['Finance', 'Ops'], ['ops', 'Finance'])).toBe(false);
  });
});

describe('roleChangeConfirmationMessage', () => {
  it('lists roles alphabetically, not in click order', () => {
    expect(roleChangeConfirmationMessage('Jane Doe', ['Ops'], ['Ops', 'Support', 'Finance'])).toBe(
      "Change Jane Doe's roles from Ops to Finance, Ops, Support? They will be signed out and their page access changes immediately.",
    );
  });

  it('lists the old and new roles', () => {
    expect(roleChangeConfirmationMessage('Jane Doe', ['Ops'], ['Finance', 'Ops'])).toBe(
      "Change Jane Doe's roles from Ops to Finance, Ops? They will be signed out and their page access changes immediately.",
    );
  });
});
