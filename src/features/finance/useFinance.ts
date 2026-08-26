import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import { periodRange, todayLocal } from '@/lib/date';
import {
  createAccount, fetchAccounts, fetchCashflow, logTransaction, recordBalance,
  type CreateAccountInput, type TransactionInput,
} from '@/services/api/finance';

export function useAccounts() {
  return useQuery({
    queryKey: [...queryKeys.finance, 'accounts'],
    queryFn: fetchAccounts,
    staleTime: 60_000,
  });
}

export function useCashflow() {
  const month = periodRange(todayLocal(), 'month');
  return useQuery({
    queryKey: [...queryKeys.finance, 'cashflow', month.from, month.to],
    queryFn: () => fetchCashflow(month.from, month.to),
    staleTime: 60_000,
  });
}

function useFinanceMutation<TInput>(fn: (userId: string, input: TInput) => Promise<unknown>) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: TInput) => {
      if (!userId) throw new Error('Not signed in');
      return fn(userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.finance });
      // Balances project into finance.net_worth_minor, so the metric cache
      // is stale too.
      void queryClient.invalidateQueries({ queryKey: queryKeys.metrics });
    },
  });
}

export const useCreateAccount = () =>
  useFinanceMutation<CreateAccountInput>(createAccount);

export const useLogTransaction = () =>
  useFinanceMutation<TransactionInput>(logTransaction);

export const useRecordBalance = () =>
  useFinanceMutation<{ accountId: string; amountMinor: number }>((userId, input) =>
    recordBalance(userId, input.accountId, input.amountMinor),
  );
