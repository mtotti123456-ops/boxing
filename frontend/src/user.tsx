// Session context: lightweight role gate (name + role), persisted via the
// shared storage util. The backend enforces roles on every endpoint.

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

import type { Session } from "@/src/api";
import { storage } from "@/src/utils/storage";

const NAME_KEY = "session-name";
const ROLE_KEY = "session-role";

type UserContextValue = {
  user: Session | null;
  ready: boolean;
  signIn: (session: Session) => Promise<void>;
  signOut: () => Promise<void>;
  /** Master code while Manager Mode is on (memory only, ends on exit/logout/app restart). */
  masterCode: string | null;
  enterManagerMode: (code: string) => void;
  exitManagerMode: () => void;
};

const MANAGER_SESSION: Session = { name: "المدير", role: "manager" };

const UserContext = createContext<UserContextValue | null>(null);

// Box codes a technician entered this session; wiped on logout so the next
// person on the same phone must enter them again.
export const codeCache = new Map<string, string>();

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [masterCode, setMasterCode] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const name = await storage.getItem(NAME_KEY, "");
      const role = await storage.getItem(ROLE_KEY, "");
      if (name && (role === "manager" || role === "technician")) {
        setUser({ name, role });
      }
      setReady(true);
    })();
  }, []);

  const signIn = async (session: Session) => {
    setUser(session);
    await storage.setItem(NAME_KEY, session.name);
    await storage.setItem(ROLE_KEY, session.role);
  };

  const signOut = async () => {
    codeCache.clear();
    setMasterCode(null);
    setUser(null);
    await storage.removeItem(NAME_KEY);
    await storage.removeItem(ROLE_KEY);
  };

  // Manager Mode acts as the manager for this session without changing the
  // saved login, so restarting the app always returns to the normal user.
  const effectiveUser = user && masterCode ? MANAGER_SESSION : user;

  return (
    <UserContext.Provider
      value={{
        user: effectiveUser,
        ready,
        signIn,
        signOut,
        masterCode,
        enterManagerMode: (code: string) => setMasterCode(code),
        exitManagerMode: () => setMasterCode(null),
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUser(): UserContextValue {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error("useUser must be used inside UserProvider");
  return ctx;
}
