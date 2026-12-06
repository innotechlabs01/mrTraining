/**
 * Recovery Lab — real data only.
 *
 * Automatic readiness comes from the athlete's own wearable baselines (HRV, sleep,
 * resting HR). Without a connected watch it falls back to the manual self-check-in.
 * Every number on this screen is either measured or athlete-entered; there are no
 * defaults and no demo values.
 */
import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, layout, radius, spacing, typography } from '../../../../shared/theme/tokens';
import { AnimatedPressable } from '../../../../shared/components/ui/AnimatedPressable';
import { Card } from '../../../../shared/components/ui/Card';
import { EmptyState } from '../../../../shared/components/ui/EmptyState';
import { PrimaryButton } from '../../../../shared/components/ui/PrimaryButton';
import { Skeleton } from '../../../../shared/components/ui/Skeleton';
import { CheckIcon } from '../../../../shared/components/icons';
import { texts } from '../../../../shared/i18n/texts';
import { useRecoveryData } from '../../hooks/useRecoveryData';
import { useRecommendations } from '../../hooks/useRecommendations';
import { ReadinessHero } from '../components/ReadinessHero';
import { RecoveryStatCard } from '../components/RecoveryStatCard';
import { SleepTrend } from '../components/SleepTrend';
import { PLATFORM_LABEL, fmtMin, hrvDeltaLabel, rhrDeltaLabel } from '../components/recoveryFormat';

