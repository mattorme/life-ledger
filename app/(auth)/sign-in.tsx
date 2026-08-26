import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { credentialsSchema, type CredentialsInput } from '@/features/auth/schema';
import { sendMagicLink, signIn } from '@/services/supabase/auth';
import { userMessageOf } from '@/lib/errors';

export default function SignInScreen() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { control, handleSubmit, getValues, formState: { errors } } =
    useForm<CredentialsInput>({
      resolver: zodResolver(credentialsSchema),
      defaultValues: { email: '', password: '' },
    });

  const onSubmit = async (values: CredentialsInput): Promise<void> => {
    setFormError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signIn(values);
      router.replace('/');
    } catch (error) {
      setFormError(userMessageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const onMagicLink = async (): Promise<void> => {
    const email = getValues('email').trim();
    if (!email) {
      setFormError('Enter your email address first.');
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      await sendMagicLink(email);
      setNotice('Check your email for a sign-in link.');
    } catch (error) {
      setFormError(userMessageOf(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-bg-canvas"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
        <View className="w-full max-w-[400px] self-center">
          <View className="mb-8">
            <Text variant="display" className="text-text-primary">Life Ledger</Text>
            <Text variant="body" className="mt-1 text-text-secondary">
              Turn your life into data.
            </Text>
          </View>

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
                autoComplete="current-password"
                textContentType="password"
                placeholder="At least 8 characters"
                onSubmitEditing={handleSubmit(onSubmit)}
              />
            )}
          />

          {formError && (
            <Text variant="caption" className="mb-3 text-semantic-negative">{formError}</Text>
          )}
          {notice && (
            <Text variant="caption" className="mb-3 text-semantic-positive">{notice}</Text>
          )}

          <View className="gap-2">
            <Button label="Sign in" onPress={handleSubmit(onSubmit)} loading={busy} />
            <Button label="Email me a link instead" variant="ghost" onPress={onMagicLink} disabled={busy} />
          </View>

          <Pressable onPress={() => router.push('/sign-up')} className="mt-6 min-h-[44px] justify-center">
            <Text variant="bodySm" className="text-center text-text-secondary">
              No account yet? <Text className="text-brand-primary">Create one</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
