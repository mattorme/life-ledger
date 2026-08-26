import { z } from 'zod';

/** One definition of a valid credential, shared by every form and any Edge Function. */
export const credentialsSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('That does not look like an email address'),
  password: z.string().min(8, 'Use at least 8 characters'),
});

export type CredentialsInput = z.infer<typeof credentialsSchema>;

export const emailOnlySchema = credentialsSchema.pick({ email: true });
export type EmailOnlyInput = z.infer<typeof emailOnlySchema>;
