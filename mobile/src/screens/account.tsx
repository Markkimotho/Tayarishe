import * as SecureStore from 'expo-secure-store';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { HelpLink } from '@/components/help-link';
import { Avatar } from '@/components/avatar';
import { Body, Button, Card, Field, Icon, Notice, PressableScale, Screen } from '@/components/ui';
import { Fonts, Radius } from '@/constants/theme';
import { useProfile, type Profile } from '@/hooks/use-profile';
import { useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { deleteRequest, getJson, postJson } from '@/utils/api';
import { haptics } from '@/utils/haptics';
import { buy, purchasesAvailable, startPurchases, storePrices } from '@/utils/purchases';

interface Balance { available_credits: number; reserved_credits: number; starter_credits: number }
interface Pack { id: string; price: string; credits: number; available: boolean; product_id?: string | null }
interface Page { entries: Entry[]; next_before_id?: number | null }
interface Entry { id: number; when: string; label: string; credits: number }

const number = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });

export function Account() {
  const colors = useTheme();
  const { signOut } = useSession();
  const { profile, workspace } = useProfile();
  const accent = profile.accent;
  const [balance, setBalance] = useState<Balance | null>(null);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [cursor, setCursor] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [receiptKey, setReceiptKey] = useState('');
  const charging = useRef(false);
  const live = useRef(true);
  const latestRead = useRef(0);
  const [history, setHistory] = useState<Entry[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [buying, setBuying] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const polling = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async (key = receiptKey) => {
    const read = ++latestRead.current;
    const receipt = key ? await SecureStore.getItemAsync(key) : null;
    let confirmed = '';
    if (receipt && receipt !== 'unknown') {
      const result = await postJson<{ status: string }>('/api/billing/store-receipt', { transaction_id: receipt });
      if (['completed', 'refunded', 'refunded_partially'].includes(result.status)) confirmed = result.status;
    }
    const [b, h] = await Promise.all([getJson<Balance>('/api/billing/balance'), getJson<Page>('/api/billing/history')]);
    if (!live.current || read !== latestRead.current) return false;
    setBalance(b); setHistory(h.entries); setCursor(h.next_before_id ?? null);
    if (!receipt) return false;
    if (!confirmed) {
      setPending(true);
      setNotice(receipt === 'unknown' ? 'Payment status is uncertain. Check your store receipt and contact support before buying again.'
        : 'Store purchase received. Checking for your credits. Please do not buy again.');
      return false;
    }
    await SecureStore.deleteItemAsync(key);
    setPending(false); setError('');
    if (confirmed === 'completed') haptics.success();
    setNotice(confirmed === 'completed' ? 'Purchase confirmed. Your balance has been refreshed.' : 'The store reported a refund. Check your updated balance.');
    return true;
  }, [receiptKey]);

  useFocusEffect(useCallback(() => {
    void refresh().catch(e => setError(e.message));
  }, [refresh]));

  const more = async () => {
    if (cursor == null) return;
    try {
      const page = await getJson<Page>(`/api/billing/history?before_id=${cursor}`);
      setHistory(old => [...old, ...page.entries.filter(entry => !old.some(e => e.id === entry.id))]);
      setCursor(page.next_before_id ?? null);
    } catch (e) { setError((e as Error).message); }
  };

  useEffect(() => {
    live.current = true;
    (async () => {
      try {
        const p = await getJson<{ packs: Pack[] }>('/api/billing/packs?channel=store');
        setPacks(p.packs);
        const me = await getJson<{ workspace: string }>('/api/auth/me');
        const key = 'tayarishe.receipt.' + me.workspace;
        const existing = await SecureStore.getItemAsync(key);
        if (!live.current) return;
        setPending(!!existing); setReceiptKey(key);
        if (await startPurchases(me.workspace)) {
          setPrices(await storePrices(p.packs.map(x => x.product_id).filter((x): x is string => !!x)));
        }
      } catch (e) {
        setError((e as Error).message);
      }
    })();
    return () => { live.current = false; if (polling.current) clearTimeout(polling.current); };
  }, []);

  const purchase = async (pack: Pack) => {
    if (charging.current || pending || !receiptKey) return;
    charging.current = true;
    setError(''); setNotice(''); setBuying(pack.id);
    try {
      const outcome = await buy(pack.product_id!, receiptKey.slice('tayarishe.receipt.'.length), async () => {
        await SecureStore.setItemAsync(receiptKey, 'unknown');
        setPending(true);
      });
      if (outcome === 'cancelled') {
        await SecureStore.deleteItemAsync(receiptKey);
        setPending(false);
        return;
      }
      await SecureStore.setItemAsync(receiptKey, outcome.transactionId);
      if (!live.current) return;
      setPending(true);
      setNotice('Store purchase received. Checking for your credits. Please do not buy again.');
      let tries = 0;
      const poll = async () => {
        if (!live.current || await refresh(receiptKey).catch(() => false) || !live.current) return;
        if (++tries < 6) polling.current = setTimeout(poll, 3000);
        else setNotice('Credits are still pending. Keep your receipt and refresh your balance before buying again.');
      };
      void poll();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      charging.current = false;
      setBuying('');
    }
  };

  const remove = async () => {
    setError(''); setDeleting(true);
    try {
      await deleteRequest('/api/account');
      if (receiptKey) await SecureStore.deleteItemAsync(receiptKey).catch(() => undefined);
      await signOut();
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    }
  };

  return <Screen title="Account" accent={accent}>
    <ProfileCard profile={profile} seed={`${workspace}:${profile.avatar_seed}`} />
    <Notice text={notice} />
    <Notice text={error} kind="error" />

    <View style={[styles.heroShadow, { shadowColor: colors[`${accent}Deep`], backgroundColor: colors[`${accent}Deep`] }]}>
      <LinearGradient colors={[colors[accent], colors[`${accent}Deep`]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={[styles.ring, styles.ringBig]} /><View style={[styles.ring, styles.ringSmall]} />
        <View style={styles.heroLabel}>
          <Icon name={{ ios: 'bolt.fill', android: 'bolt' }} size={16} color="#ffffff" />
          <Text accessibilityRole="header" style={styles.heroLabelText}>Credits</Text>
        </View>
        {balance ? <>
          <Text style={styles.balance}>{number(balance.available_credits)}</Text>
          {balance.starter_credits > 0 && <Text style={styles.heroNote}>{`${number(balance.starter_credits)} of these are free starter credits, usable with open models.`}</Text>}
        </> : <ActivityIndicator color="#ffffff" style={styles.loading} />}
        {balance && balance.reserved_credits > 0 && <Text style={styles.heroNote}>{number(balance.reserved_credits)} credits held for work in progress.</Text>}
        <Text style={styles.heroNote}>Cost varies by model and study activity.</Text>
      </LinearGradient>
    </View>

    <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>Buy credits</Text>
    {!purchasesAvailable()
      ? <Card><Body muted>Buying credits in this app is not available yet. You can top up on the website.</Body></Card>
      : <View style={styles.packs}>
        {packs.map((p, i) => {
          const price = prices[p.product_id ?? ''] ?? p.price;
          const label = buying === p.id ? 'Opening the store…' : `${number(p.credits)} credits for ${price}`;
          const accent = (['blue', 'amber', 'green', 'coral'] as const)[i % 4];
          return <View key={p.id} style={styles.packSlot}>
            <PressableScale accessibilityLabel={label} disabled={!p.available || !p.product_id || !prices[p.product_id] || buying !== '' || pending || !receiptKey || !balance} onPress={() => void purchase(p)}
              style={[styles.pack, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow }, (!p.available || !p.product_id) && styles.dim]}>
              <View style={[styles.packIcon, { backgroundColor: colors[`${accent}Soft`] }]}>
                {buying === p.id ? <ActivityIndicator color={colors[accent]} /> : <Icon name={{ ios: 'bolt.fill', android: 'bolt' }} size={18} color={colors[accent]} />}
              </View>
              <Text style={[styles.packCredits, { color: colors.text }]}>{number(p.credits)}</Text>
              <Text style={[styles.packUnit, { color: colors.textSecondary }]}>credits</Text>
              <View style={[styles.price, { backgroundColor: colors[`${accent}Soft`] }]}><Text style={[styles.priceText, { color: colors[`${accent}Deep`] }]}>{price}</Text></View>
            </PressableScale>
          </View>;
        })}
      </View>}

    <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>History</Text>
    <Card style={styles.history}>
      {history.length === 0 ? <Body muted>No activity yet.</Body> : history.map((e, i) => <View key={e.id}
        style={[styles.row, i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
        <View style={[styles.rowIcon, { backgroundColor: e.credits > 0 ? colors.successSoft : colors.backgroundElement }]}>
          <Icon name={e.credits > 0 ? { ios: 'plus', android: 'add' } : { ios: 'sparkles', android: 'auto_awesome' }} size={14}
            color={e.credits > 0 ? colors.success : colors.textSecondary} />
        </View>
        <Text style={[styles.rowLabel, { color: colors.text }]}>{e.label}</Text>
        <Text style={[styles.amount, { color: e.credits > 0 ? colors.success : colors.text }]}>{e.credits > 0 ? `+${number(e.credits)}` : number(e.credits)}</Text>
      </View>)}
    </Card>

    {cursor != null && <Button label="Older activity" variant="secondary" onPress={() => void more()} />}
    <Button label="Refresh balance" variant="secondary" onPress={() => void refresh().catch(e => setError(e.message))} />
    <HelpLink />
    <Button label="Sign out" variant="secondary" icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }} onPress={() => void signOut()} />

    <Card style={[styles.danger, { borderColor: colors.dangerSoft }]}>
      <Text accessibilityRole="header" style={[styles.dangerTitle, { color: colors.danger }]}>Delete account</Text>
      {!confirming ? <Button label="Delete my account" variant="danger" icon={{ ios: 'trash', android: 'delete' }} onPress={() => setConfirming(true)} /> : <>
        <Body>{`This permanently deletes your notes, documents, decks and practice history, and closes your sign-in.${
          balance && balance.available_credits > 0 ? ` Your ${number(balance.available_credits)} remaining credits will be lost and cannot be refunded.` : ' Any remaining credits will be lost. Check your balance and pending purchases first.'}`}</Body>
        <Field label="Type DELETE to confirm" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} />
        <Button label="Permanently delete my account" variant="danger" busy={deleting} disabled={typed !== 'DELETE'} onPress={() => void remove()} />
        <Button label="Cancel" variant="ghost" compact onPress={() => { setConfirming(false); setTyped(''); }} />
      </>}
    </Card>
  </Screen>;
}

