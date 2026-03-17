/**
 * Execute a tool call from the Gemini Live voice session.
 *
 * The browser-side voice chat receives tool calls from Gemini
 * and delegates execution to this server-side endpoint for
 * secure database access.
 */

import { createServerClient, createAdminClient } from '@workspace/supabase/server';
import { getTools } from '@/lib/ai/tools';

export async function POST(req: Request) {
  // Auth
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: 'Authentication required' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const body = await req.json();
  const { toolName, args, profileId } = body as {
    toolName: string;
    args: Record<string, unknown>;
    profileId: string;
  };

  if (!toolName || !profileId) {
    return new Response(JSON.stringify({ error: 'toolName and profileId required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Resolve internal user_id
  const admin = await createAdminClient();
  const { data: userData } = await admin
    .from('users')
    .select('id')
    .eq('external_auth_id', user.id)
    .single();

  if (!userData) {
    return new Response(JSON.stringify({ error: 'User not found' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Verify profile ownership
  const { data: profile } = await admin
    .from('profiles')
    .select('id')
    .eq('id', profileId)
    .eq('user_id', userData.id)
    .single();

  if (!profile) {
    return new Response(JSON.stringify({ error: 'Access denied' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Execute the tool
  const tools = getTools(profileId, userData.id as string);
  const toolFn = tools[toolName as keyof typeof tools];

  if (!toolFn) {
    return new Response(JSON.stringify({ error: `Unknown tool: ${toolName}` }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (toolFn as any).execute(args);
    return new Response(JSON.stringify(result), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({
      error: e instanceof Error ? e.message : 'Tool execution failed',
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
