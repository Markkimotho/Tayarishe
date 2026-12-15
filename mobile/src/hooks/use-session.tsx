import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { onSignedOut } from '@/utils/api';
import { clearCache, clearInactiveCaches } from '@/utils/cache';
import { endPurchases } from '@/utils/purchases';
import * as session from '@/utils/session';

type State = 'unavailable' | 'loading' | 'signed-out' | 'signed-in';
interface SessionValue { retry: () => void; state: State; notice: string; signIn: () => Promise<void>; signOut: () => Promise<void>; error: string }

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('loading');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const revision = useRef(0);
  const signingIn = useRef(false);
  const detach = useCallback((message: string) => {
    const logout = ++revision.current;
    setNotice(message);
    setError('');
    setState('signed-out');
    void endPurchases().catch(() => undefined);
    void clearCache().catch(() => undefined);
    void session.signOut().catch(() => {
      if (logout !== revision.current) return;
      setNotice('Could not clear saved credentials. Retry sign-out before sharing this phone.');
      setState('unavailable');
    });
    void clearInactiveCaches().catch(() => undefined);
  }, []);

  const restore = useCallback(() => {
    const initial = ++revision.current;
    session.accessToken().then(token => {
      if (initial !== revision.current) return;
      if (token) setState('signed-in');
      else detach('');
    }).catch(() => {
      if (initial !== revision.current) return;
      setNotice('Could not refresh your session. Check your connection and retry.');
      setState('unavailable');
    });
  }, [detach]);

  useEffect(() => {
    onSignedOut(() => detach('Your session ended. Sign in again to continue.'));
    restore();
    return () => onSignedOut(null);
  }, [detach, restore]);

  const retry = useCallback(() => {
    setState('loading');
    setNotice('');
    restore();
  }, [restore]);

  const signIn = useCallback(async () => {
    if (signingIn.current) return;
    signingIn.current = true;
    const login = ++revision.current;
    setError('');
    try {
      if (await session.signIn() && login === revision.current && await session.accessToken() && login === revision.current) {
        void clearInactiveCaches().catch(() => undefined);
        setNotice('');
        setState('signed-in');
      }
    } catch (e) {
      if (login === revision.current) setError((e as Error).message || 'Could not reach the sign-in page. Please retry.');
    } finally { signingIn.current = false; }
  }, []);

  const signOut = useCallback(async () => detach(''), [detach]);

  const value = useMemo(() => ({ state, notice, error, signIn, signOut, retry }), [state, notice, error, signIn, signOut, retry]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