const GOAL_LINE: Record<Profile['goal'], string> = { exam: 'Preparing for an exam', interview: 'Preparing for interviews', understand: 'Learning to understand deeply' };

function ProfileCard({ profile, seed }: { profile: Profile; seed: string }) {
  const colors = useTheme();
  const name = profile.display_name.trim();
  const goal = profile.goal === 'exam' && profile.exam_context.trim() ? `Preparing for ${profile.exam_context.trim()}` : GOAL_LINE[profile.goal];
  return <Card style={styles.profile}>
    <View style={styles.profileTop}>
      <Avatar seed={seed} name={name} size={64} label={name ? `${name}'s avatar` : 'Your avatar'} />
      <View style={styles.flex}>
        <Text accessibilityRole="header" style={[styles.profileName, { color: colors.text }]}>{name || 'Your profile'}</Text>
        <Text style={[styles.profileGoal, { color: colors.textSecondary }]}>{`${goal} · ${profile.level[0].toUpperCase()}${profile.level.slice(1)}`}</Text>
      </View>
    </View>
    {profile.subjects.length > 0 && <View style={styles.subjects}>
      {profile.subjects.map(s => <View key={s} style={[styles.subject, { backgroundColor: colors[`${profile.accent}Soft`] }]}>
        <Text style={[styles.subjectText, { color: colors[`${profile.accent}Deep`] }]}>{s}</Text></View>)}
    </View>}
    <Button label="Edit profile" variant="secondary" accent={profile.accent} compact icon={{ ios: 'pencil', android: 'edit' }}
      onPress={() => router.push({ pathname: '/setup', params: { edit: '1' } })} />
  </Card>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  profile: { gap: 12 },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  profileName: { fontFamily: Fonts.display, fontSize: 22, letterSpacing: -0.5 },
  profileGoal: { fontFamily: Fonts.body, fontSize: 15, marginTop: 2 },
  subjects: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  subject: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  subjectText: { fontFamily: Fonts.bodyBold, fontSize: 13 },
  heroShadow: { borderRadius: Radius.xl, shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
  hero: { borderRadius: Radius.xl, padding: 22, gap: 6, overflow: 'hidden' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 18, borderColor: 'rgba(255,255,255,0.08)' },
  ringBig: { width: 220, height: 220, right: -70, top: -90 },
  ringSmall: { width: 120, height: 120, right: 40, bottom: -70 },
  heroLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroLabelText: { fontFamily: Fonts.bodyBold, fontSize: 15, color: 'rgba(255,255,255,0.9)', letterSpacing: 0.3 },
  balance: { fontFamily: Fonts.display, fontSize: 52, color: '#ffffff', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  heroNote: { fontFamily: Fonts.body, fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.85)' },
  loading: { alignSelf: 'flex-start', marginVertical: 18 },
  section: { fontFamily: Fonts.heading, fontSize: 20, letterSpacing: -0.3, marginTop: 6 },
  packs: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  packSlot: { width: '50%', padding: 6 },
  pack: { borderRadius: Radius.lg, padding: 16, gap: 2, borderWidth: StyleSheet.hairlineWidth, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  packIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  packCredits: { fontFamily: Fonts.display, fontSize: 26, letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  packUnit: { fontFamily: Fonts.bodySemi, fontSize: 14 },
  price: { alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  priceText: { fontFamily: Fonts.bodyBold, fontSize: 14 },
  dim: { opacity: 0.5 },
  history: { paddingVertical: 6, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  rowIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontFamily: Fonts.body, fontSize: 16 },
  amount: { fontFamily: Fonts.bodyBold, fontSize: 16, fontVariant: ['tabular-nums'] },
  danger: { borderWidth: 1 },
  dangerTitle: { fontFamily: Fonts.heading, fontSize: 17 },
});
