import { AdminRole } from '../api/types';

/**
 * Confirmation-gating logic for FR-4: "changing the role and saving shows a
 * confirmation dialog ... before committing, since this immediately changes
 * their access."
 *
 * An admin can hold several roles, so a confirmation is required only when
 * the SET of roles actually changed (case-insensitive, order ignored).
 * Saving with roles untouched (e.g. only IP/session fields changed) should
 * not prompt a role-change confirmation.
 */
export function requiresRoleChangeConfirmation(previousRoles: AdminRole[], nextRoles: AdminRole[]): boolean {
  const normalize = (roles: AdminRole[]) => [...new Set(roles.map((r) => r.toLowerCase()))].sort().join('\n');
  return normalize(previousRoles) !== normalize(nextRoles);
}

function formatRoles(roles: AdminRole[]): string {
  // Alphabetical, matching how roles are stored and shown in the table —
  // not the order they were clicked in.
  return roles.length > 0 ? [...roles].sort((a, b) => a.localeCompare(b)).join(', ') : 'no roles';
}

export function roleChangeConfirmationMessage(name: string, previousRoles: AdminRole[], nextRoles: AdminRole[]): string {
  return `Change ${name}'s roles from ${formatRoles(previousRoles)} to ${formatRoles(nextRoles)}? They will be signed out and their page access changes immediately.`;
}
