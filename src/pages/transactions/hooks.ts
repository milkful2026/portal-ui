import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { paymentsAdminApi, walletAdminApi } from '../../api/client';
import { PaymentFilters, WalletTransactionFilters } from '../../api/types';

export function useWalletTransactionsQuery(filters: WalletTransactionFilters, enabled: boolean) {
  return useQuery({
    queryKey: ['admin-wallet-transactions', filters],
    queryFn: () => walletAdminApi.listTransactions(filters),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function usePaymentsQuery(filters: PaymentFilters, enabled: boolean) {
  return useQuery({
    queryKey: ['admin-payments', filters],
    queryFn: () => paymentsAdminApi.list(filters),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function usePaymentQuery(paymentId: string | null) {
  return useQuery({
    queryKey: ['admin-payments', 'detail', paymentId],
    queryFn: () => paymentsAdminApi.get(paymentId!),
    enabled: Boolean(paymentId),
  });
}
