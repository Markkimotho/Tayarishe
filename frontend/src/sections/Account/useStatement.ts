import { useCallback, useEffect, useRef, useState } from 'react';
import { getBalance, getHistory, getPacks, type Balance, type HistoryEntry, type Pack } from '../../api/billing';

type State = 'loading' | 'ready' | 'failed';

export function useStatement() {
  const [balance, setBalance] = useState<Balance | null>(null);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [balanceState, setBalanceState] = useState<State>('loading');
  const [packState, setPackState] = useState<State>('loading');
  const [historyState, setHistoryState] = useState<State>('loading');
  const generation = useRef(0);
  const readingPage = useRef(false);

  const readHistory = useCallback(async (current: number, cursor?: number) => {
    readingPage.current = true;
    setHistoryState('loading');
    try {
      const page = await getHistory(cursor);
      if (current !== generation.current) return;
      if (cursor && page.next_before_id && page.next_before_id >= cursor) throw new Error('Invalid cursor');
      setHistory(previous => {
        const combined = cursor ? [...previous, ...page.entries] : page.entries;
        return Array.from(new Map(combined.map(item => [item.id, item])).values());
      });
      setNextBefore(page.next_before_id);
      setHistoryState('ready');
    } catch {
      if (current === generation.current) setHistoryState('failed');
    } finally {
      if (current === generation.current) readingPage.current = false;
    }
  }, []);

  const refresh = useCallback(() => {
    const current = ++generation.current;
    setBalanceState('loading');
    setPackState('loading');
    void getBalance().then(result => {
      if (current !== generation.current) return;
      setUnavailable(false);
      setBalance(result);
      setBalanceState('ready');
    }, error => {
      if (current !== generation.current) return;
      setUnavailable(error?.status === 404);
      setBalanceState('failed');
    });
    void getPacks().then(result => {
      if (current !== generation.current) return;
      setPacks(result.packs);
      setPackState('ready');
    }, () => {
      if (current === generation.current) setPackState('failed');
    });
    void readHistory(current);
  }, [readHistory]);

  useEffect(() => {
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      generation.current++;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [refresh]);

  const more = () => {
    if (nextBefore && !readingPage.current) void readHistory(generation.current, nextBefore);
  };
  return { balance, balanceState, packs, packState, history, historyState, nextBefore, unavailable, refresh, more };
}
