/**
 * AI Credits (internal helper — NOT a server action).
 * Only called server-side from process-document.ts.
 */

import { createAdminClient } from '@workspace/supabase/server';

interface DeductAiCreditsParams {
  userId: string;
  credits: number;
  operation: string;
  referenceType?: string | null;
  referenceId?: string | null;
}

export async function deductAiCredits({
  userId,
  credits,
  operation,
  referenceType,
  referenceId,
}: DeductAiCreditsParams): Promise<{ success: boolean; error?: string }> {
  const supabase = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('deduct_ai_credits', {
    user_uuid: userId,
    credits_amount: credits,
    operation_type: operation,
    ref_type: referenceType ?? null,
    ref_id: referenceId ?? null,
  });

  if (error) {
    console.error('Error deducting AI credits:', error);
    return { success: false, error: error.message };
  }

  if (!data) {
    return { success: false, error: 'Insufficient AI credits' };
  }

  return { success: true };
}

interface RefundAiCreditsParams {
  userId: string;
  credits: number;
  operation: string;
  referenceId?: string | null;
}

export async function refundAiCredits({
  userId,
  credits,
  operation,
  referenceId,
}: RefundAiCreditsParams): Promise<{ success: boolean; error?: string }> {
  const supabase = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('refund_ai_credits', {
    user_uuid: userId,
    credits_amount: credits,
    operation_type: operation,
    ref_type: 'document',
    ref_id: referenceId ?? null,
  });

  if (error) {
    console.error('Error refunding AI credits:', error);
    return { success: false, error: error.message };
  }

  return { success: !!data };
}
