import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminDirectoryApi, catalogApi, customerLookupApi, ordersApi } from '../../../api/client';
import {
  AdminOrder,
  ApiError,
  EditOfflineSaleRequest,
  MarkPaidRequest,
  OfflineCorrectionRequest,
  RecordOfflineSaleRequest,
} from '../../../api/types';
import { ORDERS_QUERY_KEY, orderDetailQueryKey } from '../hooks';

/** Active B2B customers matching a name or mobile (2+ characters). */
export function useB2bCustomerSearch(search: string) {
  const term = search.trim();
  return useQuery({
    queryKey: ['offline-sale', 'customers', term],
    queryFn: () => customerLookupApi.searchB2b(term),
    enabled: term.length >= 2,
    staleTime: 30_000,
  });
}

/** Every active portal user, for "Sold by". Loaded once, cached 10 minutes. */
export function useStaffDirectory() {
  return useQuery({
    queryKey: ['offline-sale', 'staff'],
    queryFn: () => adminDirectoryApi.listAll(),
    staleTime: 10 * 60 * 1000,
  });
}

/** Catalog search for the product picker (active products only). */
export function useProductSearch(q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: ['offline-sale', 'products', term],
    queryFn: () => catalogApi.search(term),
    enabled: term.length >= 1,
    staleTime: 60_000,
  });
}

/** After any change: the detail shows the server's state, the lists and
 * the dashboard counts refetch. */
function useRefresh() {
  const queryClient = useQueryClient();
  return (order: AdminOrder) => {
    queryClient.setQueryData(orderDetailQueryKey(order.orderId), order);
    queryClient.invalidateQueries({ queryKey: [...ORDERS_QUERY_KEY, 'list'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard', 'orders'] });
  };
}

export function useRecordOfflineSale() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ payload, key }: { payload: RecordOfflineSaleRequest; key: string }) =>
      ordersApi.recordOffline(payload, key),
    onSuccess: refresh,
  });
}

/** A 409 means the sale moved on (edited, paid, cancelled elsewhere):
 * refetch it so the page shows the latest version. */
function useRefetchOnConflict(orderId: string) {
  const queryClient = useQueryClient();
  return (error: unknown) => {
    if (error instanceof ApiError && error.httpStatus === 409) {
      queryClient.invalidateQueries({ queryKey: orderDetailQueryKey(orderId) });
    }
  };
}

export function useEditOfflineSale(orderId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (payload: EditOfflineSaleRequest) => ordersApi.editOffline(orderId, payload),
    onSuccess: refresh,
  });
}

export function useCancelOfflineSale(orderId: string) {
  const refresh = useRefresh();
  const onError = useRefetchOnConflict(orderId);
  return useMutation({
    mutationFn: (payload: OfflineCorrectionRequest) => ordersApi.cancelOffline(orderId, payload),
    onSuccess: refresh,
    onError,
  });
}

export function useMarkPaid(orderId: string) {
  const refresh = useRefresh();
  const onError = useRefetchOnConflict(orderId);
  return useMutation({
    mutationFn: (payload: MarkPaidRequest) => ordersApi.markPaid(orderId, payload),
    onSuccess: refresh,
    onError,
  });
}

export function useMarkUnpaid(orderId: string) {
  const refresh = useRefresh();
  const onError = useRefetchOnConflict(orderId);
  return useMutation({
    mutationFn: (payload: OfflineCorrectionRequest) => ordersApi.markUnpaid(orderId, payload),
    onSuccess: refresh,
    onError,
  });
}
