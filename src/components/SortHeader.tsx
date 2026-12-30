import TableCell from '@mui/material/TableCell';
import TableSortLabel from '@mui/material/TableSortLabel';
import { nextSort, SortDirection, SortState } from '../utils/tableSort';

/** A column header that sorts its table when clicked. A column clicked
 * for the first time starts in `firstDirection` (dates: newest first). */
export default function SortHeader<K extends string>({
  label,
  column,
  sort,
  onSort,
  firstDirection = 'asc',
  align,
}: {
  label: string;
  column: K;
  sort: SortState<K>;
  onSort: (next: SortState<K>) => void;
  firstDirection?: SortDirection;
  align?: 'right';
}) {
  const active = sort.key === column;
  return (
    <TableCell component="th" scope="col" align={align} sortDirection={active ? sort.direction : false}>
      <TableSortLabel
        active={active}
        direction={active ? sort.direction : firstDirection}
        onClick={() => onSort(nextSort(sort, column, firstDirection))}
      >
        {label}
      </TableSortLabel>
    </TableCell>
  );
}
