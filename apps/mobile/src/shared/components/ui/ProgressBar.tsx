import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { colors, radius, spacing, typography } from '../../theme/tokens';

type Tone = 'primary' | 'success' | 'warning' | 'error';
type Size = 'sm' | 'md' | 'lg';

const HEIGHT: Record<Size, number> = { sm: 4, md: 8, lg: 12 };
const TONE_FILL: Record<Tone, string> = {
  primary: colors.primary,
  success: colors.success,
  warning: colors.warning,
  error: colors.error,
};

type Props = {
  /** 0..1 */
  progress: number;
  tone?: Tone;
  size?: Size;
  /** Optional numeric label in Spanish, e.g. "42%" */
  showLabel?: boolean;
  /** Optional descriptive label, e.g. "Alta intensidad". */
  label?: string;
};

export function ProgressBar({ progress, tone = 'primary', size = 'sm', showLabel = false, label }: Props) {
  const clamped = Math.min(Math.max(Number.isFinite(progress) ? progress : 0, 0), 1);
  const pct = Math.round(clamped * 100);
  const animatedPct = useSharedValue(clamped * 100);

  useEffect(() => {
    animatedPct.value = withTiming(clamped * 100, {
      duration: 450,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [clamped, animatedPct]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${animatedPct.value}%`,
  }));

  return (
    <View style={styles.wrap}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: pct }}
        accessibilityLabel={label}
        style={[styles.track, { height: HEIGHT[size] }]}
      >
        <Animated.View style={[styles.fill, { backgroundColor: TONE_FILL[tone] }, fillStyle]} />
      </View>
      {showLabel ? (
        <View style={styles.labelRow}>
          {label ? <Text style={styles.text}>{label}</Text> : null}
          <Text style={[styles.text, styles.pct]}>{pct}%</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  track: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  fill: { borderRadius: radius.full, height: '100%' },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  text: { ...typography.caption, color: colors.textSecondary },
  pct: { fontVariant: ['tabular-nums'] },
});
