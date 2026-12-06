import { describe, expect, it } from 'vitest';
import { nextSort, sortRows, timeValue } from './tableSort';

type Row = { name: string | null; qty: number; at: string | null };

const rows: Row[] = [
  { name: 'b', qty: 5, at: '2026-11-02T10:00:00Z' },
  { name: null, qty: 2, at: null },
  { name: 'a', qty: 10, at: '2026-12-01T08:00:00Z' },
  { name: 'C', qty: 2, at: '2026-10-15T00:00:00Z' },
];

const valueOf = (row: Row, key: 'name' | 'qty' | 'at') =>
  key === 'at' ? timeValue(row.at) : row[key];

describe('sortRows', () => {
  it('sorts dates newest first', () => {
    const sorted = sortRows(rows, { key: 'at', direction: 'desc' }, valueOf);
    expect(sorted.map((r) => r.at)).toEqual([
      '2026-12-01T08:00:00Z',
      '2026-11-02T10:00:00Z',
      '2026-10-15T00:00:00Z',
      null,
    ]);
  });

  it('sorts numbers numerically, keeping ties in their original order', () => {
    const sorted = sortRows(rows, { key: 'qty', direction: 'asc' }, valueOf);
    expect(sorted.map((r) => r.qty)).toEqual([2, 2, 5, 10]);
    expect(sorted[0].name).toBeNull(); // the first 2 in the input stays first
  });

  it('sorts text case-insensitively, empty values last in both directions', () => {
    expect(sortRows(rows, { key: 'name', direction: 'asc' }, valueOf).map((r) => r.name)).toEqual(['a', 'b', 'C', null]);
    expect(sortRows(rows, { key: 'name', direction: 'desc' }, valueOf).map((r) => r.name)).toEqual(['C', 'b', 'a', null]);
  });

  it('does not change the input', () => {
    const copy = [...rows];
    sortRows(rows, { key: 'qty', direction: 'desc' }, valueOf);
    expect(rows).toEqual(copy);
  });
});

describe('nextSort', () => {
  it('flips the same column and starts a new one in its first direction', () => {
    expect(nextSort({ key: 'at', direction: 'desc' }, 'at')).toEqual({ key: 'at', direction: 'asc' });
    expect(nextSort({ key: 'at', direction: 'desc' }, 'qty')).toEqual({ key: 'qty', direction: 'asc' });
    expect(nextSort({ key: 'qty', direction: 'asc' }, 'at', 'desc')).toEqual({ key: 'at', direction: 'desc' });
  });
});
