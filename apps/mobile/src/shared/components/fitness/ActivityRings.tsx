import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { colors, withAlpha } from '../../theme/tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = {
  move: number;
  exercise: number;
  recovery: number;
  size?: number;
};

const MOVE_COLOR = colors.primary;
const EXERCISE_COLOR = colors.success;
const RECOVERY_COLOR = colors.dataTeal;
const ANIMATION_MS = 800;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}

function AnimatedRing({
  cx,
  cy,
  r,
  strokeWidth,
  color,
  progress,
}: {
  cx: number;
  cy: number;
  r: number;
  strokeWidth: number;
  color: string;
  progress: number;
}) {
  const circumference = 2 * Math.PI * r;
  const animatedProgress = useSharedValue(progress);

  useEffect(() => {
    animatedProgress.value = withTiming(progress, {
      duration: ANIMATION_MS,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [progress, animatedProgress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - animatedProgress.value),
  }));

  return (
    <>
      <Circle
        cx={cx}
        cy={cy}
        r={r}
        stroke={withAlpha(color, 0.14)}
        strokeWidth={strokeWidth}
        fill="none"
      />
      <AnimatedCircle
        cx={cx}
        cy={cy}
        r={r}
        stroke={color}
        strokeWidth={strokeWidth}
        fill="none"
        strokeDasharray={circumference}
        animatedProps={animatedProps}
        strokeLinecap="round"
        transform={`rotate(-90 ${cx} ${cy})`}
      />
    </>
  );
}

export function ActivityRings({ move, exercise, recovery, size = 200 }: Props) {
  const strokeWidth = Math.max(6, size * 0.085);
  const ringGap = Math.max(3, size * 0.028);
  const outerRadius = (size - strokeWidth) / 2 - 2;
  const step = strokeWidth + ringGap;

  const movePct = clamp01(move);
  const exercisePct = clamp01(exercise);
  const recoveryPct = clamp01(recovery);

  const rings = [
    { progress: movePct, color: MOVE_COLOR, r: outerRadius },
    { progress: exercisePct, color: EXERCISE_COLOR, r: Math.max(strokeWidth, outerRadius - step) },
    { progress: recoveryPct, color: RECOVERY_COLOR, r: Math.max(strokeWidth, outerRadius - step * 2) },
  ];

  const summary = `Movimiento ${Math.round(movePct * 100)}%, Ejercicio ${Math.round(exercisePct * 100)}%, Recuperación ${Math.round(recoveryPct * 100)}%`;

  return (
    <View
      testID="activity-rings"
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size}>
        {rings.map(({ progress, color, r }, i) => (
          <AnimatedRing
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            strokeWidth={strokeWidth}
            color={color}
            progress={progress}
          />
        ))}
      </Svg>
    </View>
  );
}
