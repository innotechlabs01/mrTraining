import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  Easing,
  ReduceMotion,
  runOnJS,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated/lib/typescript/commonTypes';
import { colors } from '../../theme/tokens';

type Props = {
  visible: boolean;
  onComplete?: () => void;
};

const PARTICLE_COUNT = 12;
const ANIMATION_DURATION = 1500;

function getParticleConfigs(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    angle: (i * 360) / count + ((i % 3) * 8 - 8),
    distance: 64 + (i % 4) * 14,
    size: 5 + (i % 3) * 2,
    delayFrac: (i % 4) * 0.04,
  }));
}

const PARTICLES = getParticleConfigs(PARTICLE_COUNT);

export function PRCelebrationAnimation({ visible, onComplete }: Props) {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      progress.value = 0;
      progress.value = withTiming(
        1,
        {
          duration: ANIMATION_DURATION,
          easing: Easing.out(Easing.cubic),
          reduceMotion: ReduceMotion.System,
        },
        (finished) => {
          if (finished && onComplete) {
            runOnJS(onComplete)();
          }
        },
      );
    } else {
      progress.value = 0;
    }
  }, [visible, onComplete, progress]);

  if (!visible) return null;

  return (
    <View style={styles.container} pointerEvents="none">
      {PARTICLES.map((particle) => (
        <Particle
          key={particle.id}
          progress={progress}
          angle={particle.angle}
          distance={particle.distance}
          size={particle.size}
          delayFrac={particle.delayFrac}
        />
      ))}
    </View>
  );
}

type ParticleProps = {
  progress: SharedValue<number>;
  angle: number;
  distance: number;
  size: number;
  delayFrac: number;
};

function Particle({ progress, angle, distance, size, delayFrac }: ParticleProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const raw = (progress.value - delayFrac) / Math.max(0.01, 1 - delayFrac);
    const t = Math.min(1, Math.max(0, raw));
    const rad = (angle * Math.PI) / 180;
    const x = Math.cos(rad) * distance * t;
    const y = Math.sin(rad) * distance * t - 20 * t;
    const opacity = interpolate(t, [0, 0.25, 1], [0, 1, 0], 'clamp');
    const scale = interpolate(t, [0, 0.2, 1], [0.5, 1.25, 0.3], 'clamp');

    return {
      transform: [{ translateX: x }, { translateY: y }, { scale }],
      opacity,
    };
  });

  return (
    <Animated.View
      style={[
        styles.particle,
        { width: size, height: size },
        animatedStyle,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  particle: {
    position: 'absolute',
    borderRadius: 9999,
    backgroundColor: colors.primary,
  },
});
