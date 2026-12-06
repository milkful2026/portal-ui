import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminDirectoryApi } from '../api/client';

export const UNKNOWN_ADMIN = 'Unknown admin';

/** Display names for admin ids, for "Modified By"-style columns in audit
 * trails. Returns a function giving the admin's name; "…" while names are
 * loading, and "Unknown admin" for an id that no longer matches an admin
 * (e.g. old rows written before ids were recorded consistently), so a raw
 * id is never shown. The function only changes when the names do, so it's
 * safe in memo deps. Names are cached for 5 minutes. */
export function useAdminNames(ids: string[]): (id: string) => string {
  const key = [...new Set(ids.filter(Boolean))].sort().join(',');
  const { data, isSuccess, isError } = useQuery({
    queryKey: ['admin-names', key],
    queryFn: () => adminDirectoryApi.lookup(key.split(',')),
    enabled: key !== '',
    staleTime: 5 * 60 * 1000,
  });
  const settled = isSuccess || isError;
  return useMemo(() => {
    const names = new Map((data ?? []).map((entry) => [entry.id, entry.name]));
    return (id: string) => names.get(id) ?? (settled ? UNKNOWN_ADMIN : '…');
  }, [data, settled]);
}
