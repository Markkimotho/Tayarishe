import { StudyArt } from '@/components/study-art';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Animated, {
  useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming,
} from 'react-native-reanimated';
import { NoteSource } from '@/components/note-source';
import { TopicChips } from '@/components/topic-chips';
import { ModelButton } from '@/components/model-button';
import { Body, Button, Card, Field, Icon, Notice, PressableScale, ProgressBar, Screen } from '@/components/ui';
import { CASCADE, PRESS_MS, SPRING_RELEASE } from '@/constants/motion';
import { accentColors, Fonts, Radius, type Accent } from '@/constants/theme';
import { useModel } from '@/hooks/use-model';
import { useTheme } from '@/hooks/use-theme';
import { getJson, postJson } from '@/utils/api';
import { cached } from '@/utils/cache';
import { masteryFor } from '@/utils/mastery';

export interface DeckSummary { id: string; name: string; card_count: number }
export interface Deck { id: string; name: string; cards: { id: string; front: string; back: string }[] }

const ART = ['sprout', 'code', 'tutor', 'notes'] as const;
const COVERS: Accent[] = ['green', 'blue', 'amber', 'coral'];

export function Cards() {
  const { model } = useModel();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [source, setSource] = useState('');
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [mastered, setMastered] = useState<Record<string, number>>({});

  // Mastery changes while studying a deck; refresh it whenever this tab comes back into view.
  useFocusEffect(useCallback(() => { masteryFor(decks).then(setMastered).catch(() => undefined); }, [decks]));

  const load = useCallback(async () => {
    setLoadError(''); setLoading(true);
    try {
      const result = await cached('decks', () => getJson<{ decks: DeckSummary[] }>('/api/flashcards'));
      setDecks(result.value?.decks ?? []); setOffline(result.offline);
    } catch (e) {
      setLoadError((e as Error).message);
    } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void Promise.resolve().then(load); }, [load]));

  const generate = async () => {
    setBusy(true); setError('');
    try {
      const deck = await postJson<Deck>('/api/flashcards/generate', { ...(model ? { model } : {}), topic: topic.trim(), ...(source ? { source } : {}), n: 10 });
      if (!deck?.cards?.length) throw new Error('No cards returned. Check your notes and try again.');
      const next = [{ id: deck.id, name: deck.name, card_count: deck.cards.length }, ...decks.filter(d => d.id !== deck.id)];
      setDecks(next);
      const saved = await Promise.all([cached(`deck:${deck.id}`, async () => deck), cached('decks', async () => ({ decks: next }))]);
      setNotice([deck.cards.length < 10 ? `Created ${deck.cards.length} of 10 cards.` : '',
        saved.every(entry => entry.saved) ? 'Available offline.' : 'Saved online. Free up space and reopen the deck to save it offline.',
      ].filter(Boolean).join(' '));
      setTopic('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return <Screen title="Flashcards" subtitle="Flip, swipe, remember." accent="green">
    {offline && <Notice text="You're offline. Showing the cards saved on this phone." />}
    <Card>
      <ModelButton />
      <Field label="Make a deck from your notes about…" accent="green" value={topic} onChangeText={setTopic} placeholder="Cell biology" />
      <TopicChips value={topic} onPick={setTopic} accent="green" />
      <NoteSource source={source} onChange={setSource} disabled={busy} />
      <Button label="Make 10 cards" accent="green" icon={{ ios: 'rectangle.stack.badge.plus', android: 'library_add' }}
        busy={busy} disabled={!topic.trim() || offline || loading} onPress={() => void generate()} />
    </Card>
    <Notice text={notice} />
    <Notice text={error} kind="error" />
    <Notice text={loadError} kind="error" />
    {!!loadError && !loading && <Button label="Retry loading decks" disabled={busy} variant="secondary" onPress={() => void load()} />}
    {decks.length === 0 && !error && !loadError && (loading ? <DeckPlaceholders /> : <EmptyDecks />)}
    <View style={styles.grid}>
      {decks.map((d, i) => <Link key={d.id} href={{ pathname: '/deck/[id]', params: { id: d.id } }} asChild>
        <DeckTile index={i} deck={d} accent={COVERS[i % COVERS.length]} mastered={mastered[d.id] ?? 0} />
      </Link>)}
    </View>
  </Screen>;
}

function DeckTile({ deck, accent, mastered, onPress, index }: { index: number; deck: DeckSummary; accent: Accent; mastered: number; onPress?: () => void }) {
  const colors = useTheme();
  const { main, deep } = accentColors(colors, accent);
  const empty = deck.card_count === 0;
  const status = empty ? 'Empty deck' : mastered === deck.card_count ? 'All mastered' : mastered > 0 ? `${mastered} of ${deck.card_count} mastered` : 'Not started';
  const reduced = useReducedMotion();
  const spread = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    spread.set(reduced ? 1 : withDelay(40 + Math.min(index, 3) * 34, withSpring(1, SPRING_RELEASE)));
  }, [index, reduced, spread]);
  const back = useAnimatedStyle(() => ({
    transform: [{ translateX: -19 * spread.get() }, { translateY: 3 }, { rotateZ: `${-18 * spread.get()}deg` }],
  }));
  const front = useAnimatedStyle(() => ({
    transform: [{ translateX: 14 * spread.get() }, { translateY: -2 * spread.get() }, { rotateZ: `${10 * spread.get()}deg` }],
  }));
  return <Animated.View entering={reduced ? undefined : CASCADE[index]} style={styles.tileSlot}>
    <PressableScale onPress={onPress}
      onPressureChange={held => {
        if (!reduced) spread.set(held ? withTiming(.18, { duration: PRESS_MS }) : withSpring(1, SPRING_RELEASE));
      }}
      accessibilityRole="link" accessibilityLabel={`${deck.name}, ${deck.card_count} cards, ${status}`}
      style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow }]}>
      <LinearGradient colors={[main, deep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cover}>
        <View style={[styles.glow, { backgroundColor: 'rgba(255,255,255,0.14)' }]} />
        {/* A fanned stack, tilted back in 3D like cards lying on a desk. */}
        <View style={styles.fan}>
          <Animated.View style={[styles.fanCard, styles.fanBack, back]} />
          <View style={[styles.fanCard, styles.fanMid]} />
          <Animated.View style={[styles.fanCard, styles.fanFront, front]}>
            <StudyArt name={ART[index % ART.length]} size={56} />
          </Animated.View>
        </View>
        {mastered === deck.card_count && !empty && <View style={styles.badge}><Icon name={{ ios: 'star.fill', android: 'star' }} size={13} color="#f29d16" /></View>}
      </LinearGradient>
      <View style={styles.tileText}>
        <Text numberOfLines={2} style={[styles.deckName, { color: colors.text }]}>{deck.name}</Text>
        <Text style={[styles.deckCount, { color: colors.textSecondary }]}>{`${deck.card_count} cards`}</Text>
        {!empty && <ProgressBar value={mastered / deck.card_count} accent={accent} label={`${deck.name} mastery`} />}
        <Text style={[styles.status, { color: mastered > 0 ? main : colors.textFaint }]}>{status}</Text>
      </View>
    </PressableScale>
  </Animated.View>;
}

