import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { REVEAL } from '@/constants/motion';
import { accentColors, Fonts, type Accent } from '@/constants/theme';
import type { Profile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { haptics } from '@/utils/haptics';
import { portraits, portraitSeed, readPortrait, recolour, surprise, turn, type Portrait } from '../../portraits/catalog';
import { Avatar } from './avatar';
import { Icon, PressableScale } from './ui';

const accents: Accent[] = ['blue', 'amber', 'green', 'coral'];
interface Props {
  draft: Profile;
  workspace: string;
  original?: string;
  open?: () => void;
  set: (changes: Partial<Profile>) => void;
}

export function PortraitStudio({ draft, workspace, open, set, original }: Props) {
  const { width, height, fontScale } = useWindowDimensions();
  const colors = useTheme();
  const reduced = useReducedMotion();
  const accent = accentColors(colors, draft.accent);
  const look = readPortrait(draft.avatar_seed);
  const compact = height < 740 && width >= 320 && fontScale <= 1.1;
  const diameter = compact ? 104 : Math.min(open ? 194 : 148, Math.round(height * .2));
  const tile = Math.max(44, Math.min(78, Math.floor((width - 40) / 4) - 14));
  const name = draft.display_name.trim();
  function choose(character: Portrait) {
    haptics.snap();
    set({ avatar_seed: portraitSeed(character, draft.accent, look?.pose) });
  }
  function rotate(delta: -1 | 1) {
    if (!look) return;
    haptics.select();
    set({ avatar_seed: portraitSeed(look.portrait, draft.accent, turn(look.pose, delta)) });
  }
  return <>
    <LinearGradient colors={[accent.soft, accent.main + '45']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[styles.stage, compact && styles.compact]}>
      <View style={styles.center}>
        {[1.2, 1.52].map(scale => <View key={scale} pointerEvents="none" style={[styles.orbit, {
          height: diameter * scale, width: diameter * scale, borderRadius: diameter,
        }]} />)}
        <Animated.View key={look?.portrait.id || 'legacy'} entering={reduced ? undefined : REVEAL}
          style={[styles.frame, { borderRadius: diameter }]}>
          <Avatar seed={workspace + ':' + draft.avatar_seed} name={name} size={diameter}
            label={'Your avatar' + (name ? ', ' + name : '')} />
        </Animated.View>
        <View style={styles.glint}><Icon name={{ ios: 'sparkles', android: 'auto_awesome' }} size={26} color="#ffad16" /></View>
        <View style={styles.dot} />
      </View>
      {open ? <PressableScale onPress={open} accessibilityLabel="Pick avatar" style={[styles.action, { backgroundColor: colors.surface }]}>
        <Icon name={{ ios: 'pencil', android: 'edit' }} size={16} color={colors.text} />
        <Text style={[styles.bold, { color: colors.text }]}>Pick avatar</Text>
      </PressableScale> : look && <View style={[styles.action, styles.pose, { backgroundColor: colors.surface }]}>
        <PressableScale onPress={() => rotate(-1)} accessibilityLabel="Turn left" style={styles.turn}>
          <Icon name={{ ios: 'arrow.counterclockwise', android: 'rotate_left' }} color={colors.text} />
        </PressableScale>
        <Text accessibilityLiveRegion="polite" accessibilityLabel={look.portrait.name + ', ' + look.pose + ' pose'}
          style={[styles.bold, { color: colors.text }]}>{look.portrait.name}</Text>
        <PressableScale onPress={() => rotate(1)} accessibilityLabel="Turn right" style={styles.turn}>
          <Icon name={{ ios: 'arrow.clockwise', android: 'rotate_right' }} color={colors.text} />
        </PressableScale>
      </View>}
    </LinearGradient>
    {!open && <>
      <View style={styles.bar}>
        <Text style={[styles.bold, { color: colors.text }]}>Character</Text>
        <PressableScale style={styles.shuffle} onPress={() => choose(surprise(draft.avatar_seed))} accessibilityLabel="Shuffle avatar">
          <Icon name={{ ios: 'shuffle', android: 'shuffle' }} size={18} color={accent.ink} />
          <Text style={[styles.bold, { color: accent.ink }]}>Shuffle</Text>
        </PressableScale>
      </View>
      <View style={styles.grid}>
        {portraits.map(p => {
          const selected = p === look?.portrait;
          return <Pressable key={p.id} onPress={() => choose(p)} accessibilityRole="button"
            accessibilityLabel={p.name + ', ' + p.detail} accessibilityState={{ selected }}
            style={({ pressed }) => [styles.slot, pressed && styles.pressed]}>
            <View style={[styles.thumb, { borderColor: selected ? accent.main : 'transparent' }]}>
              <Avatar seed={portraitSeed(p, draft.accent)} tint={p.tint} size={tile} name="" />
              {selected && <View style={[styles.tick, { backgroundColor: accent.gradient[0] }]}>
                <Icon name={{ ios: 'checkmark', android: 'check' }} size={13} color="#ffffff" />
              </View>}
            </View>
          </Pressable>;
        })}
      </View>
      {original !== undefined && !readPortrait(original) && look &&
        <PressableScale onPress={() => set({ avatar_seed: original })} style={styles.action}>
          <Text style={[styles.bold, { color: accent.ink }]}>Restore my monogram</Text>
        </PressableScale>}
      <View style={styles.bar}>
        <Text style={[styles.bold, { color: colors.text }]}>Accent colour</Text>
        <View style={styles.pose}>
          {accents.map(a => <Pressable key={a} accessibilityRole="button" accessibilityLabel={a + ' colour'}
            accessibilityState={{ selected: a === draft.accent }} style={styles.turn}
            onPress={() => { haptics.select(); set({ accent: a, avatar_seed: recolour(draft.avatar_seed, a) }); }}>
            <View style={[styles.ring, { borderColor: a === draft.accent ? colors[a] : 'transparent' }]}>
              <View style={[styles.fill, { backgroundColor: colors[a] }]}>
                {draft.accent === a && <Icon name={{ ios: 'checkmark', android: 'check' }} size={18} color={a === 'blue' ? '#fff' : '#142335'} />}
              </View>
            </View>
          </Pressable>)}
        </View>
      </View>
    </>}
  </>;
}

const styles = StyleSheet.create({
  stage: { borderRadius: 28, overflow: 'hidden', padding: 14, alignItems: 'center', justifyContent: 'center', gap: 12 },
  compact: { flexDirection: 'row', paddingHorizontal: 4, gap: 10, paddingVertical: 8 },
  center: { alignItems: 'center', justifyContent: 'center' },
  orbit: { position: 'absolute', borderWidth: 1.5, borderColor: '#ffffff80' },
  frame: { borderWidth: 5, borderColor: '#ffffffdf' },
  glint: { position: 'absolute', left: -10, top: 8 },
  dot: { position: 'absolute', right: -5, bottom: '24%', width: 9, height: 9, borderRadius: 5, backgroundColor: '#ff8263' },
  action: { paddingHorizontal: 17, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 50 },
  pose: { flexDirection: 'row', paddingHorizontal: 0, gap: 0, minWidth: 0, flexShrink: 1 },
  turn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  bold: { fontFamily: Fonts.bodyBold, fontSize: 16, flexShrink: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', minHeight: 44 },
  shuffle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  grid: { alignSelf: 'center', width: '100%', maxWidth: 380, flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  slot: { width: '25%', alignItems: 'center' },
  pressed: { opacity: .72 },
  thumb: { borderWidth: 2.5, padding: 3, borderRadius: 64 },
  tick: { borderRadius: 12, width: 22, height: 22, position: 'absolute', bottom: -1, right: -1, alignItems: 'center',
    justifyContent: 'center', borderWidth: 2, borderColor: '#ffffff' },
  ring: { borderRadius: 22, borderWidth: 2, padding: 3 },
  fill: { height: 32, width: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
