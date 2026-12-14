import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { customerLookupApi } from '../api/client';
import { CustomerSummary } from '../api/types';
import { normaliseMobile } from '../utils/newCustomer';
import { useDebouncedValue } from './useDebouncedValue';

export interface CustomerLookup {
  /** The customer for a Cognito sub; undefined while loading or if unknown. */
  get: (userId: string) => CustomerSummary | undefined;
  /** False until the lookup has finished (or failed). */
  settled: boolean;
}

/** Customers for the Cognito subs shown on an Orders/Transactions page
 * (one lookup per page of rows, cached for 5 minutes). */
export function useCustomerNames(userIds: string[]): CustomerLookup {
  const key = [...new Set(userIds.filter(Boolean))].sort().join(',');
  const { data, isSuccess, isError } = useQuery({
    queryKey: ['customer-names', key],
    queryFn: () => customerLookupApi.bySubs(key.split(',')).then((d) => d.items),
    enabled: key !== '',
    staleTime: 5 * 60 * 1000,
  });
  const settled = key === '' || isSuccess || isError;
  return useMemo(() => {
    const bySub = new Map((data ?? []).map((c) => [c.cognitoSub, c]));
    return { get: (userId: string) => bySub.get(userId), settled };
  }, [data, settled]);
}

/** The customer with this mobile number (10 digits, or +91 and 10 digits),
 * for the "Customer mobile" filters. `customer` is null when no customer
 * has it; the query doesn't run until 10 digits are entered. */
export function useCustomerByMobile(mobileDigits: string) {
  const query = useQuery({
    queryKey: ['customer-by-mobile', mobileDigits],
    queryFn: () => customerLookupApi.byMobile(mobileDigits).then((d) => d.items[0] ?? null),
    enabled: mobileDigits.length === 10,
    staleTime: 60 * 1000,
  });
  return { customer: query.data, isLoading: query.isFetching, isError: query.isError };
}

export interface CustomerFilter {
  /** The customer's Cognito sub to filter by, once found. */
  userId: string | undefined;
  /** False while the mobile number is incomplete, being looked up, or
   * matches nobody: the list shouldn't be loaded then. */
  ready: boolean;
  /** Under the field: the customer's name, or what's wrong. */
  helperText: string | null;
  error: boolean;
}

/** The "Customer mobile" filter: what's typed -> the customer to filter by.
 * Looked up once typing pauses; until then the list waits (rather than
 * showing results that aren't filtered by what's in the box). */
export function useCustomerFilter(typed: string): CustomerFilter {
  const mobileText = useDebouncedValue(typed);
  const digits = normaliseMobile(mobileText);
  const { customer, isLoading, isError } = useCustomerByMobile(digits);
  if (typed.trim() === '') return { userId: undefined, ready: true, helperText: null, error: false };
  if (typed !== mobileText) return { userId: undefined, ready: false, helperText: null, error: false };
  if (digits.length !== 10) {
    return { userId: undefined, ready: false, helperText: 'Enter a 10-digit mobile number.', error: true };
  }
  if (isLoading) return { userId: undefined, ready: false, helperText: 'Looking up…', error: false };
  if (isError) return { userId: undefined, ready: false, helperText: "Couldn't look up this customer.", error: true };
  if (!customer) {
    return { userId: undefined, ready: false, helperText: 'No customer has this mobile number.', error: true };
  }
  return { userId: customer.cognitoSub, ready: true, helperText: customer.name, error: false };
}
