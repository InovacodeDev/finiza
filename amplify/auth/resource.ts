import { defineAuth } from '@aws-amplify/backend';

/**
 * Finiza Authentication — Single Admin Account Only.
 * Public self-registration is disabled at the Cognito User Pool level in amplify/backend.ts
 * (allowAdminCreateUserOnly = true), and the sole admin user is provisioned automatically
 * during backend deployment via amplify/functions/seed-admin.
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
});
