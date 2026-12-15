/**
 * The signed-in learner's profile (server: /api/profile), shared with every screen.
 *
 * Cached under the current login. Navigation changes only after the server confirms setup.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { writeScoped } from '@/utils/cache';
import { withDeadline } from '@/utils/deadline';
import { scoped } from '@/utils/scope';
import type { Accent } from '@/constants/theme';
import { getJson, putJson } from '@/utils/api';

export interface Profile {
  display_name: string; avatar_seed: string; accent: Accent; goal: 'exam' | 'interview' | 'understand';
  subjects: string[]; level: 'beginner' | 'intermediate' | 'advanced'; exam_context: string; language: string;
  daily_goal: number; onboarded: boolean;
}

export const DEFAULT_PROFILE: Profile = {
  display_name: '', avatar_seed: '', accent: 'blue', goal: 'understand', subjects: [], level: 'intermediate',
  exam_context: '', language: 'English', daily_goal: 10, onboarded: false,
};


type Status = 'loading' | 'ready' | 'unavailable';
interface ProfileValue {
  profile: Profile; status: Status; workspace: string;
  retry: () => void;
  save: (changes: Partial<Profile>) => Promise<void>;
}

const ProfileContext = createContext<ProfileValue | null>(null);

function only(raw: Record<string, unknown>): Profile {
  return Object.fromEntries(Object.keys(DEFAULT_PROFILE).map(k => [k, raw[k] ?? DEFAULT_PROFILE[k as keyof Profile]])) as unknown as Profile;
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [cacheKey] = useState(() => scoped('profile'));
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [status, setStatus] = useState<Status>('loading');
  // A new login has a verified workspace prefix. Legacy UUID namespaces
  // stay isolated and get their workspace from the server when online.
  const [workspace, setWorkspace] = useState(() => /^cache:(u-[a-z0-9-]+)\./.exec(cacheKey)?.[1] ?? '');

  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  const mounted = useRef(false);
  const saving = useRef(false);
  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt(n => n + 1);
  }, []);

  useEffect(() => {
    mounted.current = true;
    const version = ++revision.current;
    const current = () => mounted.current && version === revision.current && cacheKey === scoped('profile');
    (async () => {
      const raw = await withDeadline(AsyncStorage.getItem(cacheKey), 2000).catch(() => null);
      if (!current()) return;
      // Only a completed setup may open offline. Another device may already
      // have completed a cached partial setup.
      let cached: Profile | null = null;
      try { cached = raw ? only(JSON.parse(raw)) : null; } catch { /* damaged copy */ }
      if (cached) {
        setProfile(cached);
        if (cached.onboarded) setStatus('ready');
      }
      try {
        const [fresh, me] = await withDeadline(Promise.all([
          getJson<Record<string, unknown>>('/api/profile'), getJson<{ workspace: string }>('/api/auth/me'),
        ]));
        if (!current()) return;
        const clean = only(fresh);
        setWorkspace(me.workspace);
        setProfile(clean);
        setStatus('ready');
        await writeScoped(cacheKey, JSON.stringify(clean)).catch(() => undefined);
      } catch {
        if (current()) setStatus(cached?.onboarded ? 'ready' : 'unavailable');
      }
    })();
    return () => { mounted.current = false; };
  }, [cacheKey, attempt]);

  const save = useCallback(async (changes: Partial<Profile>) => {
    const current = () => mounted.current && cacheKey === scoped('profile');
    if (!current()) throw new Error('Sign-in changed. Reopen your account.');
    if (saving.current) throw new Error('Your profile is already saving.');
    saving.current = true;
    try {
      const clean = only(await putJson<Record<string, unknown>>('/api/profile', { ...profile, ...changes }));
      if (!current()) throw new Error('Sign-in changed. Reopen your account.');
      // A late startup GET cannot roll back this acknowledged edit.
      revision.current++;
      setProfile(clean);
      await withDeadline(writeScoped(cacheKey, JSON.stringify(clean)), 2000).catch(() => undefined);
      if (!current()) throw new Error('Sign-in changed. Reopen your account.');
    } finally { saving.current = false; }
  }, [profile, cacheKey]);

  const value = useMemo(() => ({ profile, status, workspace, save, retry }), [profile, status, workspace, save, retry]);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

const SIGNED_OUT: ProfileValue = {
  profile: DEFAULT_PROFILE, status: 'unavailable', workspace: '', retry: () => {},
  save: async () => { throw new Error('Sign in to save your profile.'); },
};

/** The profile, or defaults outside a signed-in session (signed-out screens, isolated tests). */
export function useProfile(): ProfileValue {
  return useContext(ProfileContext) ?? SIGNED_OUT;
}

/** The learner's own accent colour, or blue outside a signed-in session. */
export function useAccent(): Accent {
  return useContext(ProfileContext)?.profile.accent ?? 'blue';
}
