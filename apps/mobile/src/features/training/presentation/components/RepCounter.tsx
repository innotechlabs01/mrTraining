/**
 * RepCounter — displays and counts reps during exercise execution.
 * Shows AI form status when active while always allowing manual gym-floor logging.
 */
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontFamilies, radius, spacing, typography, shadows, withAlpha } from '../../../../shared/theme/tokens';
import { AnimatedPressable } from '../../../../shared/components/ui/AnimatedPressable';
import { Card } from '../../../../shared/components/ui/Card';
import { texts } from '../../../../shared/i18n/texts';

const t = texts.screens.repCounter;

const FORM_THRESHOLD_DEFAULT = 60;

export type RepCounterProps = {
  currentReps: number;
  targetReps: number;
  formScore: number;
  formThreshold?: number;
  onIncrement: () => void;
  onDecrement: () => void;
  isAutoCount?: boolean;
};

export function RepCounter({
  currentReps,
  targetReps,
  formScore,
  formThreshold = FORM_THRESHOLD_DEFAULT,
  onIncrement,
  onDecrement,
  isAutoCount = false,
}: RepCounterProps) {
  const formValid = formScore >= formThreshold;
  const repsComplete = targetReps > 0 && currentReps >= targetReps;

  return (
    <Card variant="premium" style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.label}>{t.label}</Text>
        {formScore > 0 ? (
          <View style={[styles.formBadge, formValid ? styles.formValid : styles.formInvalid]}>
            <Text style={styles.formBadgeText}>
              {formValid ? t.formOk : t.formBad}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.counterRow}>
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel={t.decrementA11y}
          haptic="selection"
          onPress={onDecrement}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>−</Text>
        </AnimatedPressable>

        <View style={styles.repsDisplay}>
          <Text style={[styles.repsNumber, repsComplete && styles.repsComplete]}>
            {currentReps}
          </Text>
          <Text style={styles.repsTarget}>/ {targetReps}</Text>
        </View>

        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel={t.incrementA11y}
          haptic="selection"
          onPress={onIncrement}
          style={({ pressed }) => [styles.button, styles.buttonPrimary, pressed && styles.buttonPrimaryPressed]}
        >
          <Text style={[styles.buttonText, styles.buttonTextPrimary]}>+</Text>
        </AnimatedPressable>
      </View>

      {isAutoCount && !formValid ? (
        <Text style={styles.hint}>{t.lowFormHint}</Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
  },
  formBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  formValid: {
    backgroundColor: withAlpha(colors.success, 0.14),
    borderWidth: 1,
    borderColor: colors.success,
  },
  formInvalid: {
    backgroundColor: withAlpha(colors.warning, 0.14),
    borderWidth: 1,
    borderColor: colors.warning,
  },
  formBadgeText: {
    ...typography.caption,
    fontFamily: fontFamilies.bodySemiBold,
    color: colors.text,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    marginVertical: spacing.xs,
  },
  button: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  buttonPressed: {
    backgroundColor: colors.border,
  },
  buttonPrimary: {
    backgroundColor: withAlpha(colors.primary, 0.16),
    borderColor: colors.primary,
  },
  buttonPrimaryPressed: {
    backgroundColor: withAlpha(colors.primary, 0.28),
  },
  buttonText: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 30,
    lineHeight: 34,
    color: colors.text,
  },
  buttonTextPrimary: {
    color: colors.primary,
  },
  repsDisplay: {
    alignItems: 'center',
    minWidth: 100,
  },
  repsNumber: {
    ...typography.heroMetric,
    color: colors.text,
  },
  repsComplete: {
    color: colors.success,
  },
  repsTarget: {
    ...typography.bodyStrong,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  hint: {
    ...typography.caption,
    color: colors.warning,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
