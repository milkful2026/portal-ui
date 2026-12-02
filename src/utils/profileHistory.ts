import { ProfileChange, ProfileChangeAddressValue } from '../api/types';

/** Plain-language label for one profile change. */
export function profileChangeLabel(change: ProfileChange): string {
  if (change.field === 'name') return 'Name changed';
  if (change.field === 'email') return 'Email changed';
  switch (change.changeType) {
    case 'ADDED':
      return 'Address added';
    case 'REMOVED':
      return 'Address removed';
    case 'DEFAULT_CHANGED':
      return 'Default address changed';
    default:
      return 'Address edited';
  }
}

function formatAddress(address: ProfileChangeAddressValue): string[] {
  const lines = [...address.lines.filter((l) => l.trim() !== '')];
  if (address.landmark) lines.push(`Landmark: ${address.landmark}`);
  lines.push(`${address.city}, ${address.state} ${address.pincode}`);
  return lines;
}

/** One value snapshot as display lines. `null` (the side that doesn't
 * exist, e.g. the old value of an added address) shows as an em dash; an
 * empty email shows as "(none)". */
export function profileValueLines(change: ProfileChange, side: 'old' | 'new'): string[] {
  const value = side === 'old' ? change.oldValue : change.newValue;
  if (value === null || value === undefined) return ['—'];
  if ('value' in value) {
    return [value.value === null || value.value === '' ? '(none)' : value.value];
  }
  return formatAddress(value);
}
