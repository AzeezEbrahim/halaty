"use client"

import createGlobe from "cobe"
import { useEffect, useRef } from "react"

export function CobeGlobe({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let phi = 0

    if (!canvasRef.current) {
      return
    }

    const globe = createGlobe(canvasRef.current, {
      devicePixelRatio: 2,
      width: 600 * 2,
      height: 600 * 2,
      phi: 0.4,
      theta: 0.3,
      dark: 1,
      diffuse: 1.2,
      mapSamples: 16_000,
      mapBrightness: 6,
      baseColor: [0.3, 0.3, 0.3],
      markerColor: [0.1, 0.8, 1],
      glowColor: [1, 1, 1],
      markers: [
        { location: [24.7136, 46.6753], size: 0.08 },
        { location: [25.2048, 55.2708], size: 0.06 },
        { location: [30.0444, 31.2357], size: 0.06 },
        { location: [51.5074, -0.1278], size: 0.04 },
        { location: [40.7128, -74.006], size: 0.04 },
      ],
      onRender: (state) => {
        state.phi = phi
        phi += 0.005
      },
    })

    return () => {
      globe.destroy()
    }
  }, [])

  return (
    <canvas
      className={className}
      ref={canvasRef}
      style={{ width: 600, height: 600, maxWidth: "100%", aspectRatio: 1 }}
    />
  )
}
