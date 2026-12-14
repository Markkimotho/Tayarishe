/**
 * Motion tokens. Values come from the animate-expo skill's tables (Emil Kowalski's curves and
 * Apple's spring parameters); nothing here is eyeballed. Never use ease-in on UI.
 */
import { cubicBezier, Easing, FadeInDown } from 'react-native-reanimated';

export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);        // entering, press feedback
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);    // moving on screen (card flip, indicator)
// CSS transitions on native take Reanimated's cubicBezier(), not a 'cubic-bezier(...)' string.
export const EASE_OUT_CSS = cubicBezier(0.23, 1, 0.32, 1);

export const SPRING_SETTLE = { duration: 400, dampingRatio: 1 } as const;     // no overshoot
export const SPRING_RELEASE = { duration: 400, dampingRatio: 0.8 } as const;  // after a drag; add velocity

export const PRESS_MS = 90;
export const PRESS_RELEASE = { duration: 260, dampingRatio: 0.82 } as const;
export const SMALL_STATE_MS = 180;
export const FLIP_MS = 300;

// Define builders once. A new state or a streaming token should not restart a reveal.
export const reveal = (distance = 8, delay = 0) => FadeInDown.duration(210).delay(delay).easing(EASE_OUT)
  .withInitialValues({ opacity: 0, transform: [{ translateY: distance }] });
export const REVEAL = reveal();
export const SUBTLE_REVEAL = reveal(4);
export const CASCADE = [0, 34, 62, 82].map(delay => reveal(10, delay));
