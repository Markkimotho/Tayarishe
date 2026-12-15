/**
 * The learner's profile for the whole web app. Loaded once after access is granted; saving is
 * confirmed by the server before navigation. If the profile cannot be loaded (an older server, a network error),
 * the app opens with defaults instead of blocking, and setup is not forced.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_PROFILE, getProfile, getWorkspace, putProfile, type Profile } from '../api/profile';

type Status = 'loading' | 'ready' | 'unavailable';
interface ProfileValue { profile: Profile; status: Status; workspace: string; save: (changes: Partial<Profile>) => Promise<void> }

const ProfileContext = createContext<ProfileValue | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [status, setStatus] = useState<Status>('loading');
  const [workspace, setWorkspace] = useState('');

  const mounted = useRef(false);
  const saving = useRef(false);
  useEffect(() => {
    mounted.current = true;
    let live = true;
    Promise.all([getProfile(), getWorkspace()])
      .then(([p, w]) => { if (live) { setProfile(p); setWorkspace(w); setStatus('ready'); } })
      .catch(() => { if (live) setStatus('unavailable'); });
    return () => { live = false; mounted.current = false; };
  }, []);

  const save = useCallback(async (changes: Partial<Profile>) => {
    if (!mounted.current) throw new Error('Sign-in changed. Reopen your account.');
    if (saving.current) throw new Error('Your profile is already saving.');
    saving.current = true;
    try {
      const stored = await putProfile({ ...profile, ...changes });
      if (!mounted.current) throw new Error('Sign-in changed. Reopen your account.');
      setProfile(stored);
    } finally { saving.current = false; }
  }, [profile]);

  const value = useMemo(() => ({ profile, status, workspace, save }), [profile, status, workspace, save]);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

const FALLBACK: ProfileValue = { profile: DEFAULT_PROFILE, status: 'unavailable', workspace: '', save: async () => { throw new Error('Profile unavailable.'); } };

export function useProfile(): ProfileValue {
  return useContext(ProfileContext) ?? FALLBACK;
}
