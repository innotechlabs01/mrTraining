import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, layout, radius, spacing, typography } from '../../theme/tokens';
import { BarbellIcon, ChevronRightIcon } from '../icons';
import { AnimatedPressable } from './AnimatedPressable';
import { ProgressBar } from './ProgressBar';

type Props = {
  title: string;
  meta?: string;
  /** Real progress 0..1 from backend, or null → show '—' (never fake a 0/partial). */
  progress?: number | null;
  duration?: string;
  onPress?: () => void;
};

/** Workout/session row with real progress. No fabricated values. */
export const SessionListCard = memo(function SessionListCard({ title, meta, progress, duration, onPress }: Props) {
  const inner = (
    <>
      <View style={styles.leading}>
        <BarbellIcon size={20} color={colors.primary} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {meta ?? (duration ? `${duration}` : ' ')}
        </Text>
        {progress != null ? <ProgressBar progress={progress} /> : <Text style={styles.noData}>—</Text>}
      </View>
      {onPress ? (
        <View style={styles.trailing}>
          <ChevronRightIcon size={18} color={colors.textSecondary} />
        </View>
      ) : null}
    </>
  );

  if (!onPress) {
    return <View style={styles.row}>{inner}</View>;
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
      haptic="selection"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {inner}
    </AnimatedPressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.touchTarget + 16,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  leading: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: spacing.sm },
  title: { ...typography.bodyStrong, color: colors.text, fontSize: 15 },
  meta: { ...typography.caption, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  noData: { ...typography.caption, color: colors.border, fontSize: 14 },
  trailing: { alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: colors.surfaceRaised },
});
