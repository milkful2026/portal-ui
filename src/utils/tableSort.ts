export type SortDirection = 'asc' | 'desc';

export interface SortState<K extends string> {
  key: K;
  direction: SortDirection;
}

type SortValue = string | number | null | undefined;

/** Compares two cell values for sorting. Numbers numerically, strings
 * case-insensitively (numbers inside strings in natural order). Empty
 * values (null, undefined, '') always go last, whichever the direction. */
function compare(a: SortValue, b: SortValue, direction: SortDirection): number {
  const aEmpty = a === null || a === undefined || a === '';
  const bEmpty = b === null || b === undefined || b === '';
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  const result =
    typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  return direction === 'asc' ? result : -result;
}

/** A sorted copy of `rows` (the input isn't changed). `valueOf` picks the
 * value for a column; dates should be returned as timestamps (numbers).
 * Equal rows keep their original order. */
export function sortRows<T, K extends string>(
  rows: T[],
  sort: SortState<K>,
  valueOf: (row: T, key: K) => SortValue,
): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort(
      (x, y) => compare(valueOf(x.row, sort.key), valueOf(y.row, sort.key), sort.direction) || x.index - y.index,
    )
    .map(({ row }) => row);
}

/** Clicking a column header: the same column flips direction; a new
 * column starts with its own first direction (e.g. newest first for
 * dates). */
export function nextSort<K extends string>(
  current: SortState<K>,
  key: K,
  firstDirection: SortDirection = 'asc',
): SortState<K> {
  if (current.key === key) {
    return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
  }
  return { key, direction: firstDirection };
}

/** A date string as a sortable number (empty or invalid → null, so it
 * sorts last). */
export function timeValue(value: string | null | undefined): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}
