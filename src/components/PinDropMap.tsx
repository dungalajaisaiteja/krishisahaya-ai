"use client";

import React, { useRef } from "react";
import { MapPin } from "lucide-react";

interface PinDropMapProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}

// Bounding box covering peninsular & northern India for lightweight zero-tile offline selection
const MIN_LAT = 8.0;
const MAX_LAT = 33.5;
const MIN_LNG = 68.0;
const MAX_LNG = 89.0;

const LANDMARKS = [
  { name: "Sontyam / Visakhapatnam", lat: 17.85, lng: 83.27 },
  { name: "Guntur", lat: 16.24, lng: 80.64 },
  { name: "Warangal", lat: 18.2, lng: 79.7 },
  { name: "Nashik", lat: 20.08, lng: 74.1 },
  { name: "Ludhiana", lat: 30.71, lng: 76.22 },
  { name: "Thanjavur", lat: 10.96, lng: 79.38 },
];

function toSvgCoords(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - MIN_LNG) / (MAX_LNG - MIN_LNG)) * 280 + 20;
  const y = ((MAX_LAT - lat) / (MAX_LAT - MIN_LAT)) * 200 + 16;
  return {
    x: Math.max(12, Math.min(308, x)),
    y: Math.max(12, Math.min(220, y)),
  };
}

export function PinDropMap({ lat, lng, onChange }: PinDropMapProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pin = toSvgCoords(lat, lng);

  function handlePointerSelect(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * 320;
    const relY = ((clientY - rect.top) / rect.height) * 232;
    const clampedX = Math.max(20, Math.min(300, relX));
    const clampedY = Math.max(16, Math.min(216, relY));
    const nextLng = MIN_LNG + ((clampedX - 20) / 280) * (MAX_LNG - MIN_LNG);
    const nextLat = MAX_LAT - ((clampedY - 16) / 200) * (MAX_LAT - MIN_LAT);
    onChange(Number(nextLat.toFixed(4)), Number(nextLng.toFixed(4)));
  }

  return (
    <div className="rounded-xl border border-canvas-border bg-canopy-50/40 p-3">
      <div className="mb-2 flex items-center justify-between gap-2 text-xs text-soil-secondary">
        <span className="inline-flex items-center gap-1 font-medium text-canopy-800">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          Offline Pin-Drop Coordinate Picker
        </span>
        <span className="font-mono text-[11px] text-soil-muted">
          {lat.toFixed(4)}°N, {lng.toFixed(4)}°E
        </span>
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 320 232"
        role="img"
        aria-label="Interactive offline coordinate selector map of India. Click to drop a field pin."
        tabIndex={0}
        onClick={(e) => handlePointerSelect(e.clientX, e.clientY)}
        onKeyDown={(e) => {
          const step = 0.25;
          if (e.key === "ArrowUp") { e.preventDefault(); onChange(Number((lat + step).toFixed(4)), lng); }
          if (e.key === "ArrowDown") { e.preventDefault(); onChange(Number((lat - step).toFixed(4)), lng); }
          if (e.key === "ArrowRight") { e.preventDefault(); onChange(lat, Number((lng + step).toFixed(4))); }
          if (e.key === "ArrowLeft") { e.preventDefault(); onChange(lat, Number((lng - step).toFixed(4))); }
        }}
        className="h-44 w-full cursor-crosshair rounded-lg border border-canopy-200 bg-gradient-to-b from-[#e8f2ec] to-[#dcebe3]"
      >
        {/* Subtle lat/lng grid lines */}
        {[40, 80, 120, 160, 200].map((y) => (
          <line key={`h-${y}`} x1={0} y1={y} x2={320} y2={y} stroke="#c1d8cb" strokeDasharray="3 4" />
        ))}
        {[64, 128, 192, 256].map((x) => (
          <line key={`v-${x}`} x1={x} y1={0} x2={x} y2={232} stroke="#c1d8cb" strokeDasharray="3 4" />
        ))}

        {/* Stylized India agricultural outline polygon (zero external tile requests) */}
        <path
          d="M128 24 L156 34 L178 62 L212 88 L266 96 L284 114 L250 132 L214 142 L182 178 L162 212 L144 218 L128 190 L108 148 L92 126 L68 112 L74 90 L104 70 L114 42 Z"
          fill="#ffffff"
          fillOpacity="0.82"
          stroke="#4b9172"
          strokeWidth="1.6"
        />

        {/* Reference agricultural hubs */}
        {LANDMARKS.map((lm) => {
          const p = toSvgCoords(lm.lat, lm.lng);
          return (
            <g key={lm.name}>
              <circle cx={p.x} cy={p.y} r={3} fill="#2e7356" fillOpacity="0.7" />
              <text x={p.x + 5} y={p.y + 3} fontSize="7.5" fill="#194735" className="select-none">
                {lm.name.split(" / ")[0]}
              </text>
            </g>
          );
        })}

        {/* Active field pin */}
        <g transform={`translate(${pin.x}, ${pin.y})`}>
          <circle r={11} fill="#d97706" fillOpacity="0.24" />
          <circle r={5.5} fill="#b45309" stroke="#ffffff" strokeWidth="2" />
        </g>
      </svg>

      <p className="mt-1.5 text-[11px] text-soil-muted">
        Click anywhere on the grid (or use arrow keys when focused) to move the field pin without loading map tiles.
      </p>
    </div>
  );
}
