import { defineFunction, secret } from '@aws-amplify/backend';

/**
 * Syncs all Open Finance connections configured in BankConnection (plus optional PLUGGY_ITEM_IDS secret)
 * from Pluggy Passport v2 API into DynamoDB.
 * Runs automatically once per day via EventBridge AND on-demand via the triggerPluggySync mutation.
 */
export const pluggySync = defineFunction({
  name: 'pluggy-sync',
  entry: './handler.ts',
  timeoutSeconds: 180,
  memoryMB: 512,
  schedule: 'every day',
  environment: {
    PLUGGY_CLIENT_ID: secret('PLUGGY_CLIENT_ID'),
    PLUGGY_CLIENT_SECRET: secret('PLUGGY_CLIENT_SECRET'),
  },
});
