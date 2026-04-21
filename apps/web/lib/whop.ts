/**
 * Whop SDK singleton
 *
 * Used for server-side Whop API calls (checkout, memberships, webhooks).
 * Reads WHOP_API_KEY, WHOP_WEBHOOK_SECRET, and optionally WHOP_BASE_URL from env.
 */

import { Whop } from '@whop/sdk';

let whopInstance: Whop | null = null;
let whopCompanyId: string | null = null;

export function getWhop(): Whop {
  if (!whopInstance) {
    const apiKey = process.env.WHOP_API_KEY;
    if (!apiKey) {
      throw new Error('Missing WHOP_API_KEY environment variable');
    }

    whopInstance = new Whop({
      apiKey,
      // standardwebhooks expects base64-encoded secret
      webhookKey: process.env.WHOP_WEBHOOK_SECRET
        ? Buffer.from(process.env.WHOP_WEBHOOK_SECRET, 'utf8').toString('base64')
        : undefined,
      ...(process.env.WHOP_BASE_URL ? { baseURL: process.env.WHOP_BASE_URL } : {}),
    });
  }
  return whopInstance;
}

export async function getWhopCompanyId(): Promise<string | null> {
  if (whopCompanyId) {
    return whopCompanyId;
  }

  whopCompanyId =
    process.env.WHOP_COMPANY_ID ??
    process.env.NEXT_PUBLIC_WHOP_COMPANY_ID ??
    null;

  if (whopCompanyId) {
    return whopCompanyId;
  }

  try {
    const response = await getWhop().companies.list();
    whopCompanyId = response.data[0]?.id ?? null;
  } catch (error) {
    console.error('[Whop] Failed to resolve company ID:', error);
  }

  return whopCompanyId;
}
