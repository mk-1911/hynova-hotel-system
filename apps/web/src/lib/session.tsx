import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { SessionUser } from "@/services/types";
import { authService } from "@/services/api";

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
  const setUser = (next: SessionUser | null) => setUserState(next);
  const refreshUser = async () => {
    try {
      setUserState(await authService.me());
    } catch {
      setUserState(null);
    }
  };
  useEffect(() => {
    const expire = () => setUserState(null);
    window.addEventListener("hotelix:session-expired", expire);
    return () => window.removeEventListener("hotelix:session-expired", expire);
  }, []);
  useEffect(() => {
    let alive = true;
    authService
      .me()
      .then((next) => {
        if (alive) setUserState(next);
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
