/**
 * LiveKit voice token endpoint.
 *
 * Authenticates the user, verifies profile ownership,
 * and returns a LiveKit JWT with RoomAgentDispatch metadata
 * so the Python voice agent knows who it's talking to.
 */

import { AccessToken } from 'livekit-server-sdk';
import { RoomAgentDispatch, RoomConfiguration } from '@livekit/protocol';
import { createServerClient, createAdminClient } from '@workspace/supabase/server';

const LIVEKIT_URL = process.env.LIVEKIT_URL!;
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY!;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET!;
const VOICE_AGENT_NAME = process.env.VOICE_AGENT_NAME || 'health-assistant';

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
    // Resolve internal user_id and verify profile ownership
    const admin = await createAdminClient();
    const { data: userData } = await admin
      .from('users')
      .select('id')
      .eq('external_auth_id', user.id)
      .single();

    if (!userData) {
      return Response.json({ error: 'User not found' }, { status: 401 });
    }

    const { data: profile } = await admin
      .from('profiles')
      .select('id, first_name')
      .eq('id', profileId)
      .eq('user_id', userData.id)
      .single();

    if (!profile) {
      return Response.json({ error: 'Profile not found or access denied' }, { status: 403 });
    }

    // Generate unique room name per session
    const roomName = `voice-${profileId}-${Date.now()}`;
    const participantName = profile.first_name || 'User';

    // Create LiveKit access token
    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: `user-${userData.id}`,
      name: participantName,
    });
    at.addGrant({ room: roomName, roomJoin: true, canPublish: true, canSubscribe: true });

    // Dispatch the voice agent with user metadata
    at.roomConfig = new RoomConfiguration({
      agents: [
        new RoomAgentDispatch({
          agentName: VOICE_AGENT_NAME,
          metadata: JSON.stringify({
            profile_id: profileId,
            user_name: participantName,
            user_id: String(userData.id),
            locale,
          }),
        }),
      ],
    });

    const token = await at.toJwt();

    return Response.json({
      token,
      serverUrl: LIVEKIT_URL,
      roomName,
    });
  } catch (e) {
    console.error('Failed to create voice token:', e);
    return Response.json(
      { error: 'Failed to create voice session' },
      { status: 500 },
    );
  }
}
