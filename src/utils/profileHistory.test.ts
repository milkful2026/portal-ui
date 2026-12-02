import { describe, expect, it } from 'vitest';
import { ProfileChange } from '../api/types';
import { profileChangeLabel, profileValueLines } from './profileHistory';

const address = {
  lines: ['Flat 4B', '12 MG Road'],
  landmark: 'Opp. City Mall',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
  lat: 12.97,
  lng: 77.59,
  isDefault: true,
};

function change(overrides: Partial<ProfileChange>): ProfileChange {
  return {
    id: 'c1',
    field: 'name',
    changeType: 'UPDATED',
    addressId: null,
    oldValue: null,
    newValue: null,
    changedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('profileChangeLabel', () => {
  it('names each kind of change', () => {
    expect(profileChangeLabel(change({ field: 'name' }))).toBe('Name changed');
    expect(profileChangeLabel(change({ field: 'email' }))).toBe('Email changed');
    expect(profileChangeLabel(change({ field: 'address', changeType: 'ADDED' }))).toBe('Address added');
    expect(profileChangeLabel(change({ field: 'address', changeType: 'UPDATED' }))).toBe('Address edited');
    expect(profileChangeLabel(change({ field: 'address', changeType: 'REMOVED' }))).toBe('Address removed');
    expect(profileChangeLabel(change({ field: 'address', changeType: 'DEFAULT_CHANGED' }))).toBe(
      'Default address changed',
    );
  });
});

describe('profileValueLines', () => {
  it('shows name/email values, and (none) for a cleared email', () => {
    const c = change({ field: 'email', oldValue: { value: 'a@x.com' }, newValue: { value: null } });
    expect(profileValueLines(c, 'old')).toEqual(['a@x.com']);
    expect(profileValueLines(c, 'new')).toEqual(['(none)']);
  });

  it('shows the full address, and a dash for the side that does not exist', () => {
    const c = change({ field: 'address', changeType: 'ADDED', oldValue: null, newValue: address });
    expect(profileValueLines(c, 'old')).toEqual(['—']);
    expect(profileValueLines(c, 'new')).toEqual([
      'Flat 4B',
      '12 MG Road',
      'Landmark: Opp. City Mall',
      'Bengaluru, Karnataka 560001',
    ]);
  });
});
