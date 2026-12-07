/**
 * ProfileScreen — athlete profile container (compact).
 *
 * Renders a slim identity header plus settings-style module groups that open
 * child screens (PersonalData / TrainingPreferences / EmergencyContact).
 * Container owns the profile query, link navigation and sign out.
 */
import { useEffect, useState } from 'react';
import { Alert, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AthleteTabParamList } from '../../../../navigation/AthleteTabs';
import type { RootStackParamList } from '../../../../navigation/Navigation';
import { useAuth, useUser } from '@infrastructure/auth/firebaseAuthHooks';
import { colors, layout, spacing, typography, radius, withAlpha } from '../../../../shared/theme/tokens';
import { AnimatedPressable } from '../../../../shared/components/ui/AnimatedPressable';
import { EmptyState } from '../../../../shared/components/ui/EmptyState';
import { Skeleton } from '../../../../shared/components/ui/Skeleton';
import {
  LockIcon,
  GearIcon,
  HelpIcon,
  LogoutIcon,
  UserIcon,
  BarbellIcon,
  ClockIcon,
  HeartPulseIcon,
} from '../../../../shared/components/icons';
import { ProfileHeader } from './ProfileHeader';
import { ProfileMenu } from './ProfileMenu';
import { unregisterPushToken } from '../../../../infrastructure/notifications/push';
import { profileScheduleRaw, scheduleSummary, modalityLabel, useAthleteProfile } from '../../application/useAthleteProfile';
import { getMembershipStatus } from '../../services/membershipService';
import { texts } from '../../../../shared/i18n/texts';

const t = texts.screens.profileScreen;

type ProfileNav = CompositeNavigationProp<
  BottomTabNavigationProp<AthleteTabParamList, 'Profile'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export function ProfileScreen() {
  const navigation = useNavigation<ProfileNav>();
  const { signOut } = useAuth();
  const { user } = useUser();
  const { data: profile, isLoading, isError, refetch, isRefetching } = useAthleteProfile();
  const [membershipDays, setMembershipDays] = useState<number | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    getMembershipStatus().then((membership) => {
      setMembershipDays(membership.daysRemaining ?? null);
    }).catch(() => {});
  }, [user?.id]);

  const rootNav = navigation.getParent<NativeStackNavigationProp<RootStackParamList>>();
  const openSettings = () => rootNav?.navigate('Settings');
  const openHelp = () => rootNav?.navigate('Help');
  const openPersonalData = () => rootNav?.navigate('PersonalData');
  const openTrainingPreferences = () => rootNav?.navigate('TrainingPreferences');
  const openEmergencyContact = () => rootNav?.navigate('EmergencyContact');

  const initials =
    user?.firstName && user?.lastName
      ? `${user.firstName[0]}${user.lastName[0]}`.toUpperCase()
      : user?.firstName
        ? user.firstName[0].toUpperCase()
        : 'AT';

  const email = user?.emailAddresses?.[0]?.emailAddress ?? '';
  const displayName =
    (user?.firstName && user?.lastName ? `${user.firstName} ${user.lastName}` : null) ??
    profile?.name ??
    '—';
  const displayEmail = email || profile?.email || '—';
  const planLabel = profile?.plan?.name
    ? membershipDays != null
      ? `${profile.plan.name} · ${membershipDays}d`
      : profile.plan.name
    : null;
  const schedule = profile ? profileScheduleRaw(profile) : { days: '', time: '' };

  const handleSignOut = () => {
    Alert.alert(t.signOutLabel, t.signOutConfirm, [
      { text: texts.common.cancel, style: 'cancel' },
      {
        text: t.signOutLabel,
        style: 'destructive',
        // Unregister the push token while the Firebase session token is still valid.
        onPress: () => {
          void unregisterPushToken().finally(() => signOut());
        },
      },
    ]);
  };

  const handlePrivacyPolicy = async () => {
    const url = 'https://mr-training.com/privacy';
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) await Linking.openURL(url);
      else Alert.alert(t.privacyLabel, t.privacyComingSoon);
    } catch {
      Alert.alert(t.privacyLabel, t.privacyComingSoon);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <ProfileHeader
          initials={initials}
          name={displayName}
          email={displayEmail}
          plan={planLabel}
        />

        {isLoading && !profile ? (
          <View style={styles.sectionWrap}>
            <Skeleton.List rows={4} height={56} />
          </View>
        ) : isError && !profile ? (
          <View style={styles.sectionWrap}>
            <EmptyState variant="error" onRetry={() => void refetch()} />
          </View>
        ) : (
          <>
            <View style={styles.sectionWrap}>
              <ProfileMenu
                title={t.myDataTitle}
                items={[
                  {
                    key: 'personal',
                    label: t.personalInfoLabel,
                    icon: <UserIcon size={18} color={colors.primary} />,
                    onPress: openPersonalData,
                  },
                  {
                    key: 'modality',
                    label: t.modalityLabel,
                    icon: <BarbellIcon size={18} color={colors.primary} />,
                    value: profile ? modalityLabel(profile.modality ?? profile.service_type ?? profile.serviceType) : '—',
                    onPress: openTrainingPreferences,
                  },
                  {
                    key: 'schedule',
                    label: t.scheduleLabel,
                    icon: <ClockIcon size={18} color={colors.primary} />,
                    value: profile ? scheduleSummary(schedule.days, schedule.time) : '—',
                    onPress: openTrainingPreferences,
                  },
                  {
                    key: 'emergency',
                    label: t.emergencyLabel,
                    icon: <HeartPulseIcon size={18} color={colors.primary} />,
                    value: profile?.emergency_contact ?? undefined,
                    onPress: openEmergencyContact,
                  },
                ]}
              />
            </View>

            <View style={styles.sectionWrap}>
              <ProfileMenu
                title={t.myAccountTitle}
                items={[
                  { key: 'settings', label: t.settingsLabel, icon: <GearIcon size={18} color={colors.textSecondary} />, onPress: openSettings },
                  { key: 'privacy', label: t.privacyLabel, icon: <LockIcon size={18} color={colors.textSecondary} />, onPress: handlePrivacyPolicy },
                  { key: 'help', label: t.helpLabel, icon: <HelpIcon size={18} color={colors.textSecondary} />, onPress: openHelp },
                ]}
              />
            </View>
          </>
        )}

        <View style={styles.sectionWrap}>
          <AnimatedPressable
            haptic="light"
            style={({ pressed }) => [styles.signOutButton, pressed && styles.pressed]}
            onPress={handleSignOut}
            accessibilityRole="button"
            accessibilityLabel={t.signOutA11y}
          >
            <LogoutIcon size={18} color={colors.error} />
            <Text style={styles.signOutText}>{t.signOutLabel}</Text>
          </AnimatedPressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.base },
  scrollContent: { paddingBottom: spacing.xl },
  sectionWrap: { paddingHorizontal: layout.pagePadding, marginTop: spacing.md },
  pressed: { opacity: 0.8 },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: withAlpha(colors.error, 0.35),
    backgroundColor: withAlpha(colors.error, 0.08),
  },
  signOutText: { ...typography.bodyStrong, color: colors.error },
});