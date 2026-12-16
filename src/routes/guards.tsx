import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { PageKey } from '../api/types';
import { useIsSuperAdmin } from '../hooks/useIsSuperAdmin';
import { useAuth } from '../auth/AuthContext';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, initializing, rememberReturnPath } = useAuth();
  const location = useLocation();

  if (initializing) return null;

  if (!user) {
    // Remember where to come back to (deep link, expired session) — but not
    // after a deliberate logout, when the next person may lack access.
    return <Navigate to="/login" state={rememberReturnPath ? { from: location } : undefined} replace />;
  }

  return <>{children}</>;
}

/** Shows `children` only if the signed-in admin's roles grant `page`;
 * otherwise sends them to /403. Denies by default: a missing `user` is
 * treated the same as a missing page, so the guard fails closed on its own
 * rather than relying on being nested under RequireAuth.
 *
 * This is UX only — every API behind these pages checks the same page
 * access server-side. */
export function RequirePage({ page, children }: { page: PageKey; children: ReactNode }) {
  const { hasPage } = useAuth();

  if (!hasPage(page)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}

/** Like RequirePage, for screens only a SuperAdmin may use (editing an
 * offline sale). Sends anyone else to /403. */
export function RequireSuperAdmin({ children }: { children: ReactNode }) {
  const isSuperAdmin = useIsSuperAdmin();
  if (!isSuperAdmin) return <Navigate to="/403" replace />;
  return <>{children}</>;
}
