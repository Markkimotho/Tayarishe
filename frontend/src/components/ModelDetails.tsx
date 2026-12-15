import { Cloud, Coins, Cpu, Settings2 } from 'lucide-react';
import type { ModelInfo } from '../api/types';
import styles from './ModelPicker.module.css';

function credits(value: string) {
  const amount = Number(value);
  if (amount > 0 && amount < 0.000001) return '<0.000001';
  return amount.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

function Cost({ info, online }: { info: ModelInfo; online: boolean }) {
  const price = info.cost;
  if (info.pullable !== false) return <>
    <strong>0 Tayarishe credits</strong>
    <p>You cover the computer, storage and electricity. A 250 W computer running for an hour uses 0.25 kWh. Multiply that by your electricity rate. Rented servers or remote providers may charge separately.</p>
  </>;
  if (price?.status === 'unmetered') return <p>This installation does not charge Tayarishe credits. Provider fees may apply.</p>;
  if (!online || price?.status !== 'metered') return <p>Price unavailable. Check again before starting a paid activity.</p>;
  return <>
    <strong>≈ {credits(price.example_credits)} credits per example call</strong>
    <p>{price.input_tokens.toLocaleString('en-US')} input tokens and {price.output_tokens.toLocaleString('en-US')} output tokens, without caching.</p>
    <dl className={styles.rates}>
      <div><dt>Input</dt><dd>{credits(price.input_per_k)}</dd></div>
      <div><dt>Output</dt><dd>{credits(price.output_per_k)}</dd></div>
      <div><dt>Cached input</dt><dd>{credits(price.cached_per_k)}</dd></div>
    </dl>
    <p className={styles.note}>Credits per 1,000 tokens. Input includes notes and instructions. Output includes the reply. A study activity can make several calls and include other checks.</p>
    <p>{info.tier === 'premium' ? 'Premium requires purchased credits.' : 'Open models accept starter or purchased credits.'} See Account for current credit pack prices.</p>
  </>;
}

export function ModelDetails({ info, online }: { info: ModelInfo; online: boolean }) {
  const local = info.local_reference;
  const hosted = info.pullable === false;
  return <>
    <p className={styles.use}>{info.recommended_use}</p>
    <section className={styles.cost}>
      <h3><Coins aria-hidden size={18} />What you pay</h3>
      <Cost info={info} online={online} />
    </section>
    <h3><Cpu aria-hidden size={18} />{hosted ? 'Self-hosted alternative' : 'Run it yourself'}</h3>
    {hosted && <p>This managed route can change models. {local ? <>Compare with <b>{local.tag}</b> for a similar task. Quality and features can differ.</> : 'There is no confirmed local equivalent.'}</p>}
    {local && <>
      <dl className={styles.stats}>
        <div><dt>Parameters</dt><dd>{local.parameters}</dd></div>
        <div><dt>Download</dt><dd>~{local.download_gb} GB</dd></div>
        <div><dt>RAM target</dt><dd>{local.memory_gb} GB</dd></div>
      </dl>
      <p>Install Ollama on a computer or server. Leave extra disk space for updates. A CPU can run the model, but a GPU with enough memory can be much faster.</p>
      <p className={styles.note}>B means billion parameters. Memory estimates assume one short session. Longer inputs, different quantization and concurrent users can increase requirements.</p>
    </>}
    {!local && !hosted && <p>{info.resources} Size and memory are unverified. Check the exact tag and hardware guidance from the model publisher.</p>}
    <h3><Cloud aria-hidden size={18} />Why use Tayarishe hosting?</h3>
    <p>Use a phone or browser without downloading weights or buying a GPU. We manage the servers and model updates. You need internet access and your requests are processed remotely.</p>
    <h3><Settings2 aria-hidden size={18} />Capabilities</h3>
    <dl className={styles.features}>
      <div><dt>Tool calling</dt><dd>{info.tools == null ? 'Not verified' : info.tools ? 'Supported' : 'Not supported'}</dd></div>
      <div><dt>Structured output</dt><dd>{info.structured_output == null ? 'Not verified' : info.structured_output ? 'Supported' : 'Not supported'}</dd></div>
    </dl>
    <p className={styles.note}>Check important answers. A larger model can be slower and can still make mistakes.</p>
  </>;
}
