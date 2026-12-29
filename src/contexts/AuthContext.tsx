import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type {
  Market,
  SettlementType,
  UserPrivateDoc,
  UserProfileDoc,
} from '../types';
import {
  ApiError,
  apiRequest,
  registerUnauthorizedHandler,
  setAuthToken,
} from '../lib/api';

export interface AppUser {
  uid: string;
  displayName: string;
  email: string;
  phoneNumber: string;
}

export interface RegisterInput {
  name: string;
  role: 'collector' | 'trader';
  phone: string;
  email?: string;
  password: string;
  region?: string;
  marketId?: string;
  businessName?: string;
  stallNumber?: string;
  settlementType?: SettlementType;
}

export interface SetupAdminInput {
  name: string;
  email: string;
  phone?: string;
  password: string;
}

interface AuthResponsePayload {
  token: string;
  user: AppUser;
  profile: UserProfileDoc;
  privateInfo: UserPrivateDoc;
}

interface BootstrapStatusPayload {
  needsAdminSetup: boolean;
  passcodeConfigured: boolean;
  markets: Market[];
}

interface AuthContextValue {
  authReady: boolean;
  user: AppUser | null;
  profile: UserProfileDoc | null;
  privateInfo: UserPrivateDoc | null;
  bootstrapMarkets: Market[];
  needsAdminSetup: boolean;
  isAdmin: boolean;
  isSuspended: boolean;
  authBusy: boolean;
  authError: string | null;
  authNotice: string | null;
  clearAuthError: () => void;
  clearAuthNotice: () => void;
  signIn: (identifier: string, password: string) => Promise<boolean>;
  register: (input: RegisterInput) => Promise<boolean>;
  setupAdmin: (input: SetupAdminInput) => Promise<boolean>;
  updateAvatar: (avatarUrl: string | null) => Promise<{ ok: boolean; error?: string }>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateDoc | null>(null);
  const [bootstrapMarkets, setBootstrapMarkets] = useState<Market[]>([]);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<BootstrapStatusPayload>('/api/auth/bootstrap-status', {
        skipAuthRedirect: true,
      });
      setNeedsAdminSetup(Boolean(data.needsAdminSetup));
      if (Array.isArray(data.markets) && data.markets.length > 0) {
        setBootstrapMarkets(data.markets);
      }
    } catch {
      // Keep UI usable even if offline temporarily
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null);
      setProfile(null);
      setPrivateInfo(null);
      setAuthNotice('Your session expired. Please sign in again.');
    });
    return () => registerUnauthorizedHandler(null);
  }, []);

  const applyAuthSuccess = useCallback((res: AuthResponsePayload) => {
    setAuthToken(res.token);
    setUser(res.user);
    setProfile(res.profile);
    setPrivateInfo(res.privateInfo);
    setAuthError(null);
    setAuthNotice(null);
    if (res.profile.role === 'admin') {
      setNeedsAdminSetup(false);
    }
  }, []);

  const signIn = useCallback(
    async (identifier: string, password: string): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const res = await apiRequest<AuthResponsePayload>('/api/auth/login', {
          method: 'POST',
          body: { identifier, password },
          skipAuthRedirect: true,
        });
        applyAuthSuccess(res);
        return true;
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Unable to sign in right now. Please try again.';
        setAuthError(msg);
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [applyAuthSuccess]
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const res = await apiRequest<AuthResponsePayload>('/api/auth/register', {
          method: 'POST',
          body: input,
          skipAuthRedirect: true,
        });
        applyAuthSuccess(res);
        return true;
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Unable to create account right now. Please try again.';
        setAuthError(msg);
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [applyAuthSuccess]
  );

  const setupAdmin = useCallback(
    async (input: SetupAdminInput): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const res = await apiRequest<AuthResponsePayload>('/api/auth/setup-admin', {
          method: 'POST',
          body: input,
          skipAuthRedirect: true,
        });
        applyAuthSuccess(res);
        void refreshBootstrap();
        return true;
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Unable to complete administrator setup.';
        setAuthError(msg);
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [applyAuthSuccess, refreshBootstrap]
  );

  const updateAvatar = useCallback(
    async (avatarUrl: string | null): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await apiRequest<{ ok: boolean; avatarUrl: string | null }>(
          '/api/profile/avatar',
          {
            method: 'PUT',
            body: { avatarUrl },
          }
        );
        setProfile((prev) =>
          prev ? { ...prev, avatarUrl: res.avatarUrl || undefined } : prev
        );
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Could not save profile photo. Please try again.';
        return { ok: false, error: msg };
      }
    },
    []
  );

  const signOutUser = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
    } catch {
      // Ignore network errors on sign-out
    } finally {
      setAuthToken(null);
      setUser(null);
      setProfile(null);
      setPrivateInfo(null);
      setAuthError(null);
      setAuthNotice(null);
      void refreshBootstrap();
    }
  }, [refreshBootstrap]);

  const isAdmin = profile?.role === 'admin' && profile.status !== 'suspended';
  const isSuspended = profile?.status === 'suspended';

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        profile,
        privateInfo,
        bootstrapMarkets,
        needsAdminSetup,
        isAdmin,
        isSuspended,
        authBusy,
        authError,
        authNotice,
        clearAuthError,
        clearAuthNotice,
        signIn,
        register,
        setupAdmin,
        updateAvatar,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
