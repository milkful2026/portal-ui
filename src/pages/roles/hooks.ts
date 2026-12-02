import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminRolesApi } from '../../api/client';
import { CreateRoleRequest, UpdateRoleRequest } from '../../api/types';
import { ADMIN_USERS_QUERY_KEY } from '../admin-users/hooks';

export const ROLES_QUERY_KEY = ['admin-roles'] as const;

/** Every role (with pages and user counts) plus the catalog of assignable
 * pages. SuperAdmin-only endpoint. */
export function useRolesQuery() {
  return useQuery({
    queryKey: ROLES_QUERY_KEY,
    queryFn: () => adminRolesApi.list(),
  });
}

/** Roles changes ripple into the Users list (role names, counts), so both
 * are refetched from the server rather than patched locally. */
function useInvalidateRoleData() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ADMIN_USERS_QUERY_KEY });
  };
}

export function useCreateRoleMutation() {
  const invalidate = useInvalidateRoleData();
  return useMutation({
    mutationFn: (payload: CreateRoleRequest) => adminRolesApi.create(payload),
    onSuccess: invalidate,
  });
}

export function useUpdateRoleMutation() {
  const invalidate = useInvalidateRoleData();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateRoleRequest }) => adminRolesApi.update(id, payload),
    onSuccess: invalidate,
  });
}

export function useDeleteRoleMutation() {
  const invalidate = useInvalidateRoleData();
  return useMutation({
    mutationFn: (id: string) => adminRolesApi.remove(id),
    onSuccess: invalidate,
  });
}