function DeckPlaceholders() {
  const colors = useTheme();
  const block = { backgroundColor: colors.backgroundElement };
  return <View accessible accessibilityLabel="Loading decks" accessibilityState={{ busy: true }} style={styles.grid}>
    {[0, 1].map(i => <View key={i} style={styles.tileSlot}>
      <View style={[styles.tile, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <View style={[styles.cover, block]} />
        <View style={styles.tileText}>
          <View style={[block, { borderRadius: 8, height: 18, width: '80%' }]} />
          <View style={[block, { borderRadius: 6, height: 14, width: '45%' }]} />
          <View style={[block, { borderRadius: 4, height: 8, marginVertical: 10 }]} />
        </View>
      </View>
    </View>)}
  </View>;
}

function EmptyDecks() {
  return <Card tone="soft" accent="green" style={styles.empty}>
    <StudyArt name="cards" />
    <Body center>No decks yet.</Body>
    <Body muted center>Name a topic above and we will turn your notes into ten cards.</Body>
  </Card>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  tileSlot: { width: '50%', padding: 6 },
  tile: { borderRadius: Radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  cover: { height: 124, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glow: { position: 'absolute', width: 160, height: 160, borderRadius: 999, top: -70, right: -50 },
  fan: { width: 68, height: 76, alignItems: 'center', justifyContent: 'center', transform: [{ perspective: 600 }, { rotateX: '12deg' }] },
  fanCard: { position: 'absolute', width: 68, height: 76, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 5 } },
  fanBack: { backgroundColor: '#b3f8e5' },
  fanMid: { backgroundColor: '#ffe5a6', transform: [{ translateX: -5 }, { rotateZ: '-5deg' }] },
  fanFront: { backgroundColor: '#ffffff' },
  badge: { position: 'absolute', top: 10, right: 10, width: 26, height: 26, borderRadius: 13, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  tileText: { padding: 14, gap: 6 },
  status: { fontFamily: Fonts.bodyBold, fontSize: 13 },
  deckName: { fontFamily: Fonts.heading, fontSize: 16, lineHeight: 21 },
  deckCount: { fontFamily: Fonts.bodySemi, fontSize: 14 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 24 },
});
