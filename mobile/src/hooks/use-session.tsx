import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { onSignedOut } from '@/utils/api';
import { clearCache, clearInactiveCaches } from '@/utils/cache';
import { endPurchases } from '@/utils/purchases';
import * as session from '@/utils/session';

type State = 'loading' | 'signed-out' | 'signed-in';
interface SessionValue { state: State; notice: string; signIn: () => Promise<void>; signOut: () => Promise<void>; error: string }

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('loading');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const revision = useRef(0);
  useEffect(() => {
    const initial = ++revision.current;
    onSignedOut(() => {
      revision.current++;
      void clearCache().catch(() => undefined);
      void session.signOut().catch(() => undefined);
      void endPurchases().catch(() => undefined);
      setNotice('Your session ended. Sign in again to continue.'); setState('signed-out'); });
    session.accessToken().then(token => {
      if (initial === revision.current) setState(token ? 'signed-in' : 'signed-out');
    }).catch(() => {
      if (initial !== revision.current) return;
      setNotice('Could not refresh your session. Check your connection and retry.');
      setState('signed-out');
    });
    return () => onSignedOut(null);
  }, []);

  const signIn = useCallback(async () => {
    const login = ++revision.current;
    setError('');
    try {
      if (await session.signIn() && login === revision.current && await session.accessToken()) {
        await clearInactiveCaches().catch(() => undefined);
        if (login === revision.current) { setNotice(''); setState('signed-in'); }
      }
    } catch (e) {
      if (login === revision.current) setError((e as Error).message || 'Could not reach the sign-in page. Please retry.');
    }
  }, []);

  const signOut = useCallback(async () => {
    revision.current++;
    setNotice('');
    setState('signed-out');
    void endPurchases().catch(() => undefined);
    void clearCache().catch(() => undefined);
    const logout = revision.current;
    void session.signOut().catch(() => {
      if (logout === revision.current) setError('Could not clear saved credentials. Retry sign-out before sharing this phone.');
    });
  }, []);

  const value = useMemo(() => ({ state, notice, error, signIn, signOut }), [state, notice, error, signIn, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
