import type { KBSource } from '../api/types';
import { Select } from './Select';

export function NoteSource({ sources = [], value, onChange, disabled }: {
  sources?: KBSource[]; value: string; onChange: (source: string) => void; disabled: boolean;
}) {
  if (!sources.length && !value) return null;
  const names = Array.from(new Set(sources.map(s => s.source)));
  // A disappearing selection must never silently expand the search to other files.
  if (value && !names.includes(value)) names.unshift(value);
  return <Select label="Notes file" value={value} disabled={disabled} onChange={onChange}
    options={[{ value: '', label: 'All indexed notes' }, ...names.map(name => ({ value: name, label: name }))]} />;
}
