import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import { useUser } from '@infrastructure/auth/firebaseAuthHooks';
import { smartClient as apiClient } from "../../../../infrastructure/api/client";
import {
  AthleteMetricsResponseListSchema,
  parseAthleteResponse,
  type AthleteMetric,
} from "../../../../infrastructure/api/athleteSchemas";
import type { RootStackParamList } from "../../../../navigation/Navigation";
import {
  colors,
  layout,
  radius,
  shadows,
  spacing,
  typography,
} from "../../../../shared/theme/tokens";
import {
  BellIcon,
  ChartBarIcon,
  SearchIcon,
} from "../../../../shared/components/icons";
import { ScreenHeader } from "../../../../shared/components/ui/ScreenHeader";
import { EmptyState } from "../../../../shared/components/ui/EmptyState";
import { Skeleton } from "../../../../shared/components/ui/Skeleton";
import {
  useAnalyticsSummary,
  usePerExerciseAnalytics,
} from "../../../training/hooks/useVideoAnalytics";
import { useWeeklyLeaderboard } from "../../../gamification/hooks/useLeaderboard";
import { SegmentedFilter } from "../../../../shared/components/ui/SegmentedFilter";
import { SectionHeader } from "../../../../shared/components/ui/SectionHeader";
import { ProgressSummary } from "../components/ProgressSummary";
import { texts } from "../../../../shared/i18n/texts";

const t = texts.screens.progressScreen;

type TodayData = {
  readiness: { sleep: number; hrv: number; recovery: number; score: number };
  todaySessions: Array<{
    id: string;
    name: string;
    time: string;
    endTime: string;
    location: string;
    status: string;
  }>;
  activeWorkouts: Array<{
    id: string;
    contentName: string;
    modality: string;
    status: string;
    progress: number;
  }>;
};

type Nav = NativeStackNavigationProp<RootStackParamList, "Progress">;

const PERIODS = [
  { key: "week", label: t.rangeWeek },
  { key: "month", label: t.rangeMonth },
  { key: "year", label: t.rangeYear },
];

const PERIOD_DAYS: Record<string, number> = {
  week: 7,
  month: 30,
  year: 365,
};

function filterMetricsByPeriod(list: AthleteMetric[], period: string): AthleteMetric[] {
  const days = PERIOD_DAYS[period] ?? 30;
  const cutoff = Date.now() - days * 86_400_000;
  const filtered = list.filter((m) => {
    if (!m.metric_date) return true;
    const ts = Date.parse(m.metric_date);
    return Number.isNaN(ts) || ts >= cutoff;
  });
  return filtered.length > 0 ? filtered : list.slice(0, 5);
}

