import { SUPER_ADMIN_ROLE } from '../api/types';
import { useAuth } from '../auth/AuthContext';

/** True if the signed-in admin holds the SuperAdmin role. UX only: the
 * services check the role again on every SuperAdmin action. */
export function useIsSuperAdmin(): boolean {
  const { user } = useAuth();
  return Boolean(user?.roles.includes(SUPER_ADMIN_ROLE));
}
