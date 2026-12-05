import { useState, useEffect, useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/Navigation';
import {
  signInWithPassword,
  registerWithPassword,
  signOutFromFirebase,
  getCurrentUserFirebase,
  verifyTokenForBackend,
} from '../services/firebaseApi';
import { Alert } from 'react-native';

export interface AuthUser {
  id: string;
  email: string;
  full_name?: string | null;
  image_url?: string | null;
  username?: string | null;
  last_sign_in_at?: string | null;
  created_at?: string;
  token?: string;
}

export interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  error: string | null;
  isAuthenticated: boolean;
}

/**
 * Hook personalizado para autenticación con Firebase.
 * 
 * Ventajas:
 * - Diseño UI completamente personalizable
 * - Funciona en Expo Go (sin TurboModule issues)
 * - Mismo token JWT para Go API
 * - Control total sobre flujos de auth
 */
export function useFirebaseAuth() {
  const [state, setState] = useState<AuthState>({
    user: null,
    isLoading: true,
    error: null,
    isAuthenticated: false,
  });
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const loadUser = useCallback(async () => {
    setState(prev => ({ ...prev, isLoading: true }));
    try {
      const user = await getCurrentUserFirebase();
      setState({
        user,
        isLoading: false,
        error: null,
        isAuthenticated: user !== null,
      });
    } catch (error: any) {
      console.error('Error cargando usuario de Firebase:', error);
      setState({
        user: null,
        isLoading: false,
        error: error.message,
        isAuthenticated: false,
      });
    }
  }, []);

  // Cargar usuario al montar
  useEffect(() => {
    (async () => {
      await loadUser();
    })();
  }, [loadUser]);

  // Forzar recarga de datos del usuario
  const refreshUser = useCallback(() => {
    (async () => {
      await loadUser();
    })();
  }, [loadUser]);

  /** Inicio de sesión con email y password */
  const signIn = useCallback(async (email: string, password: string) => {
    setState(prev => ({ ...prev, isLoading: true, error: null }));
    try {
      const result = await signInWithPassword(email, password);
      
      // Verificar token con tu Go API antes de considerar autenticado
      if (result.token) {
        await verifyTokenForBackend(result.token);
      }
      
      setState({
        user: {
          id: result.user_id || '',
          email,
          full_name: result.full_name || null,
          image_url: result.image_url || null,
          username: result.username || null,
          last_sign_in_at: result.last_sign_in_at || null,
          created_at: result.created_at || new Date().toISOString(),
          token: result.token,
        },
        isLoading: false,
        error: null,
        isAuthenticated: true,
      });
      
      // Después de sign-in exitoso, verificar membresía
      navigation.navigate('MembershipCheck' as never);
    } catch (error: any) {
      console.error('Error en signIn:', error);
      setState({
        user: null,
        isLoading: false,
        error: error.message || 'Falló el inicio de sesión',
        isAuthenticated: false,
      });
      Alert.alert('Error', error.message || 'Credenciales inválidas');
    }
  }, [navigation]);

  /** Registro nuevo usuario con email y password */
  const signup = useCallback(
    async (email: string, password: string, fullName?: string) => {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      try {
        const result = await registerWithPassword(email, password, fullName);
        
        // Verificar token
        if (result.token) {
          await verifyTokenForBackend(result.token);
        }
        
        setState({
          user: {
            id: result.id || result.user_id || '',
            email,
            full_name: fullName || null,
            image_url: result.image_url || null,
            username: result.username || null,
            last_sign_in_at: null,
            created_at: result.created_at || new Date().toISOString(),
            token: result.token,
          },
          isLoading: false,
          error: null,
          isAuthenticated: true,
        });
        
navigation.navigate('AthleteTabs' as never);
      } catch (error: any) {
        console.error('Error en signup:', error);
        setState({
          user: null,
          isLoading: false,
          error: error.message || 'Falló el registro',
          isAuthenticated: false,
        });
        Alert.alert('Error', error.message || 'No fue posible registrarse');
      }
    },
    [navigation],
  );

  /** Cierra la sesión */
  const handleSignOut = useCallback(async () => {
    try {
      await signOutFromFirebase();
      setState({
        user: null,
        isLoading: false,
        error: null,
        isAuthenticated: false,
      });
      navigation.replace('Auth');
    } catch (error: any) {
      console.error('Error al cerrar sesión:', error);
    }
  }, [navigation]);

  return {
    ...state,
    signIn,
    signup,
    handleSignOut,
    refreshUser,
  };
}