export function ProgressScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useUser();
  const athleteId = user?.id ?? "";
  const [period, setPeriod] = React.useState("week");

  const { data: today, isLoading, isError: todayError, refetch: refetchToday, isRefetching: refetchingToday } = useQuery({
    queryKey: ["athlete-today"],
    queryFn: async () => {
      const { data } = await apiClient.get("/athlete/today");
      return data as TodayData;
    },
    staleTime: 60_000,
  });

  const { data: metrics, isLoading: metricsLoading, isError: metricsError, refetch: refetchMetrics, isRefetching: refetchingMetrics } = useQuery({
    queryKey: ["athlete-metrics", athleteId],
    queryFn: async () => {
      const { data } = await apiClient.get(`/athletes/${athleteId}/metrics`);
      const response = parseAthleteResponse(
        AthleteMetricsResponseListSchema,
        data,
      );
      return response.data;
    },
    enabled: athleteId.length > 0,
    staleTime: 60_000,
  });

  const visibleMetrics = React.useMemo(
    () => filterMetricsByPeriod(metrics ?? [], period),
    [metrics, period],
  );

  const { data: analyticsSummary } = useAnalyticsSummary();
  const { data: exerciseAnalytics } = usePerExerciseAnalytics();
  const { data: weeklyLeaderboard } = useWeeklyLeaderboard();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerWrap}>
        <ScreenHeader
          title={t.headerTitle}
          onBack={() => navigation.goBack()}
          action={
            <View style={styles.headerRight}>
              <Pressable
                accessibilityLabel={texts.common.search}
                onPress={() => navigation.navigate("Search")}
                style={styles.iconButton}
              >
                <SearchIcon size={18} color={colors.textSecondary} />
              </Pressable>
              <Pressable
                accessibilityLabel={texts.common.notifications}
                onPress={() => navigation.navigate("Notifications")}
                style={styles.iconButton}
              >
                <BellIcon size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
          }
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refetchingToday || refetchingMetrics} onRefresh={() => { refetchToday(); refetchMetrics(); }} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <SegmentedFilter
          options={PERIODS}
          value={period}
          onChange={setPeriod}
        />
        <SectionHeader
          title={t.summaryTab}
          icon={<ChartBarIcon size={18} color={colors.textSecondary} />}
        />
        <ProgressSummary data={today} loading={isLoading} />

        {/* Athlete metrics from Go API /athletes/:id/metrics */}
        {metricsLoading ? (
          <Skeleton.Grid cols={3} height={88} />
        ) : metricsError || todayError ? (
          <EmptyState
            variant="error"
            onRetry={() => {
              void refetchToday();
              void refetchMetrics();
            }}
          />
        ) : visibleMetrics.length > 0 ? (
          <>
            <SectionHeader
              title={t.metricsTab}
              icon={<ChartBarIcon size={18} color={colors.textSecondary} />}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.metricsScroll}
            >
              {visibleMetrics.map((m, idx) => (
                <View key={`${m.metric_date ?? "m"}-${idx}`} style={styles.metricTile}>
                  <Text style={styles.statValue}>
                    {m.weight_kg != null ? `${m.weight_kg} kg` : "—"}
                  </Text>
                  <Text style={styles.statLabel}>
                    {m.metric_date ? m.metric_date.slice(5, 10) : t.weight}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </>
        ) : (
          <EmptyState
            variant="empty"
            title={t.metricsEmptyTitle}
            message={t.metricsEmptyMessage}
          />
        )}

        {/* Video Analytics Summary */}
        {analyticsSummary && (
          <>
            <SectionHeader
              title={t.videoTab}
              icon={<ChartBarIcon size={18} color={colors.textSecondary} />}
            />
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>
                  {analyticsSummary.total_sessions}
                </Text>
                <Text style={styles.statLabel}>{t.sessions}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>
                  {analyticsSummary.total_reps}
                </Text>
                <Text style={styles.statLabel}>{t.totalReps}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>
                  {analyticsSummary.avg_form_score.toFixed(1)}
                </Text>
                <Text style={styles.statLabel}>{t.avgForm}</Text>
              </View>
            </View>
          </>
        )}

        {/* Per Exercise Analytics */}
        {exerciseAnalytics && exerciseAnalytics.length > 0 && (
          <>
            <SectionHeader
              title={t.byExercise}
              icon={<ChartBarIcon size={18} color={colors.textSecondary} />}
            />
            {exerciseAnalytics.map((exercise) => (
              <View key={exercise.exercise_id} style={styles.exerciseCard}>
                <Text style={styles.exerciseName}>
                  {exercise.exercise_name}
                </Text>
                <View style={styles.exerciseStats}>
                  <Text style={styles.exerciseStat}>
                    {exercise.total_sessions} {t.statSessions}
                  </Text>
                  <Text style={styles.exerciseStat}>
                    {exercise.avg_form_score.toFixed(1)} {t.statForm}
                  </Text>
                  <Text style={styles.exerciseStat}>
                    {exercise.total_reps} {t.statReps}
                  </Text>
                </View>
              </View>
            ))}
          </>
        )}

        {/* Weekly Leaderboard */}
        {weeklyLeaderboard && weeklyLeaderboard.length > 0 && (
          <>
            <SectionHeader
              title={t.weeklyLeaderboard}
              icon={<ChartBarIcon size={18} color={colors.textSecondary} />}
            />
            {weeklyLeaderboard.slice(0, 5).map((entry, index) => (
              <View
                key={`${entry.athlete_id}-${entry.week_start}`}
                style={styles.leaderboardRow}
              >
                <Text style={[styles.rank, index === 0 && styles.rankFirst]}>
                  {index + 1}
                </Text>
                <Text style={styles.athleteName}>{entry.athlete_name}</Text>
                <Text style={styles.points}>{entry.points} pts</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.base },
  headerWrap: { paddingHorizontal: layout.pagePadding },
  headerRight: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.sm,
  },
  content: { padding: layout.pagePadding, paddingBottom: spacing.xl, gap: spacing.md },
  metricsScroll: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  metricTile: {
    minWidth: 112,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  statsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: "center",
  },
  statValue: {
    ...typography.h3,
    color: colors.primary,
    fontVariant: ["tabular-nums"],
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  exerciseCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  exerciseName: {
    ...typography.bodyBold,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  exerciseStats: {
    flexDirection: "row",
    gap: spacing.md,
  },
  exerciseStat: {
    ...typography.caption,
    color: colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  leaderboardRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.xs,
  },
  rank: {
    ...typography.bodyBold,
    color: colors.textSecondary,
    width: 24,
    fontVariant: ["tabular-nums"],
  },
  rankFirst: {
    color: colors.primary,
  },
  athleteName: {
    ...typography.body,
    color: colors.text,
    flex: 1,
  },
  points: {
    ...typography.bodyBold,
    color: colors.primary,
    fontVariant: ["tabular-nums"],
  },
});
