import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  ApiClientError,
  registerApiLifecycleHooks,
  setSessionCsrfToken,
  setSessionUser,
  verifySessionIdentity,
} from "@/api/client";
import { m1Api } from "@/api/m1";
import type { SessionUserPublic, SetupStatusResponse } from "@/api/types";

export interface AuthBootstrapState {
  isBootstrapping: boolean;
  bootstrapError: string | null;
  setupStatus: SetupStatusResponse | null;
  user: SessionUserPublic | null;
  refreshBootstrap: () => Promise<{
    setupStatus: SetupStatusResponse;
    user: SessionUserPublic | null;
  }>;
  setAuthenticatedUser: (user: SessionUserPublic) => void;
  markInitializedWithUser: (user: SessionUserPublic) => void;
  logoutAndClear: () => Promise<void>;
}

const AuthContext = React.createContext<AuthBootstrapState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [isBootstrapping, setIsBootstrapping] = React.useState(true);
  const [bootstrapError, setBootstrapError] = React.useState<string | null>(null);
  const [setupStatus, setSetupStatus] =
    React.useState<SetupStatusResponse | null>(null);
  const [user, setUser] = React.useState<SessionUserPublic | null>(null);
  const [isVerifyingSession, setIsVerifyingSession] = React.useState(false);
  const [sessionError, setSessionError] = React.useState<string | null>(null);
  const concealed = isVerifyingSession || Boolean(sessionError);
  const bootstrapRequest = React.useRef<ReturnType<AuthBootstrapState["refreshBootstrap"]> | null>(null);

  React.useLayoutEffect(() => {
    if (!concealed) delete document.documentElement.dataset.sessionConcealed;
  }, [concealed, user]);

  const refreshBootstrap = React.useCallback(() => {
    // StrictMode replays the startup effect. Share its in-flight authentication
    // request so two responses cannot race to establish the same session.
    if (bootstrapRequest.current) return bootstrapRequest.current;
    const request = (async () => {
      setBootstrapError(null);
      const status = await m1Api.getSetupStatus();
      setSetupStatus(status);

      if (!status.initialized) {
        setSessionCsrfToken(null);
        setSessionUser(null);
        setUser(null);
        queryClient.clear();
        return { setupStatus: status, user: null };
      }

      try {
        const me = await m1Api.getMe();
        setSessionUser(me.user);
        setUser(me.user);
        return { setupStatus: status, user: me.user };
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          setSessionCsrfToken(null);
          setSessionUser(null);
          setUser(null);
          queryClient.clear();
          return { setupStatus: status, user: null };
        }
        throw err;
      }
    })();
    bootstrapRequest.current = request;
    const release = () => { if (bootstrapRequest.current === request) bootstrapRequest.current = null; };
    void request.then(release, release);
    return request;
  }, [queryClient]);

  React.useEffect(() => {
    registerApiLifecycleHooks({
      onVersionConflict: () => {
        void queryClient.invalidateQueries();
      },
      onUnauthorized: () => {
        setSessionUser(null);
        setUser(null);
        queryClient.clear();
      },
      onIdentityChanged: (nextUser) => {
        setSessionUser(nextUser);
        queryClient.clear();
        setUser(nextUser);
      },
      onSessionVerificationStart: () => {
        // Covers both the retained shell and dialogs portalled outside its DOM.
        document.documentElement.dataset.sessionConcealed = "true";
        setSessionError(null);
        setIsVerifyingSession(true);
      },
      onSessionVerified: (nextUser, identityChanged) => {
        if (identityChanged) queryClient.clear();
        setUser(nextUser);
      },
      onSessionVerificationEnd: (error) => {
        setSessionError(error);
        setIsVerifyingSession(false);
      },
    });
    return () => {
      registerApiLifecycleHooks({});
      delete document.documentElement.dataset.sessionConcealed;
    };
  }, [queryClient]);

  React.useEffect(() => {
    if (isBootstrapping || !user) return;
    const check = () => {
      void verifySessionIdentity().then(async nextUser => {
        if (nextUser?.id === user.id && nextUser.role === user.role) {
          await queryClient.cancelQueries({ queryKey: ["m4", "employee-wages"] });
          void queryClient.invalidateQueries({ queryKey: ["m4", "employee-wages"] });
        }
      }).catch(() => { /* Keep private content concealed; the retry control remains available. */ });
    };
    const visible = () => { if (document.visibilityState === "visible") check(); };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", visible);
    return () => { window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", visible); };
  }, [isBootstrapping, user, queryClient]);

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        await refreshBootstrap();
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error
            ? err.message
            : "无法连接服务端，请确认后端服务已启动";
        setBootstrapError(msg);
      } finally {
        if (active) {
          setIsBootstrapping(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshBootstrap]);

  const setAuthenticatedUser = React.useCallback(
    (nextUser: SessionUserPublic) => {
      setSessionUser(nextUser);
      setUser(nextUser);
    },
    []
  );

  const markInitializedWithUser = React.useCallback(
    (nextUser: SessionUserPublic) => {
      setSessionUser(nextUser);
      setSetupStatus((prev) => ({
        initialized: true,
        setupTokenRequired: prev?.setupTokenRequired ?? false,
      }));
      setUser(nextUser);
    },
    []
  );

  const logoutAndClear = React.useCallback(async () => {
    try {
      await m1Api.logout();
    } catch (err) {
      if (!(err instanceof ApiClientError && err.status === 401)) {
        throw err;
      }
    }
    setSessionCsrfToken(null);
    setSessionUser(null);
    setUser(null);
    queryClient.clear();
    try {
      const status = await m1Api.getSetupStatus();
      setSetupStatus(status);
    } catch {
      // 忽略重新预热异常
    }
  }, [queryClient]);

  const value = React.useMemo<AuthBootstrapState>(
    () => ({
      isBootstrapping,
      bootstrapError,
      setupStatus,
      user,
      refreshBootstrap,
      setAuthenticatedUser,
      markInitializedWithUser,
      logoutAndClear,
    }),
    [
      isBootstrapping,
      bootstrapError,
      setupStatus,
      user,
      refreshBootstrap,
      setAuthenticatedUser,
      markInitializedWithUser,
      logoutAndClear,
    ]
  );

  return <AuthContext.Provider value={value}>
    <style>{`html[data-session-concealed] body * { visibility: hidden !important; pointer-events: none !important; }
html[data-session-concealed] [data-session-status], html[data-session-concealed] [data-session-status] * { visibility: visible !important; pointer-events: auto !important; }`}</style>
    <div hidden={concealed} aria-hidden={concealed || undefined}>{children}</div>
    <AlertDialog open={concealed}>
      <AlertDialogContent data-session-status className="z-[1000]" onEscapeKeyDown={event => event.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{sessionError ? "暂时无法核实登录账号，页面内容已隐藏。" : "正在核实当前登录账号…"}</AlertDialogTitle>
          <AlertDialogDescription>核实完成后恢复工作台；同一账号的未提交内容会保留。</AlertDialogDescription>
        </AlertDialogHeader>
        {sessionError && <Button autoFocus size="touch" onClick={() => { void verifySessionIdentity().catch(() => {}); }}>重新核实账号</Button>}
      </AlertDialogContent>
    </AlertDialog>
  </AuthContext.Provider>;
}

export function useAuth(): AuthBootstrapState {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth 必须在 AuthProvider 内使用");
  }
  return ctx;
}
