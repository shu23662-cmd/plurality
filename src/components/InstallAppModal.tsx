import { useState } from 'react';
import { Check, Download, Laptop, Smartphone, X } from 'lucide-react';
import { ClientPlatform } from '../hooks/usePWAInstall';
import { LunarMoonLogo } from './LunarMoonLogo';

interface InstallAppModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  detectedPlatform: ClientPlatform;
  onInstall: () => Promise<boolean>;
}

type TabId = 'windows' | 'macos' | 'android';

export function InstallAppModal({
  open,
  onClose,
  isInstallable,
  isInstalled,
  detectedPlatform,
  onInstall,
}: InstallAppModalProps) {
  const initialTab: TabId =
    detectedPlatform === 'macos' || detectedPlatform === 'ios'
      ? 'macos'
      : detectedPlatform === 'android'
        ? 'android'
        : 'windows';
  const [tab, setTab] = useState<TabId>(initialTab);
  const [installing, setInstalling] = useState(false);

  if (!open) return null;

  const handleDirectInstall = async () => {
    setInstalling(true);
    try {
      const ok = await onInstall();
      if (ok) onClose();
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Install Plurality"
    >
      <div
        className="m3-elevated w-full max-w-lg rounded-t-[28px] p-6 text-[var(--text-primary)] sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4">
          <div className="flex items-center gap-3">
            <LunarMoonLogo size={36} withRing />
            <div>
              <h2 className="font-display text-2xl font-semibold leading-tight text-[var(--text-primary)]">
                Install Plurality
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Standalone app for Windows, macOS &amp; Android
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container)] text-[var(--text-secondary)] hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isInstalled ? (
          <div className="flex items-center gap-2.5 rounded-2xl bg-[var(--accent-soft)] px-4 py-3 text-xs font-medium text-[var(--accent-text)]">
            <Check className="h-4 w-4 shrink-0" />
            <span>Plurality is already installed on this device.</span>
          </div>
        ) : isInstallable ? (
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-[var(--accent-soft)] px-4 py-3">
            <div className="text-xs font-medium text-[var(--text-primary)]">
              One-click install is ready for this browser.
            </div>
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleDirectInstall()}
              className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{installing ? 'Installing...' : 'Install Now'}</span>
            </button>
          </div>
        ) : null}

        <div className="mt-4 flex items-center gap-1 rounded-full bg-[var(--surface-container)] p-1">
          {[
            { id: 'windows' as TabId, label: 'Windows', icon: Laptop },
            { id: 'macos' as TabId, label: 'macOS', icon: Laptop },
            { id: 'android' as TabId, label: 'Android', icon: Smartphone },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium transition-all whitespace-nowrap ${
                tab === id
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-2xl bg-[var(--surface-container)] p-4 text-sm leading-relaxed text-[var(--text-secondary)]">
          {tab === 'windows' && (
            <ol className="list-decimal space-y-2 pl-5 text-xs">
              <li>
                Open Plurality in <span className="font-semibold text-[var(--text-primary)]">Microsoft Edge</span> or{' '}
                <span className="font-semibold text-[var(--text-primary)]">Google Chrome</span>.
              </li>
              <li>
                Click the <span className="font-semibold text-[var(--text-primary)]">Install Plurality</span> icon in the address bar (or use Install Now above).
              </li>
              <li>
                Confirm Install to pin Plurality to your Start Menu and taskbar.
              </li>
            </ol>
          )}
          {tab === 'macos' && (
            <ol className="list-decimal space-y-2 pl-5 text-xs">
              <li>
                In <span className="font-semibold text-[var(--text-primary)]">Safari</span> on macOS Sonoma or later, choose{' '}
                <span className="font-semibold text-[var(--text-primary)]">File → Add to Dock</span>.
              </li>
              <li>
                In <span className="font-semibold text-[var(--text-primary)]">Chrome</span>,{' '}
                <span className="font-semibold text-[var(--text-primary)]">Edge</span>, or{' '}
                <span className="font-semibold text-[var(--text-primary)]">Arc</span>, click the install icon in the address bar.
              </li>
              <li>Launch Plurality anytime from your Dock with the moon icon.</li>
            </ol>
          )}
          {tab === 'android' && (
            <ol className="list-decimal space-y-2 pl-5 text-xs">
              <li>
                Open Plurality in <span className="font-semibold text-[var(--text-primary)]">Chrome</span> or{' '}
                <span className="font-semibold text-[var(--text-primary)]">Samsung Internet</span>.
              </li>
              <li>
                Tap <span className="font-semibold text-[var(--text-primary)]">Install Now</span> above, or open the browser menu (⋮) and choose{' '}
                <span className="font-semibold text-[var(--text-primary)]">Install app</span>.
              </li>
              <li>Launches full-screen with offline shell caching and the moon icon.</li>
            </ol>
          )}
        </div>

        <p className="mt-4 text-[11px] text-[var(--text-muted)]">
          Includes offline shell caching and automatic updates when online. Cloud notes and 3D progress sync whenever you are signed in.
        </p>
      </div>
    </div>
  );
}
