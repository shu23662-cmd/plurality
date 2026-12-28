import { BookOpen, Download, Landmark, Network, Palette, PenTool } from 'lucide-react';
import { LunarMoonLogo } from './LunarMoonLogo';

interface SignInScreenProps {
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
  onReplaySplash?: () => void;
  showInstallButton?: boolean;
  onOpenInstall?: () => void;
  onOpenAppearance?: () => void;
}

export function SignInScreen({
  onSignIn,
  loading,
  error,
  onReplaySplash,
  showInstallButton = false,
  onOpenInstall,
  onOpenAppearance,
}: SignInScreenProps) {
  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-y-auto bg-[var(--app-bg)] text-[var(--text-primary)]">
      {/* Subtle ambient glow using active theme accent */}
      <div
        className="pointer-events-none fixed inset-0 opacity-60"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 18%, color-mix(in srgb, var(--accent) 18%, transparent), transparent 46%), radial-gradient(circle at 82% 76%, color-mix(in srgb, var(--accent) 10%, transparent), transparent 48%)',
        }}
      />

      <header className="relative z-10 flex items-center justify-between gap-4 border-b border-[var(--outline-subtle)] px-6 py-4 md:px-12">
        <button
          type="button"
          onClick={onReplaySplash}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus:outline-none"
          title="Show moon screen"
        >
          <LunarMoonLogo size={26} withRing />
          <span className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Plurality
          </span>
        </button>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenAppearance && (
            <button
              type="button"
              onClick={onOpenAppearance}
              aria-label="Appearance settings"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text-secondary)] ring-1 ring-[var(--outline-subtle)] transition-colors hover:text-[var(--text-primary)]"
            >
              <Palette className="h-4 w-4" />
            </button>
          )}
          {showInstallButton && onOpenInstall && (
            <button
              type="button"
              onClick={onOpenInstall}
              className="hidden items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--outline-subtle)] transition-colors hover:bg-[var(--surface-container)] sm:flex whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Get App</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignIn}
            disabled={loading}
            className="rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loading ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-12 md:px-12">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold tracking-[0.14em] text-[var(--accent-text)]">
              Personal knowledge studio
            </p>
            <h1
              className="font-display mt-3 max-w-2xl text-5xl font-semibold leading-[1.06] tracking-tight text-[var(--text-primary)] sm:text-6xl lg:text-7xl"
              style={{ textWrap: 'balance' }}
            >
              Think in notes, strings, paper, and rooms.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
              Plurality weaves linked notes into an interactive Strings web, a physical 3D Diary
              with selectable pens and turning pages, and a classical multi-room Memory Palace —
              enriched with AI and synced across devices.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={loading}
                className="rounded-full bg-[var(--accent)] px-7 py-3.5 text-sm font-semibold text-[var(--accent-contrast)] shadow-sm transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {loading ? 'Connecting to vault...' : 'Continue with Google'}
              </button>
              <span className="text-xs text-[var(--text-secondary)]">
                Private cloud vault · Synced across devices
              </span>
            </div>

            {error && (
              <p className="mt-4 max-w-md rounded-2xl bg-[var(--danger-soft)] px-4 py-2.5 text-xs text-[var(--danger)]">
                {error}
              </p>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="m3-card space-y-2 rounded-[32px] p-4">
              {[
                {
                  icon: BookOpen,
                  title: 'Linked Notes & AI',
                  desc: 'Write clean prose with [[wiki-links]], instant backlinks, and inline AI assist.',
                },
                {
                  icon: Network,
                  title: 'Strings',
                  desc: 'A living web connecting notes, diary spreads, and mansion rooms.',
                },
                {
                  icon: PenTool,
                  title: '3D Diary',
                  desc: 'Four selectable pens, six inkwells, freehand drawing, typing, and turning pages.',
                },
                {
                  icon: Landmark,
                  title: 'Memory Palace',
                  desc: 'A four-room mansion where notes rest as sculpted 3D objects.',
                },
              ].map(({ icon: Icon, title, desc }) => (
                <div
                  key={title}
                  className="flex items-start gap-4 rounded-2xl bg-[var(--surface-container)] p-4"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    <Icon className="h-5 w-5" strokeWidth={1.7} />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-semibold leading-tight text-[var(--text-primary)]">
                      {title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 flex items-center justify-between border-t border-[var(--outline-subtle)] px-6 py-4 text-xs text-[var(--text-muted)] md:px-12">
        <span>Plurality</span>
        <span>Notes · Strings · Diary · Palace</span>
      </footer>
    </div>
  );
}
