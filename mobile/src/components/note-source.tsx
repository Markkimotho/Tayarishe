import { useState } from 'react';
import { getJson } from '@/utils/api';
import { Body, Button, Notice } from './ui';

interface Source { source: string; chunks: number }

export function NoteSource({ source, onChange, disabled }: {
  source: string; onChange: (value: string) => void; disabled: boolean;
}) {
  const [options, setOptions] = useState<Source[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function load() {
    setLoading(true);
    setError('');
    try {
      const { sources } = await getJson<{ sources: Source[] }>('/api/kb/sources');
      const available = sources.filter(item => item.chunks > 0);
      if (!available.length) setError('No indexed notes yet. Add a PDF or photo in Study and wait for indexing.');
      setOptions(available);
    } catch { setError('Could not load your notes. Reconnect and try again.'); }
    finally { setLoading(false); }
  }
  function select(value: string) {
    onChange(value);
    setOptions([]);
    setError('');
  }
  return <>
    <Body muted>{source ? `Only notes named ${source}` : 'All indexed notes'}</Body>
    <Button label={options.length ? 'Close note list' : 'Choose notes'} variant="secondary" compact
      disabled={disabled} busy={loading} onPress={() => options.length ? setOptions([]) : void load()} />
    {!!source && <Button label="Use all indexed notes" variant="ghost" compact disabled={disabled} onPress={() => select('')} />}
    {options.map(item => <Button key={item.source} label={item.source} disabled={disabled}
      variant="secondary" onPress={() => select(item.source)} />)}
    <Notice text={error} kind="error" />
  </>;
}
