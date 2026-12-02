import { createContext, ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { jwtDecode } from 'jwt-decode';
import { AdminAccess, AdminRole, ApiError, PageKey } from '../api/types';
import { adminAccessApi, setAccessTokenGetter, setOnForbidden, setOnSessionExpired } from '../api/client';

const ACCESS_TOKEN_STORAGE_KEY = 'portal-ui.accessToken';
const ID_TOKEN_STORAGE_KEY = 'portal-ui.idToken';

interface DecodedIdToken {
  sub: string;
  email: string;
  exp: number;
}

export interface AuthUser {
  /** Database id, matching AdminUser.id. */
  id: string;
  email: string;
  name: string;
  /** Every role the admin holds, alphabetical. */
  roles: AdminRole[];
  /** Pages the admin can open: the union of their roles' pages. */
  pages: PageKey[];
}

interface AuthContextValue {
  /** Null until signed in AND the admin's page access has loaded. */
  user: AuthUser | null;
  accessToken: string | null;
  /** True while restoring a stored session or loading page access — route
   * guards wait instead of redirecting. */
  initializing: boolean;
  /** Set after JWT expiry/403-role-change forces a redirect, cleared on next login attempt. */
  sessionMessage: string | null;
  setSession: (accessToken: string, idToken: string) => void;
  clearSession: (message?: string) => void;
  /** Deliberate sign-out: unlike an expired session, the next login does
   * not return to the page the previous admin was on (their access may
   * differ). */
  logout: () => void;
  /** False right after a deliberate logout, so RequireAuth doesn't record a
   * return-to page for whoever signs in next. */
  rememberReturnPath: boolean;
  clearSessionMessage: () => void;
  /** True if the signed-in admin's roles grant `page`. */
  hasPage: (page: PageKey) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Validates the ID token (not the access token — Cognito access tokens
 * carry no `email` claim) and returns the admin's identity, or null if it's
 * malformed or expired. Roles are NOT read from the token: they live in
 * identity-auth's database and can change at any time, so page access
 * always comes from GET /v1/admin/me/access instead. */
function decodeIdentity(idToken: string): { id: string; email: string } | null {
  try {
    const decoded = jwtDecode<DecodedIdToken>(idToken);
    if (!decoded.sub) return null;
    if (decoded.exp * 1000 < Date.now()) return null;
    return { id: decoded.sub, email: decoded.email };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // accessToken: attached to every API call's Authorization header.
  const [accessToken, setAccessToken] = useState<string | null>(null);
  // idToken: never sent to the API — only checked locally for validity.
  const [idToken, setIdToken] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [rememberReturnPath, setRememberReturnPath] = useState(true);
  // Page access, tagged with the token it was loaded for so a stale answer
  // can never be shown for a different session.
  const [access, setAccess] = useState<{ token: string; data: AdminAccess } | null>(null);

  const identity = useMemo(() => (idToken ? decodeIdentity(idToken) : null), [idToken]);
  const accessLoaded = access !== null && access.token === accessToken;

  const user = useMemo<AuthUser | null>(() => {
    if (!identity || !accessLoaded) return null;
    return {
      // The admin's database id (what /v1/admin/users rows carry), not the
      // Cognito `sub` — needed for "is this row me?" checks.
      id: access.data.adminId,
      email: access.data.email || identity.email,
      name: access.data.name,
      roles: access.data.roles,
      pages: access.data.pages,
    };
  }, [identity, accessLoaded, access]);

  useEffect(() => {
    const storedAccessToken = localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    const storedIdToken = localStorage.getItem(ID_TOKEN_STORAGE_KEY);
    if (storedAccessToken && storedIdToken && decodeIdentity(storedIdToken)) {
      setAccessToken(storedAccessToken);
      setIdToken(storedIdToken);
    } else {
      localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      localStorage.removeItem(ID_TOKEN_STORAGE_KEY);
    }
    setRestoring(false);
  }, []);

  const clearSession = useCallback((message?: string) => {
    localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    localStorage.removeItem(ID_TOKEN_STORAGE_KEY);
    setAccessToken(null);
    setIdToken(null);
    setAccess(null);
    if (message) setSessionMessage(message);
  }, []);

  const setSession = useCallback((newAccessToken: string, newIdToken: string) => {
    if (!decodeIdentity(newIdToken)) {
      // An ID token that doesn't decode (malformed or already expired) must
      // not be persisted — it would keep getting attached on every request
      // while the app treats the user as signed out.
      localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      localStorage.removeItem(ID_TOKEN_STORAGE_KEY);
      setAccessToken(null);
      setIdToken(null);
      setSessionMessage('Something went wrong signing you in. Please try again.');
      return;
    }
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, newAccessToken);
    localStorage.setItem(ID_TOKEN_STORAGE_KEY, newIdToken);
    setAccessToken(newAccessToken);
    setIdToken(newIdToken);
    setSessionMessage(null);
    setRememberReturnPath(true);
  }, []);

  const logout = useCallback(() => {
    setRememberReturnPath(false);
    clearSession();
  }, [clearSession]);

  // useLayoutEffect, not useEffect: on a fresh page load, the token becomes
  // non-null in the same commit that unblocks children's mount-time
  // fetches. Layout effects run before any passive effect in that commit,
  // so client.ts's token getter is always current before the first request
  // (including the access lookup below) is sent.
  useLayoutEffect(() => {
    setAccessTokenGetter(() => accessToken);
  }, [accessToken]);

  useEffect(() => {
    setOnSessionExpired(() => {
      clearSession('Your session expired. Please log in again.');
    });
    return () => {
      setOnSessionExpired(null);
    };
  }, [clearSession]);

  // The session the latest request belongs to. A response for any other
  // token (a logout/login happened while it was in flight) is ignored, so it
  // can neither overwrite nor end the newer session.
  const currentTokenRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    currentTokenRef.current = accessToken;
  }, [accessToken]);

  /** `background`: a refresh while access is already loaded. Then only a
   * definite answer from the server (401 handled by client.ts, 403 here)
   * changes anything; a network blip or 5xx keeps the current access
   * rather than signing the admin out. The first load fails closed. */
  const loadAccess = useCallback(
    async (token: string, background: boolean) => {
      try {
        const data = await adminAccessApi.me();
        if (currentTokenRef.current !== token) return;
        setAccess({ token, data });
      } catch (err) {
        if (currentTokenRef.current !== token) return;
        if (err instanceof ApiError && err.httpStatus === 401) return; // onSessionExpired already ran
        if (background && !(err instanceof ApiError && err.httpStatus === 403)) return;
        clearSession("We couldn't load your access. Please sign in again.");
      }
    },
    [clearSession],
  );

  // Load page access whenever a new session starts (login or page load).
  useEffect(() => {
    if (accessToken && identity) {
      void loadAccess(accessToken, false);
    }
  }, [accessToken, identity, loadAccess]);

  // Re-check when the admin comes back to the tab, so a role change made by
  // a SuperAdmin shows up without a reload. The server enforces access on
  // every request regardless; this only keeps the menu in step.
  useEffect(() => {
    if (!accessToken || !accessLoaded) return;
    const onFocus = () => void loadAccess(accessToken, true);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [accessToken, accessLoaded, loadAccess]);

  // Re-check after any operation the server refused (403): the admin's
  // roles may have changed mid-session. If they lost this page, RequirePage
  // now redirects to /403 and the menu drops it; if their account was
  // deactivated, the access lookup itself is refused and they're signed out.
  // Several refused calls at once (e.g. a page's parallel fetches) trigger
  // only one lookup.
  const forbiddenCheckInFlight = useRef(false);
  useEffect(() => {
    if (!accessToken || !accessLoaded) return;
    setOnForbidden(() => {
      if (forbiddenCheckInFlight.current) return;
      forbiddenCheckInFlight.current = true;
      void loadAccess(accessToken, true).finally(() => {
        forbiddenCheckInFlight.current = false;
      });
    });
    return () => setOnForbidden(null);
  }, [accessToken, accessLoaded, loadAccess]);

  const hasPage = useCallback((page: PageKey) => Boolean(user?.pages.includes(page)), [user]);

  // Still working out who the user is: restoring from storage, or signed in
  // but page access not loaded yet.
  const initializing = restoring || (Boolean(accessToken) && Boolean(identity) && !accessLoaded);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      initializing,
      sessionMessage,
      setSession,
      clearSession,
      clearSessionMessage: () => setSessionMessage(null),
      logout,
      rememberReturnPath,
      hasPage,
    }),
    [
      user,
      accessToken,
      initializing,
      sessionMessage,
      setSession,
      clearSession,
      logout,
      rememberReturnPath,
      hasPage,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
