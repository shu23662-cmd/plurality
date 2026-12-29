import { CloudRain, Flame, Volume2, VolumeX, Wind, X } from 'lucide-react';
import { AMBIENT_PRESETS, AmbientMix } from '../lib/ambientAudio';

interface AmbientSoundPopoverProps {
  mix: AmbientMix;
  onChangeMix: (next: AmbientMix) => void;
  onClose: () => void;
}

export function AmbientSoundPopover({ mix, onChangeMix, onClose }: AmbientSoundPopoverProps) {
  const channels: {
    key: 'rain' | 'fireplace' | 'wind';
    label: string;
    icon: typeof CloudRain;
    hint: string;
  }[] = [
    { key: 'rain', label: 'Rain', icon: CloudRain, hint: 'Window patter' },
    { key: 'fireplace', label: 'Fireplace', icon: Flame, hint: 'Hearth & embers' },
    { key: 'wind', label: 'Wind', icon: Wind, hint: 'Evening breeze' },
  ];

  const isAnyActive = !mix.muted && (mix.rain > 0.01 || mix.fireplace > 0.01 || mix.wind > 0.01);

  return (
    <div className="m3-elevated fixed bottom-[164px] left-1/2 z-20 w-[min(390px,94vw)] -translate-x-1/2 rounded-[26px] p-4 md:bottom-[104px]">
      <div className="flex items-center justify-between border-b border-[var(--outline-subtle)] pb-2.5">
        <div className="flex items-center gap-2">
          {isAnyActive ? (
            <Volume2 className="h-4 w-4 text-[var(--accent-text)]" />
          ) : (
            <VolumeX className="h-4 w-4 text-[var(--text-muted)]" />
          )}
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Ambient Soundscapes
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeMix({ ...mix, muted: !mix.muted })}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mix.muted
                ? 'bg-[var(--surface-container)] text-[var(--text-secondary)]'
                : 'bg-[var(--accent)] text-[var(--accent-contrast)]'
            }`}
          >
            {mix.muted ? 'Muted' : 'Playing'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ambient mixer"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Independent channel faders */}
      <div className="mt-3 space-y-3">
        {channels.map(({ key, label, icon: Icon, hint }) => {
          const val = mix[key];
          return (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span className="font-medium text-[var(--text-primary)]">{label}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">· {hint}</span>
                </div>
                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  {Math.round(val * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={val}
                aria-label={`${label} volume`}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  onChangeMix({
                    ...mix,
                    [key]: v,
                    muted: v > 0.01 ? false : mix.muted,
                  });
                }}
                className="h-1.5 w-full cursor-pointer accent-[var(--accent)]"
              />
            </div>
          );
        })}
      </div>

      {/* One-tap mood presets */}
      <div className="mt-3.5 border-t border-[var(--outline-subtle)] pt-3">
        <div className="flex flex-wrap gap-1.5">
          {AMBIENT_PRESETS.map((preset) => {
            const active =
              preset.mix.muted === mix.muted &&
              Math.abs(preset.mix.rain - mix.rain) < 0.03 &&
              Math.abs(preset.mix.fireplace - mix.fireplace) < 0.03 &&
              Math.abs(preset.mix.wind - mix.wind) < 0.03;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChangeMix({ ...preset.mix })}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'bg-[var(--surface-container)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
        <p className="mt-2.5 text-[10px] text-[var(--text-muted)]">
          Generated live in your browser · Works 100% offline with zero downloads.
        </p>
      </div>
    </div>
  );
}
