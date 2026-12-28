import { useState } from 'react';
import { LunarMoonLogo } from './LunarMoonLogo';
import { usePreferences } from '../lib/preferences';

interface LunarSplashProps {
  /** Whether the user is already authenticated */
  isSignedIn: boolean;
  /** Called after the moon fade-out completes when the user taps the moon */
  onComplete: () => void;
  /** Optional status label while auth initializes */
  loading?: boolean;
}

export function LunarSplash({ isSignedIn, onComplete, loading = false }: LunarSplashProps) {
  const { resolvedDark } = usePreferences();
  const [exiting, setExiting] = useState(false);

  const handleMoonTap = () => {
    if (loading || exiting) return;
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 620);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[var(--app-bg)] transition-opacity duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Liquid glass ambient refraction backdrop (zero GPU blur cost) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="liquid-orb-one absolute top-[14%] left-[18%] h-[520px] w-[520px] rounded-full opacity-75 will-change-transform"
          style={{
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--accent) 26%, transparent) 0%, color-mix(in srgb, var(--accent) 8%, transparent) 42%, transparent 72%)',
          }}
        />
        <div
          className="liquid-orb-two absolute right-[14%] bottom-[10%] h-[560px] w-[560px] rounded-full opacity-70 will-change-transform"
          style={{
            background: resolvedDark
              ? 'radial-gradient(circle, rgba(132,158,196,0.22) 0%, rgba(132,158,196,0.06) 44%, transparent 74%)'
              : 'radial-gradient(circle, rgba(148,168,214,0.26) 0%, rgba(148,168,214,0.08) 44%, transparent 74%)',
          }}
        />
      </div>

      {/* Interactive Liquid Glass Moon Medallion */}
      <button
        type="button"
        onClick={handleMoonTap}
        disabled={loading}
        aria-label={
          isSignedIn ? 'Enter Plurality' : 'Tap the moon to continue to sign in'
        }
        className={`group relative flex h-64 w-64 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-transform duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:h-72 sm:w-72 ${
          exiting ? 'scale-110 opacity-0' : 'scale-100 hover:scale-[1.03]'
        } ${loading ? 'cursor-wait' : 'cursor-pointer'}`}
      >
        <span
          className="lunar-glow-drift pointer-events-none absolute top-1/2 left-1/2 h-72 w-72 rounded-full will-change-transform"
          style={{
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--accent) 34%, transparent) 0%, color-mix(in srgb, var(--accent) 12%, transparent) 44%, transparent 72%)',
          }}
        />

        {/* Frosted liquid glass circular disc */}
        <span
          className="pointer-events-none absolute inset-4 rounded-full border transition-all duration-500"
          style={{
            borderColor: resolvedDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.72)',
            background: resolvedDark
              ? 'linear-gradient(145deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.025) 45%, rgba(201,164,92,0.06) 100%)'
              : 'linear-gradient(145deg, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0.45) 55%, color-mix(in srgb, var(--accent) 12%, transparent) 100%)',
            backdropFilter: 'blur(14px) saturate(130%)',
            WebkitBackdropFilter: 'blur(14px) saturate(130%)',
            boxShadow: resolvedDark
              ? 'inset 0 1px 1px rgba(255,255,255,0.28), inset 0 -10px 26px rgba(0,0,0,0.45), 0 28px 64px rgba(0,0,0,0.65)'
              : 'inset 0 1px 2px rgba(255,255,255,0.95), inset 0 -10px 24px rgba(20,24,38,0.08), 0 24px 56px rgba(20,24,38,0.16)',
          }}
        />

        <span
          className="pointer-events-none absolute top-7 left-1/2 h-16 w-40 -translate-x-1/2 rounded-full opacity-55"
          style={{
            background: 'radial-gradient(ellipse at 50% 0%, rgba(255,255,255,0.42), transparent 72%)',
          }}
        />

        <svg
          viewBox="0 0 220 220"
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="splash-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={resolvedDark ? '#FAF4E6' : '#15171E'} stopOpacity="0.85" />
              <stop offset="50%" stopColor={resolvedDark ? '#C9A45C' : '#6A5B3A'} stopOpacity="0.55" />
              <stop offset="100%" stopColor={resolvedDark ? '#C9A45C' : '#6A5B3A'} stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <circle
            cx="110"
            cy="110"
            r="98"
            fill="none"
            stroke="url(#splash-ring-grad)"
            strokeWidth="1.25"
            className="lunar-ring-draw"
          />
        </svg>

        <div
          className="lunar-circle-in relative z-10 flex items-center justify-center"
          style={{
            filter: resolvedDark
              ? 'drop-shadow(0 0 22px rgba(223,191,122,0.46))'
              : 'drop-shadow(0 8px 20px rgba(20,24,38,0.22))',
          }}
        >
          <LunarMoonLogo size={118} />
        </div>
      </button>

      <div
        className={`relative z-10 mt-6 text-center transition-all duration-500 ${
          exiting ? 'translate-y-2 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        <h1 className="font-display text-4xl font-semibold tracking-[0.06em] text-[var(--text-primary)]">
          Plurality
        </h1>
        <p className="mt-2.5 text-xs tracking-[0.12em] text-[var(--text-secondary)]">
          {loading
            ? 'Preparing your studio...'
            : isSignedIn
              ? 'Tap the moon to enter'
              : 'Tap the moon to sign in'}
        </p>
      </div>
    </div>
  );
}
