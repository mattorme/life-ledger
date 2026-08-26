import { Redirect, Stack } from 'expo-router';
import { View } from 'react-native';
import { useAuth } from '@/features/auth/AuthProvider';

export default function AuthLayout() {
  const { session, isLoading } = useAuth();

  // Nothing renders until the persisted session has been read, so an
  // authenticated user never sees a flash of the sign-in screen.
  if (isLoading) return <View className="flex-1 bg-bg-canvas" />;
  if (session) return <Redirect href="/" />;

  return <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />;
}