const tr = texts.screens.recovery;
const READINESS_SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function RecoveryScreen() {
  const recovery = useRecoveryData();
  const recommendations = useRecommendations(recovery);
  const [selectedScore, setSelectedScore] = useState<number | null>(null);
  const [manualSaved, setManualSaved] = useState(false);

  const { lastNight, hrvToday, hrvBaseline, rhrToday, rhrBaseline } = recovery;
  const noWatchYet = !recovery.bridgeAvailable && recovery.scoreSource === 'none';

  const saveManual = async () => {
    if (selectedScore == null) return;
    const ok = await recovery.saveManualReadiness(selectedScore);
    setManualSaved(ok);
    if (ok) setSelectedScore(null);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={recovery.syncing}
            onRefresh={() => recovery.syncNow()}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>{tr.eyebrow}</Text>
        <Text style={styles.title}>{tr.title}</Text>

        {recovery.loading ? (
          <Skeleton.Screen />
        ) : recovery.error ? (
          <EmptyState variant="error" message={recovery.error} onRetry={() => recovery.syncNow()} />
        ) : (
          <>
            {noWatchYet ? (
              <Card style={styles.noWatchBanner}>
                <Text style={styles.connectBody}>{tr.emptyNoWatch}</Text>
              </Card>
            ) : (
              <>
                {/* Readiness hero */}
                <ReadinessHero recovery={recovery} />

                {/* Permission banner — secondary outline CTA to keep 1 primary CTA per screen */}
                {recovery.needsPermission ? (
                  <Card style={styles.connectBanner}>
                    <Text style={styles.connectTitle}>{tr.permissionTitle}</Text>
                    <Text style={styles.connectBody}>
                      {tr.permissionBody.replace('{platform}', PLATFORM_LABEL[recovery.platform ?? ''] ?? tr.defaultPlatform)}
                    </Text>
                    <PrimaryButton
                      variant="outline"
                      label={tr.grantPermission}
                      onPress={() => recovery.grantPermissions()}
                      disabled={recovery.syncing}
                    />
                  </Card>
                ) : null}

                {/* Today's stats */}
                <View style={styles.statsRow}>
                  <RecoveryStatCard
                    value={lastNight ? `${(lastNight.totalMinutes / 60).toFixed(1)}h` : '—'}
                    label={tr.sleepLabel}
                    detail={
                      lastNight?.deepMinutes || lastNight?.remMinutes
                        ? `${tr.deepLabel} ${fmtMin(lastNight.deepMinutes)} · ${tr.remLabel} ${fmtMin(lastNight.remMinutes)}`
                        : undefined
                    }
                  />
                  <RecoveryStatCard
                    value={hrvToday != null ? String(Math.round(hrvToday)) : '—'}
                    label={tr.hrvLabel}
                    detail={hrvDeltaLabel(hrvToday, hrvBaseline)}
                  />
                  <RecoveryStatCard
                    value={rhrToday != null ? String(rhrToday) : '—'}
                    label={tr.rhrLabel}
                    detail={rhrDeltaLabel(rhrToday, rhrBaseline)}
                  />
                </View>

                {/* Sleep trend */}
                {recovery.sleepTrend.length > 0 ? (
                  <>
                    <Text style={styles.sectionEyebrow}>{tr.sleepTrendTitle}</Text>
                    <SleepTrend nights={recovery.sleepTrend} />
                  </>
                ) : null}
              </>
            )}

            {/* Manual check-in — always accessible, including athletes without a wearable */}
            {!manualSaved ? (
              <Card style={styles.manualCard}>
                <Text style={styles.manualTitle}>{tr.manualTitle}</Text>
                <Text style={styles.manualHint}>{tr.manualHint}</Text>
                <View style={styles.scoreGrid}>
                  {READINESS_SCALE.map((score) => {
                    const active = selectedScore === score;
                    return (
                      <AnimatedPressable
                        key={score}
                        testID={`recovery-score-${score}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`Nivel de recuperación ${score} de 10`}
                        haptic="selection"
                        onPress={() => setSelectedScore(score)}
                        style={({ pressed }) => [
                          styles.scorePill,
                          !active && pressed && styles.scorePillPressed,
                          active && styles.scorePillActive,
                        ]}
                      >
                        <Text style={[styles.scoreText, active && styles.scoreTextActive]}>
                          {score}
                        </Text>
                      </AnimatedPressable>
                    );
                  })}
                </View>
                <PrimaryButton
                  label={tr.manualSave}
                  onPress={() => void saveManual()}
                  disabled={selectedScore == null}
                />
              </Card>
            ) : (
              <Card style={styles.manualCard}>
                <View style={styles.savedRow}>
                  <CheckIcon size={16} color={colors.success} />
                  <Text style={styles.manualTitle}>{tr.manualSaved}</Text>
                </View>
              </Card>
            )}

            {/* Recommendations from real signals only */}
            {recommendations.length > 0 ? (
              <>
                <Text style={styles.sectionEyebrow}>{tr.recommendationsTitle}</Text>
                {recommendations.map((rec, i) => (
                  <Card key={`rec-${i}`} style={styles.recCard}>
                    <View style={styles.recAccent} />
                    <Text style={styles.recText}>{rec}</Text>
                  </Card>
                ))}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.base },
  content: { padding: layout.pagePadding, paddingBottom: spacing.xl },
  eyebrow: {
    ...typography.overline,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  title: { ...typography.h1, marginBottom: spacing.lg, color: colors.text },

  noWatchBanner: { padding: spacing.md, marginBottom: spacing.md },
  connectBanner: { gap: spacing.sm, padding: spacing.md, marginBottom: spacing.md },
  connectTitle: { ...typography.bodyStrong, color: colors.text },
  connectBody: { ...typography.caption, color: colors.textSecondary, lineHeight: 18 },

  statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  sectionEyebrow: {
    ...typography.overline,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },

  manualCard: { gap: spacing.md, padding: spacing.md, marginBottom: spacing.md },
  manualTitle: { ...typography.bodyStrong, color: colors.text },
  manualHint: { ...typography.caption, color: colors.textSecondary },
  scoreGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  scorePill: {
    width: '18.4%',
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scorePillPressed: { backgroundColor: colors.border },
  scorePillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  scoreText: {
    ...typography.bodyStrong,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  scoreTextActive: { color: colors.base },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },

  recCard: {
    flexDirection: 'row', alignItems: 'flex-start',
    padding: spacing.md, paddingLeft: spacing.lg, marginBottom: spacing.sm,
    overflow: 'hidden', position: 'relative', gap: spacing.md,
  },
  recAccent: {
    position: 'absolute', left: 0, top: 0, bottom: 0, width: 4,
    backgroundColor: colors.primary,
  },
  recText: { flex: 1, ...typography.body, color: colors.text, lineHeight: 20 },
});
