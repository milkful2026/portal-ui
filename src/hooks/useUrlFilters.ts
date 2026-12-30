import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { useSearchParams } from "react-router-dom";

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
/** Used when the URL has no (or an unknown) page size. */
export const DEFAULT_PAGE_SIZE = 20;

/** A list page's filters and paging, kept in the URL so Back from a detail
 * page returns to the same filtered page. Changing a filter goes back to
 * page 1. `page` starts at 1. */
export function useUrlFilters<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams();
  // The latest params, including changes not rendered yet. React Router's
  // functional setSearchParams starts from the last *rendered* params, so
  // two quick changes (Clear filters, then typing) would lose the first.
  const latest = useRef(params);
  useLayoutEffect(() => {
    latest.current = params;
  }, [params]);

  const values = useMemo(
    () =>
      Object.fromEntries(keys.map((k) => [k, params.get(k) ?? ""])) as Record<
        K,
        string
      >,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keys is a constant list
    [params],
  );
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);
  const sizeParam = Number(params.get("size"));
  const pageSize = PAGE_SIZE_OPTIONS.includes(sizeParam)
    ? sizeParam
    : DEFAULT_PAGE_SIZE;

  const update = useCallback(
    (change: (next: URLSearchParams) => void) => {
      const next = new URLSearchParams(latest.current);
      change(next);
      latest.current = next;
      setParams(next, { replace: true });
    },
    [setParams],
  );

  const setFilter = useCallback(
    (key: K, value: string) =>
      update((next) => {
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete("page");
      }),
    [update],
  );

  const setPage = useCallback(
    (nextPage: number) =>
      update((next) => {
        if (nextPage > 1) next.set("page", String(nextPage));
        else next.delete("page");
      }),
    [update],
  );

  const setPageSize = useCallback(
    (size: number) =>
      update((next) => {
        next.set("size", String(size));
        next.delete("page");
      }),
    [update],
  );

  /** The list's sort, as `sort` and `dir` in the URL. A new sort goes
   * back to page 1. Not a filter: Clear filters keeps it. */
  const sortKey = params.get("sort") ?? "";
  const dirParam = params.get("dir");
  const sortDir: "asc" | "desc" | "" =
    dirParam === "asc" || dirParam === "desc" ? dirParam : "";
  const setSort = useCallback(
    (key: string, dir: "asc" | "desc") =>
      update((next) => {
        next.set("sort", key);
        next.set("dir", dir);
        next.delete("page");
      }),
    [update],
  );

  const clearFilters = useCallback(
    () =>
      update((next) => {
        keys.forEach((k) => next.delete(k));
        next.delete("page");
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keys is a constant list
    [update],
  );

  const hasFilters = keys.some((k) => values[k] !== "");

  return {
    values,
    page,
    pageSize,
    setFilter,
    setPage,
    setPageSize,
    clearFilters,
    hasFilters,
    sortKey,
    sortDir,
    setSort,
  };
}

/** Back to page 1 when the URL's page is past the last one (an old link,
 * or rows that went away): otherwise the list would read "No ... match"
 * with no pager to get back. */
export function useClampPage(
  result: { total: number; items: unknown[] } | undefined,
  page: number,
  setPage: (page: number) => void,
) {
  const pastTheEnd = Boolean(
    result && page > 1 && result.items.length === 0 && result.total > 0,
  );
  useEffect(() => {
    if (pastTheEnd) setPage(1);
  }, [pastTheEnd, setPage]);
  return pastTheEnd;
}
