import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { AnimatedPressable } from './AnimatedPressable';

type Variant = 'primary' | 'ghost' | 'outline' | 'subtle';
type Size = 'md' | 'lg';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  disabled?: boolean | undefined;
  loading?: boolean;
  error?: boolean;
  style?: StyleProp<ViewStyle>;
};

const HEIGHT: Record<Size, number> = { md: 48, lg: 56 };

export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  fullWidth = true,
  disabled = false,
  loading = false,
  error = false,
  style,
}: Props) {
  const isDisabled = disabled || loading;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityLabel={label}
      disabled={isDisabled}
      haptic={variant === 'primary' ? 'light' : 'selection'}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { height: HEIGHT[size], alignSelf: fullWidth ? 'stretch' : 'flex-start', paddingHorizontal: fullWidth ? spacing.lg : spacing.xl },
        VARIANT_STYLES[variant],
        variant === 'primary' && error && styles.errorPrimary,
        !isDisabled && pressed && (variant === 'primary' && !error ? styles.pressedPrimary : styles.pressed),
        isDisabled && styles.disabledBase,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator testID="primary-button-spinner" color={VARIANT_FG[variant]} size="small" />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text style={[styles.label, { color: VARIANT_FG[variant] }, isDisabled && styles.labelDisabled, error && variant === 'primary' && styles.labelError]}>
            {label}
          </Text>
        </View>
      )}
    </AnimatedPressable>
  );
}

const VARIANT_STYLES: Record<Variant, ViewStyle> = {
  primary: { backgroundColor: colors.primary },
  ghost: { backgroundColor: 'transparent' },
  outline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
  subtle: { backgroundColor: colors.primarySoft },
};

const VARIANT_FG: Record<Variant, string> = {
  primary: colors.base,
  ghost: colors.primary,
  outline: colors.text,
  subtle: colors.primary,
};

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    flexDirection: 'row',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.8 },
  pressedPrimary: { backgroundColor: colors.primaryPressed },
  errorPrimary: { backgroundColor: colors.error },
  disabledBase: { opacity: 0.5 },
  label: { ...typography.label, textTransform: 'uppercase' },
  labelDisabled: { opacity: 0.6 },
  labelError: { color: colors.onError },
});
