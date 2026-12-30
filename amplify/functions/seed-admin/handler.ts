import {
  AdminCreateUserCommand,
  AdminGetUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { DEFAULT_CATEGORIES } from '../../../shared/default-categories.js';

const cognito = new CognitoIdentityProviderClient({});
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export const handler = async () => {
  const userPoolId = process.env.USER_POOL_ID;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const categoryTable = process.env.CATEGORY_TABLE_NAME;

  if (!userPoolId || !adminEmail || !adminPassword) {
    throw new Error(
      'Missing USER_POOL_ID, ADMIN_EMAIL, or ADMIN_PASSWORD environment variables.'
    );
  }

  // 1. Idempotently ensure sole admin user exists in Cognito
  let userExists = false;
  try {
    await cognito.send(
      new AdminGetUserCommand({
        UserPoolId: userPoolId,
        Username: adminEmail,
      })
    );
    userExists = true;
  } catch (err: unknown) {
    const name = (err as { name?: string })?.name;
    if (name !== 'UserNotFoundException') {
      throw err;
    }
  }

  if (!userExists) {
    await cognito.send(
      new AdminCreateUserCommand({
        UserPoolId: userPoolId,
        Username: adminEmail,
        MessageAction: 'SUPPRESS',
        UserAttributes: [
          { Name: 'email', Value: adminEmail },
          { Name: 'email_verified', Value: 'true' },
        ],
      })
    );

    await cognito.send(
      new AdminSetUserPasswordCommand({
        UserPoolId: userPoolId,
        Username: adminEmail,
        Password: adminPassword,
        Permanent: true,
      })
    );
  }

  // 2. Idempotently seed default PT-BR categories in DynamoDB
  if (categoryTable) {
    const now = new Date().toISOString();
    for (const cat of DEFAULT_CATEGORIES) {
      await ddb.send(
        new PutCommand({
          TableName: categoryTable,
          Item: {
            id: cat.id,
            name: cat.name,
            color: cat.color,
            isSystem: true,
            createdAt: now,
            updatedAt: now,
            __typename: 'Category',
          },
          ConditionExpression: 'attribute_not_exists(id)',
        })
      ).catch((err: unknown) => {
        if ((err as { name?: string })?.name !== 'ConditionalCheckFailedException') {
          throw err;
        }
      });
    }
  }

  return {
    status: 'OK',
    adminEmail,
    userCreated: !userExists,
    categoriesSeeded: DEFAULT_CATEGORIES.length,
  };
};
