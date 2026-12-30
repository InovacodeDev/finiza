import { defineFunction, secret } from '@aws-amplify/backend';

/**
 * Automatically creates the sole admin user in Cognito (using ADMIN_EMAIL & ADMIN_PASSWORD secrets)
 * and seeds Finiza's default categories in DynamoDB when the backend is provisioned.
 */
export const seedAdmin = defineFunction({
  name: 'seed-admin',
  entry: './handler.ts',
  timeoutSeconds: 60,
  environment: {
    ADMIN_EMAIL: secret('ADMIN_EMAIL'),
    ADMIN_PASSWORD: secret('ADMIN_PASSWORD'),
  },
});
