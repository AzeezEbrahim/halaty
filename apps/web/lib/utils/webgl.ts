/**
 * Detect whether the current browser/device can actually create a WebGL
 * context. Used to avoid mounting react-three-fiber <Canvas> components on
 * devices where WebGL is unavailable/blocklisted — mounting there throws
 * "Error creating WebGL context", which we'd rather prevent than catch.
 *
 * Returns false during SSR (no document).
 */
export function isWebGLAvailable(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    if (!gl) return false;
    // Release the probe context immediately so we don't consume one of the
    // browser's limited live WebGL contexts.
    const lose = (gl as WebGLRenderingContext)
      .getExtension?.("WEBGL_lose_context");
    lose?.loseContext?.();
    return true;
  } catch {
    return false;
  }
}
