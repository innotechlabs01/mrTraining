import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, typography, radius, fontFamilies, withAlpha } from '../../../../shared/theme/tokens';
import { welcomeImage } from '../../../../shared/theme/onboardingImages';
import { ChevronRightIcon } from '../../../../shared/components/icons';
import { AnimatedPressable } from '../../../../shared/components/ui/AnimatedPressable';
import { texts } from '../../../../shared/i18n/texts';

const t = texts.screens.welcome;

type Props = {
  onNewUser: () => void;
  onExistingUser: () => void;
};

export function WelcomeScreen({ onNewUser, onExistingUser }: Props) {
  return (
    <View style={styles.container}>
      {/* True full-bleed fitness hero background behind status bar & home indicator */}
      <Image
        source={{ uri: welcomeImage }}
        style={[StyleSheet.absoluteFill, styles.heroImage]}
        placeholderContentFit="cover"
        contentFit="cover"
        cachePolicy="disk"
        transition={200}
      />
      {/* Dark scrim for contrast */}
      <View style={styles.overlay} pointerEvents="none" />

      <SafeAreaView style={styles.content} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.iconCircle}>
            <Text style={styles.iconText}>MR</Text>
          </View>
          <Text style={styles.title}>{t.title}</Text>
          <Text style={styles.subtitle}>
            {t.subtitle}
          </Text>
        </View>

        <View style={styles.cards}>
          <AnimatedPressable
            haptic="light"
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            onPress={onNewUser}
            accessibilityRole="button"
            accessibilityLabel={t.newUserA11y}
          >
            <View style={styles.cardIcon}>
              <Text style={styles.cardMonogram}>MR</Text>
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>{t.newUserTitle}</Text>
              <Text style={styles.cardDesc}>{t.newUserDesc}</Text>
            </View>
            <ChevronRightIcon size={20} color={colors.primary} />
          </AnimatedPressable>

          <AnimatedPressable
            haptic="light"
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            onPress={onExistingUser}
            accessibilityRole="button"
            accessibilityLabel={t.existingUserA11y}
          >
            <View style={styles.cardIcon}>
              <Text style={styles.cardMonogram}>+</Text>
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>{t.existingUserTitle}</Text>
              <Text style={styles.cardDesc}>{t.existingUserDesc}</Text>
            </View>
            <ChevronRightIcon size={20} color={colors.primary} />
          </AnimatedPressable>
        </View>

        <Text style={styles.hint}>
          {t.hint}
        </Text>

        <Text style={styles.footer}>
          {t.footer}
        </Text>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.base },
  heroImage: { backgroundColor: colors.surfaceRaised },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: withAlpha(colors.base, 0.58),
  },
  content: { flex: 1, justifyContent: 'space-between', padding: spacing.xl },
  header: { alignItems: 'center', marginTop: spacing.xl },
  iconCircle: {
    width: 72, height: 72, borderRadius: radius.full,
    backgroundColor: withAlpha(colors.primary, 0.1), borderWidth: 2, borderColor: withAlpha(colors.primary, 0.25),
    justifyContent: 'center', alignItems: 'center', marginBottom: spacing.lg,
  },
  iconText: { fontFamily: fontFamilies.displayBlack, fontSize: 22, color: colors.primary, letterSpacing: 1 },
  title: { ...typography.h1, fontSize: 32, lineHeight: 40, color: colors.text, textAlign: 'center', marginBottom: spacing.sm },
  subtitle: { ...typography.body, fontSize: 16, lineHeight: 24, color: colors.textSecondary, textAlign: 'center', paddingHorizontal: spacing.md },
  cards: { gap: spacing.sm, marginTop: spacing.lg },
  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: withAlpha(colors.surface, 0.9), borderRadius: radius.lg, padding: spacing.lg,
    borderWidth: 1, borderColor: colors.border, gap: spacing.md,
  },
  cardPressed: { opacity: 0.85 },
  cardIcon: {
    width: 48, height: 48, borderRadius: radius.full,
    backgroundColor: withAlpha(colors.primary, 0.12), justifyContent: 'center', alignItems: 'center',
  },
  cardMonogram: { fontFamily: fontFamilies.displayBold, fontSize: 16, color: colors.primary },
  cardContent: { flex: 1 },
  cardTitle: { ...typography.title, fontSize: 17, color: colors.text, marginBottom: spacing.xs },
  cardDesc: { ...typography.caption, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  hint: { ...typography.caption, fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md },
  footer: { ...typography.caption, fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
});
