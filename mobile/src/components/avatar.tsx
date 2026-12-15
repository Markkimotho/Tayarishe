// Web and mobile share the same Blender renders. Keep legacy monograms local too.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { avatarSpec, initialOf } from '@/utils/avatar';

import { readPortrait, type Portrait, type Pose } from '../../portraits/catalog';

// Metro needs literal asset paths to include all three poses in offline builds.
const images: Record<Portrait['id'], Record<Pose, number>> = {
  '01': {
    left: require('../../portraits/zuri-left.webp'),
    studio: require('../../portraits/zuri-studio.webp'),
    right: require('../../portraits/zuri-right.webp'),
  },
  '02': {
    left: require('../../portraits/kai-left.webp'),
    studio: require('../../portraits/kai-studio.webp'),
    right: require('../../portraits/kai-right.webp'),
  },
  '03': {
    left: require('../../portraits/nuru-left.webp'),
    studio: require('../../portraits/nuru-studio.webp'),
    right: require('../../portraits/nuru-right.webp'),
  },
  '04': {
    left: require('../../portraits/remy-left.webp'),
    studio: require('../../portraits/remy-studio.webp'),
    right: require('../../portraits/remy-right.webp'),
  },
  '05': {
    left: require('../../portraits/imani-left.webp'),
    studio: require('../../portraits/imani-studio.webp'),
    right: require('../../portraits/imani-right.webp'),
  },
  '06': {
    left: require('../../portraits/leo-left.webp'),
    studio: require('../../portraits/leo-studio.webp'),
    right: require('../../portraits/leo-right.webp'),
  },
  '07': {
    left: require('../../portraits/mika-left.webp'),
    studio: require('../../portraits/mika-studio.webp'),
    right: require('../../portraits/mika-right.webp'),
  },
  '08': {
    left: require('../../portraits/ari-left.webp'),
    studio: require('../../portraits/ari-studio.webp'),
    right: require('../../portraits/ari-right.webp'),
  },
};

export function Avatar({ seed, name, size = 44, label, tint }: {
  seed: string; name: string; size?: number; label?: string; tint?: string;
}) {
  const look = readPortrait(seed);
  if (look) return <Image accessible={!!label} accessibilityLabel={label} accessibilityRole="image"
    source={images[look.portrait.id][look.pose]} contentFit="cover"
    style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint ?? look.tint }} />;
  const spec = avatarSpec(seed);
  const letter = initialOf(name);
  const m = size / 44;
  return <View accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}
    accessibilityElementsHidden={!label} importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
    style={[styles.frame, { width: size, height: size, borderRadius: size / 2 }]}>
    <LinearGradient colors={spec.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    <View style={[StyleSheet.absoluteFill, styles.center, { transform: [{ rotateZ: `${spec.angle}deg` }] }]}>
      <Motif kind={spec.motif} m={m} />
    </View>
    {letter ? <Text style={[styles.letter, { fontSize: 19 * m, textShadowRadius: 4 * m }]}>{letter}</Text> : null}
  </View>;
}

function Motif({ kind, m }: { kind: ReturnType<typeof avatarSpec>['motif']; m: number }) {
  const glass = 'rgba(255,255,255,0.28)';
  const faint = 'rgba(255,255,255,0.16)';
  switch (kind) {
    case 'diamond':
      return <>
        <View style={{ position: 'absolute', width: 30 * m, height: 30 * m, borderRadius: 7 * m, backgroundColor: faint, transform: [{ rotateZ: '45deg' }] }} />
        <View style={{ position: 'absolute', width: 16 * m, height: 16 * m, borderRadius: 4 * m, backgroundColor: glass, transform: [{ rotateZ: '45deg' }, { translateX: 12 * m }] }} />
      </>;
    case 'orbit':
      return <>
        <View style={{ position: 'absolute', width: 36 * m, height: 16 * m, borderRadius: 99, borderWidth: 2.5 * m, borderColor: glass }} />
        <View style={{ position: 'absolute', width: 9 * m, height: 9 * m, borderRadius: 99, backgroundColor: glass, transform: [{ translateX: 17 * m }] }} />
      </>;
    case 'petal':
      return <>
        {[0, 90, 180, 270].map(r => <View key={r} style={{ position: 'absolute', width: 14 * m, height: 26 * m, borderRadius: 99, backgroundColor: faint,
          transform: [{ rotateZ: `${r}deg` }, { translateY: -9 * m }] }} />)}
      </>;
    case 'stack':
      return <>
        <View style={{ position: 'absolute', width: 26 * m, height: 18 * m, borderRadius: 5 * m, backgroundColor: faint, transform: [{ rotateZ: '-14deg' }, { translateY: 6 * m }] }} />
        <View style={{ position: 'absolute', width: 26 * m, height: 18 * m, borderRadius: 5 * m, backgroundColor: glass, transform: [{ rotateZ: '10deg' }, { translateY: -6 * m }] }} />
      </>;
  }
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  letter: { fontFamily: Fonts.display, color: '#ffffff', textShadowColor: 'rgba(0,0,0,0.18)', textShadowOffset: { width: 0, height: 1 } },
});
