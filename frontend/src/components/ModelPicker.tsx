import { useEffect, useId, useRef, useState } from "react";
import { X } from 'lucide-react';
import { ModelDetails } from './ModelDetails';
import { streamPost } from '../api/stream';
import { useModelContext } from "../context/ModelContext";
import { Select, type SelectOption } from "./Select";
import styles from "./ModelPicker.module.css";

export function ModelPicker() {
  const { supported, installed, selected, setSelected, refresh, catalogue, online } =
    useModelContext();
  const [pulling, setPulling] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const infoId = useId();
  const [preview, setPreview] = useState('');
  const detail = catalogue?.find(m => m.id === (preview || selected));
  useEffect(() => { dialog.current?.close(); setMsg(null); }, [selected]);

  const info = catalogue?.find(m => m.id === selected);
  const isInstalled = info?.installed ?? installed.includes(selected);
  const canPull = info?.pullable !== false;  // hosted deployments manage models for you

  const options: SelectOption[] = [...new Set([...supported, ...(selected ? [selected] : [])])].map(value => {
    const entry = catalogue?.find(m => m.id === value);
    const ready = entry?.installed ?? installed.includes(value);
    const hint = !online ? (canPull ? 'unavailable: Ollama offline' : 'unavailable: service offline')
      : entry?.tier ?? (ready ? 'installed' : entry?.local_reference ? `${entry.local_reference.download_gb} GB` : entry?.availability ?? 'unknown');
    return { value, label: value, hint };
  });

  const pull = async () => {
    const size = info?.local_reference?.download_gb;
    if (size && size >= 9 && !window.confirm(`Download ${selected} (about ${size} GB) to the Ollama server? Plan for ${info?.local_reference?.memory_gb} GB of RAM and extra free disk space.`)) return;
    setPulling(true);
    setMsg(`Pulling ${selected}…`);
    try {
      let failed = false;
      await streamPost('/api/models/pull/stream', { model: selected }, { onEvent(event) {
        if (event.type === 'progress') setMsg(`${event.status}${event.total ? ` · ${Math.round(event.completed / event.total * 100)}%` : ''}`);
        if (event.type === 'error') { failed = true; setMsg(event.message); }
      } });
      if (!failed) setMsg('Model ready.');
      await refresh();
    } catch {
      setMsg("Pull failed.");
    } finally {
      setPulling(false);
    }
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.selectBox}>
        <Select
          ariaLabel="Model"
          value={selected}
          options={options}
          disabled={pulling}
          onChange={setSelected}
          placeholder="Model"
        />
      </div>
      {!isInstalled && selected && canPull && (
        <button
          type="button"
          className={styles.pull}
          onClick={pull}
          disabled={pulling || !online}
        >
          {pulling ? "Pulling…" : "Pull"}
        </button>
      )}
      {info && <>
        <button type="button" className={styles.infoButton} aria-haspopup="dialog"
          onClick={() => {
            setPreview(selected);
            dialog.current?.showModal();
            if (dialog.current) dialog.current.scrollTop = 0;
            if (!canPull) void refresh();
          }}>Model info</button>
        <dialog ref={dialog} className={styles.info} aria-labelledby={infoId}
          onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
          <div className={styles.infoHeader}>
            <div>
              <span className={styles.eyebrow}>{canPull ? 'Self-hosted' : `Hosted · ${detail?.tier ?? 'Managed'}`}</span>
              <h2 id={infoId}>{detail?.id ?? selected}</h2>
            </div>
            <button type="button" autoFocus aria-label="Close model info" onClick={() => dialog.current?.close()}><X aria-hidden size={20} /></button>
          </div>
          <div className={styles.body}>
            {catalogue.length > 1 && <div className={styles.compare}>
              <select aria-label="Compare models" value={preview || selected} onChange={e => setPreview(e.target.value)}>
                {catalogue.map(m => <option key={m.id} value={m.id}>{m.id}{m.id === selected ? ' · selected' : ''}</option>)}
              </select>
              {preview && preview !== selected && <button type="button" className={styles.pull} disabled={pulling}
                onClick={() => { dialog.current?.close(); setSelected(preview); }}>Select model</button>}
            </div>}
            {detail && <>
              <p className={styles.availability}>{!online ? (canPull ? 'Ollama is offline' : 'The model service is offline') : detail.installed ? (canPull ? 'Installed and ready' : 'Available') : 'Not installed'}</p>
              <ModelDetails info={detail} online={online} />
            </>}
          </div>
        </dialog>
      </>}
      {msg && <span role="status" className={styles.msg}>{msg}</span>}
    </div>
  );
}
