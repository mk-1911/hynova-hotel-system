import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { SessionUser } from "@/services/types";
import { authService } from "@/services/api";
import { UNAUTHORIZED_EVENT } from "@/services/http";

/** Set when the backend rejects a request because the session expired. */
export const SESSION_EXPIRED_KEY = "hx-session-expired";

type Ctx = {
  user: SessionUser | null;
  ready: boolean;
  setUser: (u: SessionUser | null) => void;
  refreshUser: () => Promise<void>;
};
const SessionContext = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const userRef = useRef<SessionUser | null>(null);

  const setUser = (next: SessionUser | null) => {
    userRef.current = next;
    setUserState(next);
  };

  const refreshUser = async () => {
    try {
      setUser(await authService.me());
    } catch {
      setUser(null);
    }
  };

  useEffect(() => {
    let alive = true;
    authService
      .me()
      .then((next) => {
        if (!alive) return;
        userRef.current = next;
        setUserState(next);
      })
      .catch(() => {
        if (alive) setUserState(null);
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // The session cookie can expire while the app is open. Drop the cached user
  // so the route guard redirects, and leave a marker the login page can show.
  useEffect(() => {
    const onUnauthorized = () => {
      if (!userRef.current) return;

      userRef.current = null;
      setUserState(null);

      try {
        window.sessionStorage.setItem(SESSION_EXPIRED_KEY, "1");
      } catch {
        /* storage unavailable (private mode) */
      }
    };

    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  return (
    <SessionContext.Provider value={{ user, ready, setUser, refreshUser }}>
      {children}
    </SessionContext.Provider>
  );
}
export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession outside provider");
  return context;
}
