/**
 * A deck of flashcards: flip the top card with a tap, throw it right for "Got it" and left for
 * "Still learning". The next two cards wait underneath.
 *
 * Motion:
 *  - Flip: rotateY 0° → 180° with perspective, 300ms strong ease-in-out; the card lifts 6% at the
 *    halfway point to bring the edge forward.
 *  - Drag: while the finger is down the card IS the finger (1:1, from wherever it was caught, with a
 *    slight tilt). One value drives everything linked to it: the GOT IT / AGAIN stamps fade in by
 *    direction, and the cards underneath rise toward the top as it leaves.
 *  - Release: Apple's momentum projection decides (src/utils/swipe.ts). Commit flies the card off
 *    at the finger's speed (spring, damping 0.8, seeded with velocity); otherwise it springs home.
 *  - Buttons and gestures use the same departure and promote the waiting card in place.
 *    The parent keys this component by card so the new face starts unflipped and centered.
 *  - Reduced motion keeps the decision stamps and swaps faces without movement.
 */
import { useEffect, useImperativeHandle, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { EASE_IN_OUT, EASE_OUT, FLIP_MS, REVEAL, SPRING_RELEASE } from '@/constants/motion';
import { Fonts } from '@/constants/theme';
import { swipeOutcome } from '@/utils/swipe';

export interface DeckCard { citation?: { source: string; page: string | number; quote: string }; id: string; front: string; back: string }
export type Answer = 'known' | 'learning';

export interface DeckControls { answer: (choice: Answer) => void }

export function CardDeck({ cards, flipped, onFlip, onAnswer, renderFront, renderBack, renderWaiting, height = 380, controls, initialDeal = false }: {
  cards: DeckCard[]; flipped: boolean; onFlip: () => void; onAnswer: (answer: Answer) => void;
  renderFront: (card: DeckCard) => ReactNode; renderBack: (card: DeckCard) => ReactNode; height?: number;
  /** The face of a card waiting underneath (defaults to its front). */
  renderWaiting?: (card: DeckCard) => ReactNode;
  controls: Ref<DeckControls>; initialDeal?: boolean;
}) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const grabbedAt = useSharedValue(0);
  const turn = useSharedValue(flipped ? 1 : 0);
  const departing = useSharedValue(false);
  const top = cards[0];

  useEffect(() => {
    turn.set(reduced ? (flipped ? 1 : 0) : withTiming(flipped ? 1 : 0, { duration: FLIP_MS, easing: EASE_IN_OUT }));
  }, [flipped, reduced, turn]);
  // Guard both button taps and gestures on the UI thread. The first decision
  // owns this card until its departure completes, even if a JS event arrives late.
  const depart = (side: 1 | -1, velocity: number, tapped: boolean) => {
    'worklet';
    if (departing.get()) return;
    departing.set(true);
    const answer = side === 1 ? 'known' : 'learning';
    if (reduced) {
      scheduleOnRN(onAnswer, answer);
      return;
    }
    const finish = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(onAnswer, answer);
      else {
        x.set(0);
        departing.set(false);
      }
    };
    const target = side * width * 1.18;
    x.set(tapped
      ? withTiming(target, { duration: 205, easing: EASE_OUT }, finish)
      : withSpring(target, { duration: 300, dampingRatio: 0.84, velocity, overshootClamping: true }, finish));
  };
  useImperativeHandle(controls, () => ({
    answer(choice) { scheduleOnUI(depart, choice === 'known' ? 1 : -1, 0, true); },
  }));

  const pan = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-14, 14],
    onActivate: () => {
      if (departing.get()) return;
      cancelAnimation(x);
      grabbedAt.set(x.get());
    },
    onUpdate: e => { if (!departing.get()) x.set(grabbedAt.get() + e.translationX); },
    onDeactivate: e => {
      if (departing.get()) return;
      const outcome = e.canceled ? 0 : swipeOutcome(grabbedAt.get() + e.translationX, e.velocityX, width);
      if (!outcome) {
        x.set(reduced ? 0 : withSpring(0, { ...SPRING_RELEASE, velocity: e.canceled ? 0 : e.velocityX }));
        return;
      }
      depart(outcome, e.velocityX, false);
    },
  });

  const topStyle = useAnimatedStyle(() => {
    const dx = x.get();
    const lift = interpolate(turn.get(), [0, 0.5, 1], [1, 1.06, 1]);
    return reduced
      ? { opacity: 1 }
      : { transform: [{ translateX: dx }, { rotateZ: `${interpolate(dx, [-width, 0, width], [-16, 0, 16])}deg` }, { scale: lift }] };
  });
  const frontFace = useAnimatedStyle(() => reduced ? { opacity: 1 - turn.get() }
    : { transform: [{ perspective: 1200 }, { rotateY: `${turn.get() * 180}deg` }] });
  const backFace = useAnimatedStyle(() => reduced ? { opacity: turn.get() }
    : { transform: [{ perspective: 1200 }, { rotateY: `${turn.get() * 180 + 180}deg` }] });
  const knownStamp = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [20, 110], [0, 1], Extrapolation.CLAMP) }));
  const learningStamp = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [-110, -20], [1, 0], Extrapolation.CLAMP) }));

  if (!top) return null;
  return <Animated.View entering={initialDeal && !reduced ? REVEAL : undefined} style={{ height: height + 52 }}>
    {cards.slice(1, 3).map((card, i) => ({ card, depth: i + 1 })).reverse().map(({ card, depth }) =>
      <Behind key={card.id} depth={depth} x={x} width={width} height={height} reduced={reduced}>{(renderWaiting ?? renderFront)(card)}</Behind>)}
    <View style={[styles.slot, { height }]}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.fill, topStyle]}>
          <Pressable onPress={onFlip} accessibilityRole="button" style={styles.fill}
            accessibilityHint={`Double tap to show the ${flipped ? 'question' : 'answer'}. Swipe right if you knew it, left to keep learning it.`}>
            <Animated.View pointerEvents={flipped ? 'none' : 'auto'} style={[styles.face, frontFace]} accessibilityElementsHidden={flipped} importantForAccessibility={flipped ? 'no-hide-descendants' : 'auto'}>
              {renderFront(top)}
            </Animated.View>
            <Animated.View pointerEvents={flipped ? 'auto' : 'none'} style={[styles.face, backFace]} accessibilityElementsHidden={!flipped} importantForAccessibility={flipped ? 'auto' : 'no-hide-descendants'}>
              {renderBack(top)}
            </Animated.View>
          </Pressable>
          <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.stamp, styles.stampKnown, knownStamp]}>
            <Text style={[styles.stampText, { color: '#16a06a' }]}>GOT IT</Text>
          </Animated.View>
          <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.stamp, styles.stampLearning, learningStamp]}>
            <Text style={[styles.stampText, { color: '#e08a0e' }]}>AGAIN</Text>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  </Animated.View>;
}

