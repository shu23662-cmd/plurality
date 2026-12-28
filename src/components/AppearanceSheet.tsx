import { Check, Download, Monitor, Moon, Sun, X } from 'lucide-react';
import {
  AppearanceMode,
  COLOR_THEMES,
  FONT_PRESETS,
  FontPresetId,
  usePreferences,
} from '../lib/preferences';

interface AppearanceSheetProps {
  open: boolean;
  onClose: () => void;
  showInstallAction?: boolean;
  onOpenInstall?: () => void;
}

const FONT_PREVIEW_FAMILY: Record<FontPresetId, string> = {
  editorial: '"Cormorant Garamond", Georgia, serif',
  modern: '"Plus Jakarta Sans", system-ui, sans-serif',
  rounded: '"Outfit", system-ui, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, monospace',
};

export function AppearanceSheet({
  open,
  onClose,
  showInstallAction,
  onOpenInstall,
}: AppearanceSheetProps) {
  const { appearance, resolvedDark, theme, font, setAppearance, setTheme, setFont } =
    usePreferences();

  if (!open) return null;

  const modes: { id: AppearanceMode; label: string; icon: typeof Moon }[] = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Appearance settings"
    >
      <div
        className="m3-elevated flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* One UI 9 style grabber on mobile */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-[var(--surface-outline)]" />
        </div>

        {/* Calm airy header */}
        <div className="flex items-start justify-between px-6 pt-5 pb-3">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Appearance
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Theme, mode &amp; typography saved on this device
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close appearance settings"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 pb-6">
          {/* Dark / Light / System Segmented Control */}
          <section>
            <div className="mb-2.5 text-xs font-semibold text-[var(--text-secondary)]">
              Color mode
            </div>
            <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[var(--surface-container)] p-1">
              {modes.map((m) => {
                const Icon = m.icon;
                const active = appearance === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAppearance(m.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Changeable Color Themes */}
          <section>
            <div className="mb-2.5 text-xs font-semibold text-[var(--text-secondary)]">
              Accent theme
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {COLOR_THEMES.map((item) => {
                const active = theme === item.id;
                const swatch = resolvedDark ? item.swatchDark : item.swatchLight;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTheme(item.id)}
                    className={`flex items-center justify-between rounded-2xl px-3.5 py-3 text-left transition-all ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] ring-1 ring-[var(--accent)]'
                        : 'bg-[var(--surface-container)] text-[var(--text-secondary)] hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/15"
                        style={{ backgroundColor: swatch }}
                      />
                      <span className="text-xs font-semibold whitespace-nowrap">{item.name}</span>
                    </span>
                    {active && <Check className="h-4 w-4 text-[var(--accent-text)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Changeable Fonts */}
          <section>
            <div className="mb-2.5 text-xs font-semibold text-[var(--text-secondary)]">
              Font style
            </div>
            <div className="grid grid-cols-2 gap-2">
              {FONT_PRESETS.map((preset) => {
                const active = font === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setFont(preset.id)}
                    className={`flex flex-col items-start gap-1 rounded-2xl p-3.5 text-left transition-all ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] ring-1 ring-[var(--accent)]'
                        : 'bg-[var(--surface-container)] text-[var(--text-secondary)] hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="text-xl font-semibold leading-tight text-[var(--text-primary)]"
                      style={{ fontFamily: FONT_PREVIEW_FAMILY[preset.id] }}
                    >
                      Aa Bb
                    </span>
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {preset.name}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">{preset.sample}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Install Shortcut */}
          {showInstallAction && onOpenInstall && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenInstall();
              }}
              className="flex w-full items-center justify-between rounded-2xl bg-[var(--surface-container)] px-4 py-3 text-left transition-colors hover:bg-[var(--surface-high)]"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <Download className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-xs font-semibold text-[var(--text-primary)]">
                    Install Plurality App
                  </span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    Windows, macOS &amp; Android
                  </span>
                </span>
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
