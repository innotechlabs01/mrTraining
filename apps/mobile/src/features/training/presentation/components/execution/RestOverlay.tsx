import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography, shadows, radius, withAlpha } from '../../../../../shared/theme/tokens';
import { RestTimer } from '../../../../../shared/components/fitness/RestTimer';
import { AnimatedPressable } from '../../../../../shared/components/ui/AnimatedPressable';

type Props = {
  secondsLeft: number;
  skipLabel: string;
  onComplete: () => void;
  onSkip: () => void;
  onAdjust?: (deltaSeconds: number) => void;
};

const ADJUST_STEP_SEC = 15;

/** Full-screen rest timer overlay with quick -15s/+15s adjusters and skip CTA. */
export function RestOverlay({ secondsLeft, skipLabel, onComplete, onSkip, onAdjust }: Props) {
  return (
    <View style={styles.overlay}>
      <RestTimer duration={secondsLeft} onComplete={onComplete} size={200} />
      {onAdjust ? (
        <View style={styles.adjustRow}>
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityLabel="Restar 15 segundos de descanso"
            haptic="selection"
            onPress={() => onAdjust(-ADJUST_STEP_SEC)}
            style={({ pressed }) => [styles.adjustBtn, pressed && styles.adjustBtnPressed]}
          >
            <Text style={styles.adjustLabel}>−15s</Text>
          </AnimatedPressable>
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityLabel="Sumar 15 segundos de descanso"
            haptic="selection"
            onPress={() => onAdjust(ADJUST_STEP_SEC)}
            style={({ pressed }) => [styles.adjustBtn, pressed && styles.adjustBtnPressed]}
          >
            <Text style={styles.adjustLabel}>+15s</Text>
          </AnimatedPressable>
        </View>
      ) : null}
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={skipLabel}
        haptic="light"
        onPress={onSkip}
        style={({ pressed }) => [styles.skip, pressed && styles.skipPressed]}
      >
        <Text style={styles.skipLabel}>{skipLabel}</Text>
      </AnimatedPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: withAlpha(colors.base, 0.92),
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    zIndex: 10,
  },
  adjustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  adjustBtn: {
    minHeight: 44,
    minWidth: 84,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustBtnPressed: {
    backgroundColor: colors.border,
  },
  adjustLabel: {
    ...typography.label,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  skip: {
    minHeight: 48,
    minWidth: 160,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  skipPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  skipLabel: {
    ...typography.label,
    color: colors.text,
    textTransform: 'uppercase',
  },
});
