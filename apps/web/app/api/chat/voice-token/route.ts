/**
 * LiveKit voice token endpoint.
 *
 * Security checks:
 * 1. Auth — verifies Supabase JWT
 * 2. Tier — blocks free tier users (voice requires paid plan)
 * 3. Credits — verifies user has AI credits remaining
 * 4. Profile — verifies ownership
 *
 * Passes max_duration_seconds in agent metadata based on remaining credits.
 */

import { AccessToken } from 'livekit-server-sdk';
import { RoomAgentDispatch, RoomConfiguration } from '@livekit/protocol';
import { createServerClient, createAdminClient } from '@workspace/supabase/server';

const LIVEKIT_URL = process.env.LIVEKIT_URL!;
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY!;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET!;
const VOICE_AGENT_NAME = process.env.VOICE_AGENT_NAME || 'health-assistant';
const MAX_VOICE_SESSION_SECONDS = parseInt(process.env.MAX_VOICE_SESSION_SECONDS || '900', 10);

export async function POST(req: Request) {
  // Auth check
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const profileId = body.profileId as string;
  const locale = (body.locale as string) || 'en';

  if (!profileId) {
    return Response.json({ error: 'profileId is required' }, { status: 400 });
  }

  try {
    const admin = await createAdminClient();

    // Resolve internal user_id
    const { data: userData } = await admin
      .from('users')
      .select('id')
      .eq('external_auth_id', user.id)
      .single();

    if (!userData) {
      return Response.json({ error: 'User not found' }, { status: 401 });
    }

    // Check subscription tier — block free tier
    const { data: subscription } = await admin
      .from('subscriptions')
      .select('tier')
      .eq('user_id', userData.id)
      .single();

    // Voice speech-to-speech is a Family-tier-only feature. Even if the UI
    // is hidden by JS for Basic users, this server gate is the real
    // enforcement — clients can't bypass it by editing DOM/inspect.
    if (!subscription || subscription.tier !== 'family') {
      return Response.json(
        { error: 'Voice chat requires the Family plan', code: 'UPGRADE_REQUIRED' },
        { status: 403 },
      );
    }

    // Check AI credits remaining
    const { data: credits } = await admin
      .from('ai_credits')
      .select('credits_remaining')
      .eq('user_id', userData.id)
      .gte('period_end', new Date().toISOString())
      .lte('period_start', new Date().toISOString())
      .single();

    if (!credits || credits.credits_remaining <= 0) {
      return Response.json(
        { error: 'Insufficient AI credits for voice chat', code: 'NO_CREDITS' },
        { status: 402 },
      );
    }

    // Verify profile ownership
    const { data: profile } = await admin
      .from('profiles')
      .select('id, first_name')
      .eq('id', profileId)
      .eq('user_id', userData.id)
      .single();

    if (!profile) {
      return Response.json({ error: 'Profile not found or access denied' }, { status: 403 });
    }

    // Calculate max session duration from remaining credits
    // Each turn ≈ 30s, 1 credit per turn, cap at MAX_VOICE_SESSION_SECONDS
    const maxDuration = Math.min(
      credits.credits_remaining * 30,
      MAX_VOICE_SESSION_SECONDS,
    );

    const roomName = `voice-${profileId}-${Date.now()}`;
    const participantName = profile.first_name || 'User';

    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: `user-${userData.id}`,
      name: participantName,
    });
    at.addGrant({ room: roomName, roomJoin: true, canPublish: true, canSubscribe: true });

    at.roomConfig = new RoomConfiguration({
      agents: [
        new RoomAgentDispatch({
          agentName: VOICE_AGENT_NAME,
          metadata: JSON.stringify({
            profile_id: profileId,
            user_name: participantName,
            user_id: String(userData.id),
            locale,
            max_duration_seconds: maxDuration,
          }),
        }),
      ],
    });

    const token = await at.toJwt();

    return Response.json({
      token,
      serverUrl: LIVEKIT_URL,
      roomName,
      maxDuration,
    });
  } catch (e) {
    console.error('Failed to create voice token:', e);
    return Response.json(
      { error: 'Failed to create voice session' },
      { status: 500 },
    );
  }
}
