import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable, RefreshControl } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import { useUser } from '@infrastructure/auth/firebaseAuthHooks';
import { smartClient as apiClient } from "../../../../infrastructure/api/client";
import {
  AthleteWorkoutsResponseSchema,
  parseAthleteResponse,
  type AthleteWorkout,
} from "../../../../infrastructure/api/athleteSchemas";
import {
  colors,
  layout,
  spacing,
  radius,
  typography,
  fontFamilies,
} from "../../../../shared/theme/tokens";
import { BellIcon, SearchIcon } from "../../../../shared/components/icons";
import { ScreenHeader } from "../../../../shared/components/ui/ScreenHeader";
import { Skeleton } from "../../../../shared/components/ui/Skeleton";
import { EmptyState } from "../../../../shared/components/ui/EmptyState";
import { texts } from "../../../../shared/i18n/texts";
import { WorkoutCard, type WorkoutItem } from "../components/WorkoutCard";
import { CreateWorkoutCard } from "../components/CreateWorkoutCard";
import type { RootStackParamList } from "../../../../navigation/Navigation";

type Level = "All" | "Beginner" | "Intermediate" | "Advanced";
type MonthFilter = "all" | "thisMonth" | "lastMonth";

const LEVELS: Level[] = ["All", "Beginner", "Intermediate", "Advanced"];
const MONTH_FILTERS: { key: MonthFilter; label: string }[] = [
  { key: "all", label: texts.screens.workoutList.monthAll },
  { key: "thisMonth", label: texts.screens.workoutList.monthThis },
  { key: "lastMonth", label: texts.screens.workoutList.monthLast },
];

type Nav = NativeStackNavigationProp<RootStackParamList>;

const tw = texts.screens.workoutList;

function keyExtractor(item: WorkoutItem): string {
  return item.id;
}

const mapWorkout = (w: AthleteWorkout): WorkoutItem => ({
  id: w.id,
  contentName: w.name,
  modality: w.sport_type,
  status: w.status,
  progress: 0, // Go API workout list does not expose progress yet; 0 = not started
  startDate: w.scheduled_date ?? "",
});

export function WorkoutListScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useUser();
  const athleteId = user?.id ?? "";
  const [level, setLevel] = useState<Level>("All");
  const [monthFilter, setMonthFilter] = useState<MonthFilter>("all");

  const {
    data: workouts,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ["athlete-workouts", athleteId],
    queryFn: async () => {
      const { data } = await apiClient.get(`/athletes/${athleteId}/workouts`);
      const response = parseAthleteResponse(
        AthleteWorkoutsResponseSchema,
        data,
      );
      return response.data.map(mapWorkout);
    },
    enabled: athleteId.length > 0,
    staleTime: 60_000,
  });

  const now = new Date();
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);

  const filtered = useMemo(() => {
    if (!workouts) return [];
    let list = workouts;
    if (level !== "All") {
      list = list.filter(
        (w) => w.modality?.toLowerCase() === level.toLowerCase(),
      );
    }
    if (monthFilter !== "all") {
      list = list.filter((w) => {
        if (!w.startDate) return false;
        const d = new Date(w.startDate);
        if (monthFilter === "thisMonth") {
          return d >= thisMonthStart;
        }
        if (monthFilter === "lastMonth") {
          return d >= lastMonthStart && d <= lastMonthEnd;
        }
        return true;
      });
    }
    return list;
  }, [workouts, level, monthFilter, thisMonthStart, lastMonthStart, lastMonthEnd]);

  const openWorkout = useCallback(
    (workoutId: string) => navigation.navigate("WorkoutDetail", { workoutId }),
    [navigation],
  );

  const openCreateRoutine = useCallback(
    () => navigation.navigate("CreateRoutine"),
    [navigation],
  );

  const renderItem = useCallback(
    ({ item }: { item: WorkoutItem }) => (
      <WorkoutCard item={item} onPress={openWorkout} />
    ),
    [openWorkout],
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.headerWrap}>
        <ScreenHeader
          title={texts.screens.workoutListHeader.title}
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

      {/* Filter pills */}
      <View style={styles.filterRow}>
        {LEVELS.map((l) => {
          const selected = level === l;
          return (
            <Pressable
              key={l}
              onPress={() => setLevel(l)}
              style={[
                styles.pill,
                selected ? styles.pillSelected : styles.pillUnselected,
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  selected
                    ? styles.pillTextSelected
                    : styles.pillTextUnselected,
                ]}
              >
                {l}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Month filter pills */}
      <View style={styles.filterRow}>
        {MONTH_FILTERS.map((m) => {
          const selected = monthFilter === m.key;
          return (
            <Pressable
              key={m.key}
              onPress={() => setMonthFilter(m.key)}
              style={[
                styles.pill,
                selected ? styles.pillSelected : styles.pillUnselected,
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  selected
                    ? styles.pillTextSelected
                    : styles.pillTextUnselected,
                ]}
              >
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Workout list */}
      {isLoading ? (
        <View style={styles.listContent}>
          <CreateWorkoutCard onPress={openCreateRoutine} />
          <Skeleton.List rows={4} height={84} />
        </View>
      ) : (
        <FlashList
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} tintColor={colors.primary} />}
          data={filtered}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <CreateWorkoutCard onPress={openCreateRoutine} />
          }
          ListEmptyComponent={
            isError ? (
              <EmptyState
                variant="error"
                title={tw.loadErrorTitle}
                message={tw.loadErrorMessage}
                onRetry={() => refetch()}
              />
            ) : (
              <View style={styles.emptyWrap}>
                <Text style={styles.emptyText}>No workouts assigned yet</Text>
                <Text style={styles.emptySub}>
                  Your coach will assign workouts soon.
                </Text>
              </View>
            )
          }
        />
      )}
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
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: layout.pagePadding,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  pill: {
    height: 48,
    borderRadius: radius.full,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  pillSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pillUnselected: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  pillText: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 13,
    lineHeight: 16,
  },
  pillTextSelected: { color: colors.base, fontWeight: "700" },
  pillTextUnselected: { color: colors.textSecondary },
  listContent: {
    padding: layout.pagePadding,
    paddingBottom: 32,
    gap: spacing.md,
  },
  emptyWrap: { alignItems: "center", paddingVertical: spacing.xl, gap: 4 },
  emptyText: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 14,
    color: colors.text,
  },
  emptySub: { ...typography.caption, color: colors.textSecondary },
});
