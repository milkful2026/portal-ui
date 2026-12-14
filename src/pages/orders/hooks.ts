import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogApi, ordersApi } from '../../api/client';
import { AdminOrder, AdminOrderFilters } from '../../api/types';

export const ORDERS_QUERY_KEY = ['admin-orders'] as const;
export const orderDetailQueryKey = (orderId: string) => ['admin-orders', 'detail', orderId] as const;

export function useOrdersQuery(filters: AdminOrderFilters, enabled = true) {
  return useQuery({
    queryKey: [...ORDERS_QUERY_KEY, 'list', filters],
    queryFn: () => ordersApi.list(filters),
    enabled,
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export function useOrderQuery(orderId: string | undefined) {
  return useQuery({
    queryKey: orderDetailQueryKey(orderId ?? ''),
    queryFn: () => ordersApi.get(orderId!),
    enabled: Boolean(orderId),
  });
}

/** Product names for an order's items (the order only holds product ids).
 * A product that can't be loaded shows its id instead. */
export function useProductNames(productIds: string[]) {
  const key = [...new Set(productIds)].sort();
  const { data } = useQuery({
    queryKey: ['product-names', key.join(',')],
    queryFn: async () => {
      const results = await Promise.allSettled(key.map((id) => catalogApi.getProduct(id)));
      return new Map(
        results.flatMap((r, i) => (r.status === 'fulfilled' ? [[key[i], `${r.value.name} (${r.value.unit})`]] : [])),
      );
    },
    enabled: key.length > 0,
    staleTime: 5 * 60 * 1000,
  });
  return (productId: string) => data?.get(productId) ?? productId;
}

/** Cancels the order; the order service refunds what was charged to the
 * customer's wallet. The detail shows the server's returned state, and the
 * lists are refetched. */
export function useCancelOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason: string }) => ordersApi.cancel(orderId, { reason }),
    onSuccess: (order: AdminOrder) => {
      queryClient.setQueryData(orderDetailQueryKey(order.orderId), order);
      queryClient.invalidateQueries({ queryKey: [...ORDERS_QUERY_KEY, 'list'] });
    },
  });
}