/** A waiting card: 5% smaller and 24pt lower per step back, so its edge shows; rises as the top card leaves. */
function Behind({ depth, x, width, height, reduced, children }: {
  depth: number; x: SharedValue<number>; width: number; height: number; reduced: boolean; children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const progress = reduced ? 0 : interpolate(Math.abs(x.get()), [0, width * 0.6], [0, 1], Extrapolation.CLAMP);
    const step = depth - progress;
    return { opacity: interpolate(step, [0, 1, 2], [1, 0.85, 0.6]), transform: [{ translateY: step * 24 }, { scale: 1 - step * 0.05 }] };
  });
  // Leave the backing visible, but reveal the next question only during a swipe.
  const reveal = useAnimatedStyle(() => ({
    opacity: reduced ? 0 : interpolate(Math.abs(x.get()), [0, width * .24], [0, 1], Extrapolation.CLAMP),
  }));
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.slot, styles.backing, { height }, style]}>
    <Animated.View style={[styles.fill, reveal]}>{children}</Animated.View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', left: 0, right: 0, top: 0 },
  fill: { flex: 1 },
  backing: { backgroundColor: '#edf9f3', borderRadius: 28 },
  face: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backfaceVisibility: 'hidden' },
  stamp: { position: 'absolute', top: 30, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 3, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.94)' },
  stampKnown: { left: 22, borderColor: '#16a06a', transform: [{ rotateZ: '-14deg' }] },
  stampLearning: { right: 22, borderColor: '#e08a0e', transform: [{ rotateZ: '14deg' }] },
  stampText: { fontFamily: Fonts.display, fontSize: 24, letterSpacing: 1 },
});
