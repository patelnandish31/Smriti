import React from 'react';

/* Shared petal geometry — teardrop paths pointing outward from center.
   Rendered twice per bloom: a deep back layer rotated 30° off the light
   front layer, so its tips peek between the front petals like a real
   double forget-me-not. */
const BACK_PETAL = 'M 0 -11 C -7 -15, -8.5 -23, -4 -27.5 Q 0 -31, 4 -27.5 C 8.5 -23, 7 -15, 0 -11 Z';
const FRONT_PETAL = 'M 0 -10 C -7.5 -13, -9 -19.5, -5 -24 Q 0 -27.5, 5 -24 C 9 -19.5, 7.5 -13, 0 -10 Z';
const ANGLES = [0, 60, 120, 180, 240, 300];

/**
 * Smriti brand mark — a double-petal forget-me-not.
 * Light-blue front petals over a deeper blue back layer, warm-white heart
 * ringed in deep blue with fine stamen dots. Same geometry ships as
 * /favicon.svg and the extension icons.
 */
export const FlowerMark: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    style={{ display: 'block', flexShrink: 0 }}
  >
    <g transform="translate(32 32)">
      {/* back layer — deeper blue, offset 30° */}
      <g fill="#4a90d9" opacity="0.92">
        {ANGLES.map((a) => (
          <path key={a} d={BACK_PETAL} transform={`rotate(${a + 30})`} />
        ))}
      </g>
      {/* front layer — light blue */}
      <g fill="#85c1fc">
        {ANGLES.map((a) => (
          <path key={a} d={FRONT_PETAL} transform={`rotate(${a})`} />
        ))}
      </g>
      {/* heart — warm white, deep-blue ring, stamen dots */}
      <circle r="8.2" fill="#fffcf2" stroke="#3d7dc4" strokeWidth="2.6" />
      {ANGLES.map((a) => (
        <circle
          key={`s${a}`}
          cx="0"
          cy="-4.9"
          r="1.5"
          fill="#3d7dc4"
          opacity="0.55"
          transform={`rotate(${a + 30})`}
        />
      ))}
      <circle r="1.3" fill="#3d7dc4" opacity="0.45" />
    </g>
  </svg>
);
