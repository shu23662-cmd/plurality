import { useId } from 'react';

interface LunarMoonLogoProps {
  className?: string;
  size?: number;
}

export function LunarMoonLogo({ className = '', size = 28 }: LunarMoonLogoProps) {
  const gradId = useId();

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
        <linearGradient id={gradId} x1="18%" y1="10%" x2="82%" y2="92%">
          <stop offset="0%" stopColor="#FFFBF0" />
          <stop offset="48%" stopColor="#EDD9AC" />
          <stop offset="100%" stopColor="#C4A05C" />
        </linearGradient>
      </defs>
      <path
        d="M 68.58 12.17 A 48 48 0 1 0 103.54 87.92 A 42 42 0 0 1 68.58 12.17 Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}
