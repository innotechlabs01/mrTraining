import { useState, useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { showToast } from '../../../../shared/components/ui/Toast';
import { getAvailablePlans } from '../../services/membershipService';
import { smartClient as apiClient } from '../../../../infrastructure/api/client';
import { useFirebaseAuth } from '../../hooks/useFirebaseAuth';
import { colors, radius, spacing } from '../../../../shared/theme/tokens';
import { ScreenHeader } from '../../../../shared/components/ui/ScreenHeader';
import { PrimaryButton } from '../../../../shared/components/ui/PrimaryButton';

export function MembershipPlansListScreen({ navigation }: any) {
  const { user } = useFirebaseAuth();
  const [plans, setPlans] = useState<Array<any>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [startingTrial, setStartingTrial] = useState(false);
  const navigationRef = useNavigation();

  const initPlans = async () => {
    if (!user?.id) {
      navigation.replace('Auth');
      return;
    }

    setIsLoading(true);
    try {
      const fetchedPlans = await getAvailablePlans();
      setPlans(fetchedPlans);
      setIsLoading(false);
    } catch (err: any) {
      console.error('Error fetching plans:', err);
      showToast('error', 'Error', 'No se pudieron cargar los planes');
      setIsLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      await initPlans();
    })();
  }, [user?.id]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>{'Cargando planes...'}</Text>
      </View>
    );
  }

  const startTrial = async () => {
    setStartingTrial(true);
    try {
      await apiClient.post('/memberships/trial', { days: 7 });
      showToast('success', 'Prueba iniciada', 'Tenés 7 días de acceso completo.');
      navigation.replace('MembershipCheck');
    } catch {
      showToast('error', 'No se pudo iniciar', 'Ya tenés una membresía activa o no hay coach vinculado.');
    } finally {
      setStartingTrial(false);
    }
  };

  if (plans.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Text style={[styles.emptyText, { marginBottom: spacing.md }]}>
          No hay planes disponibles en este momento. Podés activar tu prueba gratuita de 7 días.
        </Text>
        <PrimaryButton
          label={startingTrial ? 'Iniciando prueba…' : 'Probar 7 días gratis'}
          onPress={() => void startTrial()}
          disabled={startingTrial}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Mis Planes de Membresía" />
      <PrimaryButton
        label={startingTrial ? 'Iniciando prueba…' : 'Probar 7 días gratis'}
        onPress={() => void startTrial()}
        disabled={startingTrial}
      />
      {plans.map((plan: any, index: number) => (
        <TouchableOpacity
          key={index}
          style={styles.planItem}
          onPress={() =>
            navigation.navigate('MembershipPurchase', { plan })
          }
        >
          <View style={styles.planHeader}>
            <Text style={styles.planName}>{plan.name}</Text>
            {plan.isPopular && (
              <Text style={styles.popularBadge}>Popular</Text>
            )}
          </View>
          <Text style={styles.planDescription}>
            {plan.description}
          </Text>
          <Text style={styles.planPrice}>{plan.price}</Text>
        </TouchableOpacity>
      ))}
      <PrimaryButton
        label="Ver estado actual"
        onPress={() => navigation.replace('MembershipCheck')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.base,
    padding: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.base,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 16,
    marginTop: spacing.sm,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.base,
    padding: 20,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 16,
    textAlign: 'center',
  },
  planItem: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  planName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  popularBadge: {
    backgroundColor: colors.primary,
    color: colors.onPrimary,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: 4,
    fontSize: 10,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  planDescription: {
    color: colors.textSecondary,
    fontSize: 14,
    marginBottom: spacing.xs,
  },
  planPrice: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: 'bold',
  },
});