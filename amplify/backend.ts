import { defineBackend } from '@aws-amplify/backend';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { FunctionUrlAuthType, type Function as LambdaFunction } from 'aws-cdk-lib/aws-lambda';
import { Trigger } from 'aws-cdk-lib/triggers';
import { auth } from './auth/resource.js';
import { data } from './data/resource.js';
import { pluggySync } from './functions/pluggy-sync/resource.js';
import { pluggyWebhook } from './functions/pluggy-webhook/resource.js';
import { seedAdmin } from './functions/seed-admin/resource.js';

const backend = defineBackend({
  auth,
  data,
  seedAdmin,
  pluggySync,
  pluggyWebhook,
});

// 1. Disable public self-sign-up in Cognito so ONLY the auto-provisioned Admin user can sign in
const { cfnUserPool } = backend.auth.resources.cfnResources;
cfnUserPool.adminCreateUserConfig = {
  allowAdminCreateUserOnly: true,
};

// 2. Wire DynamoDB tables into sync & webhook Lambdas dynamically (zero hardcoded ARNs/IDs)
const tables = backend.data.resources.tables;
const syncEnv: Record<string, string> = {
  CONNECTION_TABLE_NAME: tables.BankConnection.tableName,
  ACCOUNT_TABLE_NAME: tables.BankAccount.tableName,
  BILL_TABLE_NAME: tables.CreditCardBill.tableName,
  TRANSACTION_TABLE_NAME: tables.Transaction.tableName,
  INVESTMENT_TABLE_NAME: tables.Investment.tableName,
  RULE_TABLE_NAME: tables.CategoryRule.tableName,
  RECURRING_TABLE_NAME: tables.RecurringItem.tableName,
  SYNCLOG_TABLE_NAME: tables.SyncLog.tableName,
};

for (const [key, value] of Object.entries(syncEnv)) {
  backend.pluggySync.addEnvironment(key, value);
  backend.pluggyWebhook.addEnvironment(key, value);
}

for (const table of Object.values(tables)) {
  table.grantReadWriteData(backend.pluggySync.resources.lambda);
  table.grantReadWriteData(backend.pluggyWebhook.resources.lambda);
}

// 3. Provision the sole Admin user + default categories automatically during CloudFormation deploy
backend.seedAdmin.addEnvironment('USER_POOL_ID', backend.auth.resources.userPool.userPoolId);
backend.seedAdmin.addEnvironment('CATEGORY_TABLE_NAME', tables.Category.tableName);
tables.Category.grantReadWriteData(backend.seedAdmin.resources.lambda);

backend.seedAdmin.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: [
      'cognito-idp:AdminGetUser',
      'cognito-idp:AdminCreateUser',
      'cognito-idp:AdminSetUserPassword',
    ],
    resources: [backend.auth.resources.userPool.userPoolArn],
  })
);

new Trigger(backend.stack, 'FinizaAutoSeedAdminTrigger', {
  handler: backend.seedAdmin.resources.lambda as LambdaFunction,
  executeAfter: [backend.auth.resources.userPool, tables.Category],
});

// 4. Expose public Function URL for Pluggy webhooks (output automatically in amplify_outputs.json)
const webhookUrl = backend.pluggyWebhook.resources.lambda.addFunctionUrl({
  authType: FunctionUrlAuthType.NONE,
});

backend.addOutput({
  custom: {
    pluggyWebhookUrl: webhookUrl.url,
  },
});
