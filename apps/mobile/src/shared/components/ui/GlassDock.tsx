import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { colors, fontFamilies, radius, shadows, spacing, withAlpha } from '../../theme/tokens';
import {
  HomeIcon,
  BarbellIcon,
  CalendarIcon,
  HeartPulseIcon,
  UserIcon,
} from '../icons';
import { texts } from '../../i18n/texts';
import { AnimatedPressable } from './AnimatedPressable';

const TAB_META: Record<string, { label: string; Icon: (p: { size: number; color: string }) => React.ReactElement }> = {
  Today: { label: texts.tabs.today, Icon: HomeIcon },
  History: { label: texts.tabs.history, Icon: BarbellIcon },
  Events: { label: texts.tabs.events, Icon: CalendarIcon },
  Recovery: { label: texts.tabs.recovery, Icon: HeartPulseIcon },
  Profile: { label: texts.tabs.profile, Icon: UserIcon },
};

export function GlassDock({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, idx) => {
        const meta = TAB_META[route.name] ?? { label: route.name, Icon: HomeIcon };
        const isFocused = idx === state.index;
        const label = descriptors[route.key]?.options?.tabBarLabel ?? meta.label;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name as never);
        };
        return (
          <AnimatedPressable
            key={route.key}
            haptic="selection"
            onPress={onPress}
            style={({ pressed }) => [
              styles.tab,
              !isFocused && pressed && styles.tabPressed,
              isFocused && styles.tabFocused,
            ]}
            accessibilityRole="tab"
            accessibilityState={{ selected: isFocused }}
            accessibilityLabel={String(label)}
            hitSlop={8}
          >
            {isFocused ? <View style={styles.activeIndicator} /> : null}
            <meta.Icon size={22} color={isFocused ? colors.primary : colors.textSecondary} />
            <Text style={[styles.label, isFocused && styles.labelFocused]}>{String(label)}</Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: withAlpha(colors.base, 0.94),
    borderTopColor: withAlpha(colors.primary, 0.14),
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
    ...shadows.md,
    shadowOffset: { width: 0, height: -4 },
  },
  tab: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderRadius: radius.md,
    position: 'relative',
  },
  activeIndicator: {
    position: 'absolute',
    top: 0,
    width: 24,
    height: 2.5,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  tabPressed: { opacity: 0.75, backgroundColor: colors.primaryFaint },
  tabFocused: {
    backgroundColor: withAlpha(colors.primary, 0.08),
  },
  label: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.5,
    color: colors.textSecondary,
  },
  labelFocused: { color: colors.primary },
});