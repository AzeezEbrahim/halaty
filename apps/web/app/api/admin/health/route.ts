import { requireAdmin } from '@/lib/queries/admin';

interface ServiceHealth {
  name: string;
  url: string;
  status: 'healthy' | 'unhealthy' | 'unknown';
  latencyMs: number;
  detail?: string;
}

async function checkService(name: string, url: string, timeout = 5000): Promise<ServiceHealth> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return {
      name,
      url,
      status: res.ok ? 'healthy' : 'unhealthy',
      latencyMs: Date.now() - start,
      detail: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (e) {
    return {
      name,
      url,
      status: 'unhealthy',
      latencyMs: Date.now() - start,
      detail: e instanceof Error ? e.message : 'Connection failed',
    };
  }
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard) return guard;

  const litellmUrl = process.env.LITELLM_URL || '';
  const litellmKey = process.env.LITELLM_API_KEY || '';
  const qwenAsrUrl = process.env.QWEN_ASR_URL || process.env.AI_SERVICE_URL?.replace(':8000', ':8001') || '';
  const livekitUrl = (process.env.LIVEKIT_URL || '').replace('ws://', 'http://').replace('wss://', 'https://');
  const prefectUrl = (process.env.PREFECT_API_URL || '').replace(/\/api\/?$/, '');

  const checks: Promise<ServiceHealth>[] = [];

  if (litellmUrl) checks.push(checkService('LiteLLM', `${litellmUrl}/health`));
  if (qwenAsrUrl) checks.push(checkService('Qwen3-ASR', `${qwenAsrUrl}/v1/models`));
  if (livekitUrl) checks.push(checkService('LiveKit', livekitUrl));
  if (prefectUrl) checks.push(checkService('Prefect', `${prefectUrl}/api/health`));

  const results = await Promise.all(checks);

  // Enrich LiteLLM health with model counts
  if (litellmUrl && litellmKey) {
    try {
      const res = await fetch(`${litellmUrl}/health`, {
        headers: { Authorization: `Bearer ${litellmKey}` },
      });
      if (res.ok) {
        const data = await res.json();
        const litellm = results.find(c => c.name === 'LiteLLM');
        if (litellm) {
          litellm.detail = `${data.healthy_count || 0} healthy, ${data.unhealthy_count || 0} unhealthy`;
        }
      }
    } catch { /* already marked unhealthy */ }
  }

  return Response.json({ services: results });
}
