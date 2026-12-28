interface LunarMoonLogoProps {
  className?: string;
  size?: number;
  withRing?: boolean;
}

export function LunarMoonLogo({ className = '', size = 28, withRing = false }: LunarMoonLogoProps) {
  const uid = `${size}-${withRing ? 'r' : 'p'}`;
  const moonGradId = `moon-sphere-${uid}`;
  const haloGradId = `moon-halo-${uid}`;
  const ringGradId = `moon-ring-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
          <stop offset="55%" stopColor="#EBD8A8" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#EBD8A8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={moonGradId} cx="42%" cy="38%" r="60%">
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="48%" stopColor="#F1E6CE" />
          <stop offset="82%" stopColor="#D4C29F" />
          <stop offset="100%" stopColor="#A89572" />
        </radialGradient>
        <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FAF4E6" stopOpacity="0.7" />
          <stop offset="50%" stopColor="#C9A45C" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.08" />
        </linearGradient>
        <clipPath id={`moon-clip-${uid}`}>
          <circle cx="60" cy="60" r="37" />
        </clipPath>
      </defs>

      {/* Soft outer moon glow halo */}
      <circle cx="60" cy="60" r="54" fill={`url(#${haloGradId})`} />

      {withRing && (
        <circle
          cx="60"
          cy="60"
          r="50"
          stroke={`url(#${ringGradId})`}
          strokeWidth="1.2"
        />
      )}

      {/* Full luminous moon disc */}
      <circle cx="60" cy="60" r="37" fill={`url(#${moonGradId})`} />

      {/* Subtle stylized lunar maria & craters */}
      <g clipPath={`url(#moon-clip-${uid})`} opacity="0.24" fill="#7D6B4F">
        <ellipse cx="47" cy="48" rx="12" ry="9" transform="rotate(-18 47 48)" />
        <ellipse cx="66" cy="44" rx="8" ry="6" transform="rotate(12 66 44)" />
        <ellipse cx="52" cy="66" rx="9" ry="7" transform="rotate(10 52 66)" />
        <circle cx="74" cy="63" r="6.5" />
        <circle cx="63" cy="79" r="5" />
        <circle cx="38" cy="61" r="4" />
        <circle cx="58" cy="34" r="3.5" />
      </g>

      {/* Delicate sunlit rim highlight */}
      <circle
        cx="60"
        cy="60"
        r="37"
        stroke="#FFFDF5"
        strokeOpacity="0.65"
        strokeWidth="1.15"
      />
    </svg>
  );
}
