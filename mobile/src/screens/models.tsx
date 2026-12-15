import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Body, Button, Card, Heading, Notice, Screen } from '@/components/ui';
import { useModel } from '@/hooks/use-model';
import { getJson } from '@/utils/api';

type Model = {
  id: string; installed: boolean; recommended_use: string; pullable?: boolean; tier?: 'open' | 'premium' | null;
  cost?: { status: 'local' | 'unavailable' | 'unmetered' }
    | { status: 'metered'; input_per_k: string; output_per_k: string; cached_per_k: string;
        input_tokens: number; output_tokens: number; example_credits: string };
  local_reference?: { tag: string; parameters: string; download_gb: number; memory_gb: number } | null;
};
type Catalogue = { default_model?: string | null; catalogue?: Model[] };

function priceLabel(item: Model) {
  if (item.pullable !== false) return '0 Tayarishe credits';
  if (item.cost?.status === 'unmetered') return 'Credit billing is off';
  if (item.cost?.status !== 'metered') return 'Price unavailable';
  return `≈ ${item.cost.example_credits} credits per example call`;
}

function Details({ item }: { item: Model }) {
  const { cost, local_reference: local } = item;
  const hosted = item.pullable === false;
  return <>
    {hosted && cost?.status === 'metered' && <>
      <Body>{`For ${cost.input_tokens} input and ${cost.output_tokens} output tokens without caching. An activity may use several calls and additional checks.`}</Body>
      <Body>{`Credits per 1,000 tokens\nInput  ${Number(cost.input_per_k)}   ·   Output  ${Number(cost.output_per_k)}\nCached input  ${Number(cost.cached_per_k)}`}</Body>
      <Body muted>{item.tier === 'premium' ? 'Premium requires purchased credits.' : 'You can use starter or purchased credits.'}</Body>
    </>}
    {hosted && cost?.status === 'unmetered' && <Body>Provider fees may apply.</Body>}
    {hosted && cost?.status !== 'metered' && cost?.status !== 'unmetered' && <Body>Check the price again before starting a paid activity.</Body>}
    <Heading level={3}>{hosted ? 'Self-hosted alternative' : 'Run it yourself'}</Heading>
    {hosted && <Body muted>Hosted routes can change models. A local alternative can give different results.</Body>}
    {local ? <>
      <Body>{`${local.tag} · ${local.parameters} parameters\n~${local.download_gb} GB download · ${local.memory_gb} GB RAM target`}</Body>
      <Body muted>Use Ollama on a computer or server. B means billion. Memory is estimated for one short session. Allow extra disk space and more memory for longer inputs. A GPU can speed up CPU inference.</Body>
    </> : <Body muted>No confirmed hardware figures. Check the exact model with the provider.</Body>}
    <Body>You cover equipment, storage and power. A computer drawing 250 W uses 0.25 kWh per hour. Rental fees may apply.</Body>
  </>;
}

export function Models() {
  const { model, select } = useModel();
  const [data, setData] = useState<Catalogue>();
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState<string>();
  useEffect(() => {
    let live = true;
    getJson<Catalogue>('/api/models').then(result => {
      if (live) setData(result);
    }).catch(() => { if (live) setData({}); });
    return () => { live = false; };
  }, [attempt]);

  const close = () => router.canGoBack() ? router.back() : router.replace('/account');
  const choose = (id?: string) => { select(id); close(); };
  const current = model ?? data?.default_model;
  const entries = data?.catalogue ?? [];
  return <Screen title="Model info" right={<Button label="Close" compact variant="secondary" onPress={close} />}>
    <Card tone="soft">
      <Heading level={3}>{current ? `Current · ${current}` : 'Server default'}</Heading>
      <Body>Applies to study messages, quizzes, flashcards and new Coach sessions until you sign out or restart. Ongoing Coach sessions keep their model.</Body>
      {model && <Button label="Use server default" variant="secondary" onPress={() => choose()} />}
    </Card>
    <Heading level={3}>Why use Tayarishe hosting?</Heading>
    <Body muted>Use your phone without a GPU or model downloads. We handle server setup and updates. Requests are processed remotely and need internet access. See Account for credit pack prices.</Body>
    {!data ? <ActivityIndicator accessibilityLabel="Loading models" /> : !entries.length ? <>
      <Notice kind="error" text="Models are unavailable. Check your connection and try again." />
      <Button label="Retry models" onPress={() => { setData(undefined); setAttempt(n => n + 1); }} />
    </> : entries.map(item => {
      const open = expanded === item.id;
      return <Card key={item.id} tone={current === item.id ? 'soft' : 'surface'}>
        <Heading level={3}>{item.id}</Heading>
        <Body>{item.recommended_use}</Body>
        <Body muted>{priceLabel(item)}</Body>
        <Button label={open ? 'Hide details' : `Details for ${item.id}`} compact variant="secondary"
          onPress={() => setExpanded(open ? undefined : item.id)} />
        {open && <>
          <Details item={item} />
          {!item.installed ? <Body muted>Install on your server using the web app before selecting this model.</Body>
            : current === item.id ? <Body>Currently selected</Body>
            : <Button label={`Use ${item.id}`} onPress={() => choose(item.id)} />}
        </>}
      </Card>;
    })}
  </Screen>;
}
