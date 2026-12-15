import { createContext, useContext, useState, type ReactNode } from 'react';

import { useProfile } from '@/hooks/use-profile';

type Choice = { model?: string; select: (id?: string) => void };
const ModelContext = createContext<Choice>({ select: () => {} });

// A paid choice lives only for this sign-in. Never persist it in shared device storage.
export function ModelProvider({ children }: { children: ReactNode }) {
  const { workspace } = useProfile();
  const [choice, setChoice] = useState<{ workspace: string; id?: string }>();
  const model = choice?.workspace === workspace ? choice?.id : undefined;
  return <ModelContext.Provider value={{ model, select: id => setChoice({ workspace, id }) }}>
    {children}
  </ModelContext.Provider>;
}

export function useModel() {
  return useContext(ModelContext);
}
