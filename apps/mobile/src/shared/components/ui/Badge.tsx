import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography, withAlpha } from '../../theme/tokens';
import { AnimatedPressable } from './AnimatedPressable';

type Tone = 'neutral' | 'success' | 'warning' | 'error' | 'primary';
type Size = 'sm' | 'md' | 'lg';

const TONE_STYLES: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.surfaceRaised, fg: colors.textSecondary },
  success: { bg: withAlpha(colors.success, 0.14), fg: colors.success },
  warning: { bg: withAlpha(colors.warning, 0.14), fg: colors.warning },
  error: { bg: withAlpha(colors.error, 0.14), fg: colors.error },
  primary: { bg: withAlpha(colors.primary, 0.14), fg: colors.primary },
};

// Visual pill heights (non-interactive) — never 44px on a plain status pill.
const SIZE_HEIGHT: Record<Size, number> = { sm: 20, md: 24, lg: 28 };

type Props = {
  text: string;
  tone?: Tone;
  size?: Size;
  /** Interactive badges get a 44px tap target; non-interactive pills stay compact. */
  interactive?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  selected?: boolean;
  loading?: boolean;
  error?: boolean;
  empty?: boolean;
  icon?: React.ReactNode;
};

export function Badge({
  text,
  tone = 'neutral',
  size = 'md',
  interactive = false,
  onPress,
  disabled = false,
  selected = false,
  loading = false,
  error = false,
  empty = false,
  icon,
}: Props) {
  const { bg, fg } = TONE_STYLES[tone];
  const isInteractive = interactive || !!onPress;

  const buildContainerStyle = (pressed: boolean) => [
    styles.badge,
    { backgroundColor: bg, height: SIZE_HEIGHT[size] },
    isInteractive && styles.interactive,
    onPress && !disabled && !loading && pressed && styles.pressed,
    disabled && styles.disabled,
    selected && styles.selected,
    loading && styles.loading,
    error && styles.error,
    empty && styles.empty,
  ];

  const content = loading ? (
    <ActivityIndicator size="small" color={error ? colors.onError : fg} />
  ) : (
    <>
      {icon}
      <Text
        style={[
          styles.text,
          { color: fg },
          size === 'lg' && styles.textLg,
          disabled && styles.textDisabled,
          selected && styles.textSelected,
          error && styles.textError,
        ]}
      >
        {text}
      </Text>
    </>
  );

  if (!isInteractive) {
    return (
      <View
        accessibilityState={{ disabled, selected, busy: loading }}
        style={buildContainerStyle(false)}
      >
        {content}
      </View>
    );
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected, busy: loading }}
      onPress={onPress}
      disabled={disabled || loading}
      haptic="selection"
      style={({ pressed }) => buildContainerStyle(pressed)}
    >
      {content}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + spacing.xs,
  },
  interactive: { minHeight: 44, minWidth: 44, paddingHorizontal: spacing.md },
  text: { ...typography.label, fontSize: 10, lineHeight: 14, fontVariant: ['tabular-nums'] },
  textLg: { fontSize: 11 },
  textDisabled: { opacity: 0.5 },
  textSelected: { color: colors.primary },
  textError: { color: colors.onError },
  pressed: { opacity: 0.85 },
  loading: { opacity: 0.6 },
  error: { backgroundColor: colors.error },
  empty: { backgroundColor: colors.surfaceRaised, opacity: 0.5 },
  disabled: { opacity: 0.6 },
  selected: { backgroundColor: withAlpha(colors.primary, 0.14) },
});
