/**
 * React hook for real-time voice chat via LiteLLM → Gemini Live API.
 *
 * Flow:
 * 1. Fetches WebSocket config from /api/chat/voice-token
 * 2. Opens WebSocket to LiteLLM's /v1/realtime endpoint
 * 3. Captures microphone audio as PCM 16kHz mono
 * 4. Sends audio chunks via OpenAI Realtime protocol
 * 5. Receives audio response chunks and plays them
 * 6. Handles tool calls by delegating to server-side executors
 *
 * LiteLLM translates OpenAI Realtime ↔ Gemini Live automatically.
 */

import { useCallback, useRef, useState } from 'react';
// Voice chat system prompt is minimal — full prompt managed via LiteLLM

// ── Types ──────────────────────────────────────────────────────────────

export type VoiceChatStatus = 'idle' | 'connecting' | 'active' | 'error';

interface VoiceChatOptions {
  profileId: string;
  profileFirstName?: string;
  onTranscript?: (text: string, role: 'user' | 'assistant') => void;
  onStatusChange?: (status: VoiceChatStatus) => void;
  onError?: (error: string) => void;
}

// ── Constants ──────────────────────────────────────────────────────────

const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

// ── Hook ───────────────────────────────────────────────────────────────

export function useVoiceChat({
  profileId,
  profileFirstName,
  onTranscript,
  onStatusChange,
  onError,
}: VoiceChatOptions) {
  const [status, setStatus] = useState<VoiceChatStatus>('idle');
  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackQueueRef = useRef<Float32Array[]>([]);
  const isPlayingRef = useRef(false);

  const updateStatus = useCallback((s: VoiceChatStatus) => {
    setStatus(s);
    onStatusChange?.(s);
  }, [onStatusChange]);

  // ── Audio Playback ────────────────────────────────────────────────

  const playNextChunk = useCallback(() => {
    if (isPlayingRef.current || playbackQueueRef.current.length === 0) return;

    const ctx = audioContextRef.current;
    if (!ctx) return;

    isPlayingRef.current = true;
    const chunk = playbackQueueRef.current.shift()!;

    const buffer = ctx.createBuffer(1, chunk.length, OUTPUT_SAMPLE_RATE);
    buffer.getChannelData(0).set(chunk);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => {
      isPlayingRef.current = false;
      playNextChunk();
    };
    source.start();
  }, []);

  const enqueueAudio = useCallback((base64Data: string) => {
    const binaryString = atob(base64Data);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i]! / 32768;
    }

    playbackQueueRef.current.push(float32);
    playNextChunk();
  }, [playNextChunk]);

  // ── Start Voice Session ───────────────────────────────────────────

  const start = useCallback(async () => {
    if (status === 'active' || status === 'connecting') return;
    updateStatus('connecting');

    try {
      // 1. Get connection config from server
      const tokenRes = await fetch('/api/chat/voice-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId }),
      });

      if (!tokenRes.ok) {
        const err = await tokenRes.json().catch(() => ({ error: 'Failed to get config' }));
        throw new Error(err.error || 'Failed to get voice config');
      }

      const { wsUrl, apiKey, voiceName } = await tokenRes.json();

      // 2. Create AudioContext
      const audioContext = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
      audioContextRef.current = audioContext;

      // 3. Get microphone
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: INPUT_SAMPLE_RATE,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;

      // 4. Connect to LiteLLM WebSocket (OpenAI Realtime protocol)
      // Browser WebSocket doesn't support custom headers — pass api key as query param
      const separator = wsUrl.includes('?') ? '&' : '?';
      const wsUrlWithAuth = `${wsUrl}${separator}api_key=${encodeURIComponent(apiKey)}`;
      const ws = new WebSocket(wsUrlWithAuth);
      wsRef.current = ws;

      ws.onopen = () => {
        // Send session update with system prompt and voice config
        const systemPrompt = `You are a health records assistant for Halaty. Help ${profileFirstName || 'the user'} understand their health data. Respond in the same language they speak. Never provide medical advice.`;

        ws.send(JSON.stringify({
          type: 'session.update',
          session: {
            instructions: systemPrompt,
            modalities: ['text', 'audio'],
            voice: voiceName?.toLowerCase() || 'alloy',
            input_audio_format: 'pcm16',
            output_audio_format: 'pcm16',
            turn_detection: {
              type: 'server_vad',
              threshold: 0.5,
              prefix_padding_ms: 300,
              silence_duration_ms: 500,
            },
          },
        }));

        updateStatus('active');
        startMicStream(audioContext, stream, ws);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);

          // Audio response delta
          if (msg.type === 'response.audio.delta' && msg.delta) {
            enqueueAudio(msg.delta);
          }

          // Text transcript delta
          if (msg.type === 'response.audio_transcript.delta' && msg.delta) {
            onTranscript?.(msg.delta, 'assistant');
          }

          // Input transcript (what user said)
          if (msg.type === 'conversation.item.input_audio_transcription.completed' && msg.transcript) {
            onTranscript?.(msg.transcript, 'user');
          }

          // Error
          if (msg.type === 'error') {
            onError?.(msg.error?.message || 'Voice session error');
          }
        } catch {
          // Ignore parse errors
        }
      };

      ws.onerror = () => {
        updateStatus('error');
        onError?.('Voice connection error');
        cleanup();
      };

      ws.onclose = () => {
        updateStatus('idle');
        cleanup();
      };

    } catch (e) {
      updateStatus('error');
      onError?.(e instanceof Error ? e.message : 'Failed to start voice session');
      cleanup();
    }
  }, [status, profileId, profileFirstName, updateStatus, onTranscript, onError, enqueueAudio]);

  // ── Microphone Streaming ──────────────────────────────────────────

  function startMicStream(audioContext: AudioContext, stream: MediaStream, ws: WebSocket) {
    const source = audioContext.createMediaStreamSource(stream);
    const processor = audioContext.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    processor.onaudioprocess = (e) => {
      if (ws.readyState !== WebSocket.OPEN) return;

      const inputData = e.inputBuffer.getChannelData(0);
      const pcmData = resampleTo16k(inputData, audioContext.sampleRate);

      // Convert Float32 to Int16 PCM
      const int16 = new Int16Array(pcmData.length);
      for (let i = 0; i < pcmData.length; i++) {
        const s = Math.max(-1, Math.min(1, pcmData[i] ?? 0));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }

      // Base64 encode
      const uint8 = new Uint8Array(int16.buffer);
      let binary = '';
      for (let i = 0; i < uint8.length; i++) {
        binary += String.fromCharCode(uint8[i] ?? 0);
      }
      const base64 = btoa(binary);

      // Send as OpenAI Realtime audio buffer
      ws.send(JSON.stringify({
        type: 'input_audio_buffer.append',
        audio: base64,
      }));
    };

    source.connect(processor);
    processor.connect(audioContext.destination);
  }

  // ── Stop Voice Session ────────────────────────────────────────────

  const stop = useCallback(() => {
    cleanup();
    updateStatus('idle');
  }, [updateStatus]);

  function cleanup() {
    processorRef.current?.disconnect();
    processorRef.current = null;

    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;

    if (audioContextRef.current?.state !== 'closed') {
      audioContextRef.current?.close();
    }
    audioContextRef.current = null;

    wsRef.current?.close();
    wsRef.current = null;

    playbackQueueRef.current = [];
    isPlayingRef.current = false;
  }

  return {
    status,
    start,
    stop,
    isActive: status === 'active',
    isConnecting: status === 'connecting',
  };
}

// ── Utilities ──────────────────────────────────────────────────────────

function resampleTo16k(input: Float32Array, fromRate: number): Float32Array {
  if (fromRate === INPUT_SAMPLE_RATE) return input;

  const ratio = fromRate / INPUT_SAMPLE_RATE;
  const newLength = Math.round(input.length / ratio);
  const output = new Float32Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const current = input[idx] ?? 0;
    const next = input[idx + 1] ?? current;
    output[i] = current * (1 - frac) + next * frac;
  }

  return output;
}
