import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { handler as runSync } from '../pluggy-sync/handler.js';

interface PluggyWebhookPayload {
  event?: string;
  itemId?: string;
  data?: {
    itemId?: string;
  };
}

export const handler = async (
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {
  try {
    const body: PluggyWebhookPayload = event.body ? JSON.parse(event.body) : {};
    const itemId = body.itemId || body.data?.itemId;
    const eventName = body.event || 'unknown';

    if (!itemId) {
      return {
        statusCode: 200,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ignored: true, reason: 'No itemId in payload', event: eventName }),
      };
    }

    if (
      eventName === 'item/updated' ||
      eventName === 'transactions/created' ||
      eventName === 'transactions/updated'
    ) {
      const result = await runSync({ itemId });
      return {
        statusCode: 200,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: true, event: eventName, result }),
      };
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true, event: eventName, skipped: true }),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Webhook processing failed';
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: false, error: message }),
    };
  }
};
