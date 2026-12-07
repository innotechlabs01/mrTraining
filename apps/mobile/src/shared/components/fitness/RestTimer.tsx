import { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Circle } from 'react-native-svg';
import { colors, fontFamilies, withAlpha } from '../../theme/tokens';

type Props = {
  duration: number; // seconds
  onComplete: () => void;
  size?: number;
  label?: string;
};

export function RestTimer({ duration, onComplete, size = 200, label = 'DESCANSO' }: Props) {
  const safeDuration = Math.max(0, Math.round(duration));
  const [remaining, setRemaining] = useState(safeDuration);
  const progress = safeDuration > 0 ? Math.min(1, Math.max(0, remaining / safeDuration)) : 0;

  useEffect(() => {
    setRemaining(safeDuration);
  }, [safeDuration]);

  useEffect(() => {
    if (remaining <= 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onComplete();
      return;
    }
    const timer = setTimeout(() => setRemaining((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining, onComplete]);

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const display = `${minutes}:${seconds.toString().padStart(2, '0')}`;

  const strokeWidth = Math.max(6, size * 0.08);
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const timeFontSize = Math.round(size * 0.26);

  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`${label} ${display}`}
      style={[styles.container, { width: size, height: size }]}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={withAlpha(colors.primary, 0.14)}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.primary}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.center}>
        <Text style={[styles.time, { fontSize: timeFontSize, lineHeight: timeFontSize + 4 }]}>
          {display}
        </Text>
        <Text style={styles.label}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  time: {
    fontFamily: fontFamilies.displayBlack,
    color: colors.text,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  label: {
    fontFamily: fontFamilies.heading,
    fontSize: 11,
    color: colors.textSecondary,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
});
