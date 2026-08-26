import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { credentialsSchema, type CredentialsInput } from '@/features/auth/schema';
import { signUp } from '@/services/supabase/auth';
import { userMessageOf } from '@/lib/errors';

export default function SignUpScreen() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const { control, handleSubmit, formState: { errors } } = useForm<CredentialsInput>({
    resolver: zodResolver(credentialsSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: CredentialsInput): Promise<void> => {
    setFormError(null);
    setBusy(true);
    try {
      const { needsConfirmation } = await signUp(values);
      if (needsConfirmation) setConfirmationSent(true);
      else router.replace('/');
    } catch (error) {
      setFormError(userMessageOf(error));
    } finally {
      setBusy(false);
    }
  };

  if (confirmationSent) {
    return (
      <View className="flex-1 items-center justify-center bg-bg-canvas p-6">
        <View className="w-full max-w-[400px]">
          <Text variant="heading" className="text-text-primary">Check your email</Text>
          <Text variant="body" className="mt-2 text-text-secondary">
            We sent you a confirmation link. Open it, then sign in.
          </Text>
          <View className="mt-6">
            <Button label="Back to sign in" variant="secondary" onPress={() => router.replace('/sign-in')} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-bg-canvas"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
        <View className="w-full max-w-[400px] self-center">
          <Text variant="display" className="text-text-primary">Create your ledger</Text>
          <Text variant="body" className="mb-8 mt-1 text-text-secondary">
            Your data stays yours. Nothing is shared.
          </Text>

          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <Field
                label="Email"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.email?.message}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                placeholder="you@example.com"
              />
            )}
          />

          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, onBlur, value } }) => (
              <Field
                label="Password"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.password?.message}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
                placeholder="At least 8 characters"
                onSubmitEditing={handleSubmit(onSubmit)}
              />
            )}
          />

          {formError && (
            <Text variant="caption" className="mb-3 text-semantic-negative">{formError}</Text>
          )}

          <Button label="Create account" onPress={handleSubmit(onSubmit)} loading={busy} />

          <Pressable onPress={() => router.replace('/sign-in')} className="mt-6 min-h-[44px] justify-center">
            <Text variant="bodySm" className="text-center text-text-secondary">
              Already have an account? <Text className="text-brand-primary">Sign in</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
