/**
 * Returns voice chat connection config.
 *
 * Voice chat routes through LiteLLM's WebSocket /v1/realtime endpoint,
 * which proxies to Gemini Live API. No ephemeral tokens needed —
 * LiteLLM handles auth via its master key.
 */

import { createServerClient } from '@workspace/supabase/server';

const LITELLM_URL = process.env.LITELLM_URL || 'http://localhost:4000';
const LITELLM_API_KEY = process.env.LITELLM_API_KEY || 'sk-halaty-local-dev';
const VOICE_MODEL = process.env.VOICE_MODEL || 'gemini-realtime';
const VOICE_NAME = process.env.VOICE_NAME || 'Charon';

export async function POST(req: Request) {
  // Auth check
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: 'Authentication required' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const profileId = body.profileId as string | undefined;

    // Convert HTTP URL to WebSocket URL
    const wsUrl = LITELLM_URL
      .replace('https://', 'wss://')
      .replace('http://', 'ws://');

    return new Response(JSON.stringify({
      wsUrl: `${wsUrl}/v1/realtime?model=${encodeURIComponent(VOICE_MODEL)}`,
      apiKey: LITELLM_API_KEY,
      model: VOICE_MODEL,
      voiceName: VOICE_NAME,
      profileId,
    }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('Failed to create voice session config:', e);
    return new Response(JSON.stringify({
      error: 'Failed to create voice session config',
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
