import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CloudRain,
  CornerDownLeft,
  Landmark,
  Library,
  Network,
  Palette,
  PenTool,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { DiaryPage, LibraryBook, NoteItem, RoomId, WorkspaceMode } from '../types/plurality';
import { PALACE_ROOMS } from '../lib/constants';
import { AMBIENT_PRESETS, AmbientMix } from '../lib/ambientAudio';

interface CommandItem {
  id: string;
  section: string;
  title: string;
  subtitle: string;
  icon: typeof BookOpen;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  notes: NoteItem[];
  diaryPages: DiaryPage[];
  books?: LibraryBook[];
  onJumpToMode: (
    mode: WorkspaceMode,
    context?: { noteId?: string; pageId?: string; roomId?: RoomId },
  ) => void;
  onCreateNote: () => void;
  onCreateSpread: () => void;
  onOpenAppearance: () => void;
  onOpenAI: () => void;
  onApplyAmbientMix: (mix: AmbientMix, label: string) => void;
}

export function CommandPalette({
  open,
  onClose,
  notes,
  diaryPages,
  books = [],
  onJumpToMode,
  onCreateNote,
  onCreateSpread,
  onOpenAppearance,
  onOpenAI,
  onApplyAmbientMix,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: 'act_new_note',
        section: 'Actions',
        title: 'New Note',
        subtitle: 'Create a linked note in your vault',
        icon: Plus,
        onSelect: () => onCreateNote(),
      },
      {
        id: 'act_new_spread',
        section: 'Actions',
        title: 'New Diary Spread',
        subtitle: 'Open a fresh two-page spread in 3D Diary',
        icon: PenTool,
        onSelect: () => onCreateSpread(),
      },
      {
        id: 'act_ai',
        section: 'Actions',
        title: 'Ask Your Vault AI',
        subtitle: 'Search ideas and synthesize connections',
        icon: Sparkles,
        onSelect: () => onOpenAI(),
      },
      {
        id: 'act_appearance',
        section: 'Actions',
        title: 'Appearance & Themes',
        subtitle: 'Switch colors, fonts, and light/dark mode',
        icon: Palette,
        onSelect: () => onOpenAppearance(),
      },
      {
        id: 'nav_strings',
        section: 'Workspaces',
        title: 'Strings Graph',
        subtitle: 'Explore linked notes, spreads, and rooms',
        icon: Network,
        onSelect: () => onJumpToMode('strings'),
      },
      {
        id: 'nav_diary',
        section: 'Workspaces',
        title: '3D Diary Studio',
        subtitle: 'Write, highlight, tape, and customize your journal',
        icon: PenTool,
        onSelect: () => onJumpToMode('diary'),
      },
      {
        id: 'nav_library',
        section: 'Workspaces',
        title: 'Grand 3D Library',
        subtitle: 'Browse notes, diary volumes, and authored books',
        icon: Library,
        onSelect: () => onJumpToMode('library'),
      },
    ];

    AMBIENT_PRESETS.forEach((p) => {
      list.push({
        id: `sound_${p.id}`,
        section: 'Ambient Sound',
        title: p.name,
        subtitle: p.mix.muted
          ? 'Silence all ambient soundscapes'
          : `Rain ${Math.round(p.mix.rain * 100)}% · Hearth ${Math.round(p.mix.fireplace * 100)}% · Wind ${Math.round(p.mix.wind * 100)}%`,
        icon: CloudRain,
        onSelect: () => onApplyAmbientMix({ ...p.mix }, p.name),
      });
    });

    PALACE_ROOMS.forEach((room) => {
      list.push({
        id: `room_${room.id}`,
        section: 'Memory Palace',
        title: room.name,
        subtitle: room.subtitle,
        icon: Landmark,
        onSelect: () => onJumpToMode('palace', { roomId: room.id }),
      });
    });

    diaryPages.forEach((page) => {
      list.push({
        id: `page_${page.id}`,
        section: 'Diary Spreads',
        title: page.title || `Spread ${page.pageNumber}`,
        subtitle: `Spread ${page.pageNumber} · ${page.dateLabel || 'Undated'}`,
        icon: PenTool,
        onSelect: () => onJumpToMode('diary', { pageId: page.id }),
      });
    });

    books.forEach((book) => {
      list.push({
        id: `book_${book.id}`,
        section: 'Library Books',
        title: book.title,
        subtitle: `${book.shelf} · ${book.chapterCount} chapter${book.chapterCount === 1 ? '' : 's'}`,
        icon: Library,
        onSelect: () => onJumpToMode('library'),
      });
    });

    notes.forEach((note) => {
      list.push({
        id: `note_${note.id}`,
        section: 'Notes',
        title: note.title,
        subtitle: `${note.folder}${note.tags.length > 0 ? ` · ${note.tags.slice(0, 3).join(', ')}` : ''}`,
        icon: BookOpen,
        onSelect: () => onJumpToMode('notes', { noteId: note.id }),
      });
    });

    return list;
  }, [notes, diaryPages, books, onJumpToMode, onCreateNote, onCreateSpread, onOpenAppearance, onOpenAI, onApplyAmbientMix]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 22);
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.section.toLowerCase().includes(q),
      )
      .slice(0, 28);
  }, [items, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const runItem = (item: CommandItem | undefined) => {
    if (!item) return;
    onClose();
    item.onSelect();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search and command palette"
      onClick={onClose}
    >
      <div
        className="m3-elevated flex w-full max-w-xl flex-col overflow-hidden rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-[var(--outline-subtle)] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                runItem(filtered[activeIdx]);
              }
            }}
            placeholder="Jump to notes, spreads, rooms, or soundscapes..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[54vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
              No matching notes, spreads, or commands found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => runItem(item)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-colors ${
                    active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--surface-container)]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {item.section} · {item.subtitle}
                    </div>
                  </div>
                  {active && (
                    <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Quiet keyboard footer */}
        <div className="flex items-center justify-between border-t border-[var(--outline-subtle)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
          <span>Use ↑ ↓ to navigate · Enter to open</span>
          <span className="font-mono-tabular">Esc</span>
        </div>
      </div>
    </div>
  );
}
