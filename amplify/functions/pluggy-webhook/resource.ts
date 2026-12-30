import { defineFunction, secret } from '@aws-amplify/backend';

/**
 * Webhook endpoint for Pluggy Passport (`item/updated`, `transactions/updated`).
 * Exposed via Lambda Function URL in amplify/backend.ts.
 */
export const pluggyWebhook = defineFunction({
  name: 'pluggy-webhook',
  entry: './handler.ts',
  timeoutSeconds: 180,
  memoryMB: 512,
  environment: {
    PLUGGY_CLIENT_ID: secret('PLUGGY_CLIENT_ID'),
    PLUGGY_CLIENT_SECRET: secret('PLUGGY_CLIENT_SECRET'),
  },
});
