import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookMarked,
  FolderOpen,
  Landmark,
  Link2,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { DiaryPage, NoteItem, PalaceObject, RoomId, WorkspaceMode } from '../types/plurality';
import { ROOM_BY_ID } from '../lib/constants';
import { extractWikiLinkTitles, sanitizeTags } from '../lib/vaultService';
import { runNoteAssist, SuggestedLinksResponse, suggestNoteLinks } from '../lib/aiClient';

interface NotesViewProps {
  notes: NoteItem[];
  diaryPages: DiaryPage[];
  palaceObjects: PalaceObject[];
  selectedNoteId: string | null;
  onSelectNote: (id: string) => void;
  onCreateNote: (title?: string, folder?: string) => Promise<void>;
  onSaveNote: (
    id: string,
    patch: { title: string; content: string; folder: string; tags: string[] },
  ) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onJumpToMode: (
    mode: WorkspaceMode,
    context?: { pageId?: string; roomId?: RoomId; objectId?: string },
  ) => void;
  onLinkOrCreateTitle: (title: string) => Promise<void>;
  onSeedStarter?: () => Promise<void>;
  seeding?: boolean;
  savingState: 'idle' | 'saving' | 'saved' | 'error';
}

type AIResultState =
  | { kind: 'text'; label: string; text: string }
  | { kind: 'links'; data: SuggestedLinksResponse }
  | { kind: 'error'; message: string };

export function NotesView({
  notes,
  diaryPages,
  palaceObjects,
  selectedNoteId,
  onSelectNote,
  onCreateNote,
  onSaveNote,
  onDeleteNote,
  onJumpToMode,
  onLinkOrCreateTitle,
  onSeedStarter,
  seeding,
  savingState,
}: NotesViewProps) {
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('All');
  const [titleDraft, setTitleDraft] = useState('');
  const [contentDraft, setContentDraft] = useState('');
  const [folderDraft, setFolderDraft] = useState('Inbox');
  const [tagInput, setTagInput] = useState('');
  const [tagsDraft, setTagsDraft] = useState<string[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [mobileShowList, setMobileShowList] = useState(false);

  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AIResultState | null>(null);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) || notes[0] || null,
    [notes, selectedNoteId],
  );

  const loadedIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedNote) {
      loadedIdRef.current = null;
      return;
    }
    if (loadedIdRef.current !== selectedNote.id) {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      loadedIdRef.current = selectedNote.id;
      dirtyRef.current = false;
      setTitleDraft(selectedNote.title);
      setContentDraft(selectedNote.content);
      setFolderDraft(selectedNote.folder || 'Inbox');
      setTagsDraft(selectedNote.tags || []);
      setAiResult(null);
    }
  }, [selectedNote]);

  const scheduleSave = (
    noteId: string,
    patch: { title: string; content: string; folder: string; tags: string[] },
  ) => {
    dirtyRef.current = true;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (!dirtyRef.current) return;
      dirtyRef.current = false;
      void onSaveNote(noteId, patch);
    }, 1100);
  };

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const folders = useMemo(() => {
    const set = new Set<string>(['All']);
    notes.forEach((n) => set.add(n.folder || 'Inbox'));
    return Array.from(set);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (folderFilter !== 'All' && (n.folder || 'Inbox') !== folderFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [notes, search, folderFilter]);

  const wikiLinkTitles = useMemo(() => extractWikiLinkTitles(contentDraft), [contentDraft]);

  const outgoingNotes = useMemo(() => {
    if (!selectedNote) return [];
    const byId = new Set(selectedNote.linkedNoteIds);
    const byTitle = new Set(wikiLinkTitles.map((t) => t.toLowerCase()));
    return notes.filter(
      (n) => n.id !== selectedNote.id && (byId.has(n.id) || byTitle.has(n.title.toLowerCase())),
    );
  }, [notes, selectedNote, wikiLinkTitles]);

  const incomingNotes = useMemo(() => {
    if (!selectedNote) return [];
    const lowerTitle = selectedNote.title.toLowerCase();
    return notes.filter(
      (n) =>
        n.id !== selectedNote.id &&
        (n.linkedNoteIds.includes(selectedNote.id) ||
          extractWikiLinkTitles(n.content).some((t) => t.toLowerCase() === lowerTitle)),
    );
  }, [notes, selectedNote]);

  const connectedDiaryPages = useMemo(() => {
    if (!selectedNote) return [];
    const lowerTitle = selectedNote.title.toLowerCase();
    return diaryPages.filter(
      (p) =>
        p.linkedNoteIds.includes(selectedNote.id) ||
        extractWikiLinkTitles(`${p.leftText}\n${p.rightText}`).some(
          (t) => t.toLowerCase() === lowerTitle,
        ),
    );
  }, [diaryPages, selectedNote]);

  const placedRelics = useMemo(() => {
    if (!selectedNote) return [];
    return palaceObjects.filter((obj) => obj.noteId === selectedNote.id);
  }, [palaceObjects, selectedNote]);

  const flushSave = () => {
    if (!selectedNote || !dirtyRef.current) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    dirtyRef.current = false;
    void onSaveNote(selectedNote.id, {
      title: titleDraft,
      content: contentDraft,
      folder: folderDraft,
      tags: tagsDraft,
    });
  };

  const applyContentChange = (nextContent: string) => {
    if (!selectedNote) return;
    setContentDraft(nextContent);
    scheduleSave(selectedNote.id, {
      title: titleDraft,
      content: nextContent,
      folder: folderDraft,
      tags: tagsDraft,
    });
  };

  const handleAddTagValue = (raw: string) => {
    if (!selectedNote || !raw.trim()) return;
    const next = sanitizeTags([...tagsDraft, raw]);
    setTagsDraft(next);
    setTagInput('');
    scheduleSave(selectedNote.id, {
      title: titleDraft,
      content: contentDraft,
      folder: folderDraft,
      tags: next,
    });
  };

  const handleRemoveTag = (tag: string) => {
    if (!selectedNote) return;
    const next = tagsDraft.filter((t) => t !== tag);
    setTagsDraft(next);
    scheduleSave(selectedNote.id, {
      title: titleDraft,
      content: contentDraft,
      folder: folderDraft,
      tags: next,
    });
  };

  const handleAIAction = async (action: 'summarize' | 'continue' | 'refine' | 'suggestLinks') => {
    if (!selectedNote || aiBusy) return;
    if (!contentDraft.trim()) {
      setAiResult({ kind: 'error', message: 'Write a few sentences first so AI has context.' });
      return;
    }
    setAiBusy(action);
    try {
      if (action === 'suggestLinks') {
        const availableTitles = notes
          .filter((n) => n.id !== selectedNote.id)
          .map((n) => n.title);
        const data = await suggestNoteLinks(titleDraft, contentDraft, availableTitles);
        setAiResult({ kind: 'links', data });
      } else {
        const labels = {
          summarize: 'AI Summary',
          continue: 'AI Continuation',
          refine: 'Refined Draft',
        };
        const { result } = await runNoteAssist(action, titleDraft, contentDraft);
        setAiResult({ kind: 'text', label: labels[action], text: result });
      }
    } catch (err) {
      setAiResult({
        kind: 'error',
        message: err instanceof Error ? err.message : 'AI assistant is unavailable right now.',
      });
    } finally {
      setAiBusy(null);
    }
  };

  const renderPreviewContent = (text: string) => {
    const parts = text.split(/(\[\[[^[\]]{1,120}\]\])/g);
    return parts.map((part, idx) => {
      if (part.startsWith('[[') && part.endsWith(']]')) {
        const inner = part.slice(2, -2).split('|')[0].trim();
        const exists = notes.some((n) => n.title.toLowerCase() === inner.toLowerCase());
        return (
          <button
            key={idx}
            type="button"
            onClick={() => void onLinkOrCreateTitle(inner)}
            className={`mx-0.5 inline rounded-md px-1.5 py-0.5 text-[0.92em] font-medium transition-opacity hover:opacity-80 ${
              exists
                ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'bg-[var(--surface-container)] text-[var(--text-secondary)]'
            }`}
          >
            {inner}
          </button>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  if (notes.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--app-bg)] px-6">
        <div className="m3-card max-w-lg rounded-[32px] p-10 text-center">
          <h2 className="font-display text-4xl font-semibold text-[var(--text-primary)]">
            Your vault is ready
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            Begin with a blank note, or load a starter constellation of linked notes, two 3D diary
            spreads, and four sculpted objects inside the Memory Palace.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void onCreateNote('Untitled Note', 'Foundations')}
              className="rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0"
            >
              Create First Note
            </button>
            {onSeedStarter && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void onSeedStarter()}
                className="rounded-full bg-[var(--surface-container)] px-6 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-high)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {seeding ? 'Loading starter vault...' : 'Load Starter Vault'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full gap-0 overflow-hidden bg-[var(--app-bg)] md:gap-3 md:p-3">
      {/* Left Vault Sidebar */}
      <aside
        className={`${
          mobileShowList ? 'flex w-full' : 'hidden md:flex md:w-[276px]'
        } m3-card shrink-0 flex-col overflow-hidden md:rounded-[28px]`}
      >
        <div className="px-4 pt-5 pb-3">
          <div className="mb-3 flex items-baseline justify-between px-1">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              Notes
            </h2>
            <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
              {filteredNotes.length}
            </span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes or tags..."
              className="w-full rounded-full bg-[var(--surface-container)] py-2.5 pr-4 pl-10 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
            />
          </div>

          <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            {folders.map((folder) => {
              const active = folderFilter === folder;
              return (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setFolderFilter(folder)}
                  className={`rounded-full px-3 py-1 font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {folder}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-2">
          {filteredNotes.map((note) => {
            const active = selectedNote?.id === note.id;
            const excerpt = note.content.replace(/\s+/g, ' ').trim().slice(0, 72);
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => {
                  onSelectNote(note.id);
                  setMobileShowList(false);
                }}
                className={`w-full rounded-2xl px-3.5 py-3 text-left transition-all ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'hover:bg-[var(--surface-container)]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`truncate text-sm font-semibold ${
                      active ? 'text-[var(--accent-text)]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {note.title}
                  </span>
                  <span className="font-mono-tabular shrink-0 text-[11px] text-[var(--text-muted)]">
                    {note.linkedNoteIds.length}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
                  {excerpt || 'Empty note'}
                </p>
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                  <span>{note.folder || 'Inbox'}</span>
                  {note.tags.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{note.tags.join(' · ')}</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
          {filteredNotes.length === 0 && (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">
              No notes match your search.
            </div>
          )}
        </div>

        <div className="border-t border-[var(--outline-subtle)] p-3">
          <button
            type="button"
            onClick={() => {
              void onCreateNote('New Note', folderFilter === 'All' ? 'Inbox' : folderFilter);
              setMobileShowList(false);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Note</span>
          </button>
        </div>
      </aside>

      {/* Main Editor Surface */}
      {selectedNote && (
        <section
          className={`${
            mobileShowList ? 'hidden md:flex' : 'flex'
          } m3-card min-w-0 flex-1 flex-col overflow-hidden md:rounded-[28px]`}
        >
          {/* Compact Top Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--outline-subtle)] px-5 py-3 md:px-7">
            <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-secondary)]">
              <button
                type="button"
                onClick={() => setMobileShowList(true)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container)] text-[var(--text-primary)] md:hidden"
                aria-label="Back to note list"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <FolderOpen className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] sm:block" />
              <input
                type="text"
                value={folderDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setFolderDraft(val);
                  scheduleSave(selectedNote.id, {
                    title: titleDraft,
                    content: contentDraft,
                    folder: val,
                    tags: tagsDraft,
                  });
                }}
                onBlur={flushSave}
                aria-label="Note folder"
                className="w-24 bg-transparent text-xs font-medium text-[var(--text-secondary)] focus:text-[var(--text-primary)] focus:outline-none sm:w-28"
              />
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular whitespace-nowrap shrink-0 text-[var(--text-muted)]">
                {savingState === 'saving'
                  ? 'Saving'
                  : savingState === 'saved'
                    ? 'Synced'
                    : savingState === 'error'
                      ? 'Save error'
                      : 'Synced'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center rounded-full bg-[var(--surface-container)] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    !previewMode
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Write
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    previewMode
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Preview
                </button>
              </div>

              <button
                type="button"
                onClick={() => onJumpToMode('strings')}
                className="hidden rounded-full bg-[var(--surface-container)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-high)] sm:inline-flex whitespace-nowrap shrink-0"
              >
                Strings
              </button>

              <button
                type="button"
                onClick={() => void onDeleteNote(selectedNote.id)}
                title="Delete note"
                aria-label="Delete note"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-8 pb-24 md:px-12 md:pb-12">
            <div className="mx-auto max-w-3xl">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitleDraft(val);
                  scheduleSave(selectedNote.id, {
                    title: val,
                    content: contentDraft,
                    folder: folderDraft,
                    tags: tagsDraft,
                  });
                }}
                onBlur={flushSave}
                placeholder="Note title..."
                className="font-display w-full bg-transparent text-4xl font-semibold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:text-5xl"
              />

              {/* Quiet unboxed tags line */}
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--outline-subtle)] pb-4 text-xs text-[var(--text-secondary)]">
                {tagsDraft.map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-1">
                    <span className="font-medium text-[var(--accent-text)]">#{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      aria-label={`Remove tag ${tag}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTagValue(tagInput);
                    }
                  }}
                  placeholder="+ Add tag"
                  className="w-24 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              </div>

              {/* AI Studio Assist Bar */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI Assist</span>
                </span>
                {(
                  [
                    { id: 'summarize', label: 'Summarize' },
                    { id: 'continue', label: 'Continue' },
                    { id: 'refine', label: 'Refine' },
                    { id: 'suggestLinks', label: 'Suggest Links' },
                  ] as const
                ).map((tool) => {
                  const busy = aiBusy === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAIAction(tool.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-container)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {busy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : tool.id === 'suggestLinks' ? (
                        <Link2 className="h-3 w-3" />
                      ) : (
                        <Wand2 className="h-3 w-3" />
                      )}
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Inline AI Result Card */}
              {aiResult && (
                <div className="mt-4 rounded-3xl bg-[var(--surface-container)] p-5 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs font-semibold text-[var(--accent-text)]">
                      {aiResult.kind === 'error'
                        ? 'AI Notice'
                        : aiResult.kind === 'links'
                          ? 'Suggested Strings & Tags'
                          : aiResult.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAiResult(null)}
                      aria-label="Dismiss AI result"
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {aiResult.kind === 'error' ? (
                    <p className="mt-2 text-xs text-[var(--danger)]">{aiResult.message}</p>
                  ) : aiResult.kind === 'text' ? (
                    <>
                      <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)]">
                        {aiResult.text}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            applyContentChange(`${contentDraft.trimEnd()}\n\n${aiResult.text}`);
                            setAiResult(null);
                          }}
                          className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                        >
                          Insert Below
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            applyContentChange(aiResult.text);
                            setAiResult(null);
                          }}
                          className="rounded-full bg-[var(--surface)] px-4 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-high)]"
                        >
                          Replace Note
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="mt-3 space-y-4">
                      {aiResult.data.suggestedLinks.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                            Suggested [[links]]
                          </div>
                          {aiResult.data.suggestedLinks.map((item) => (
                            <div
                              key={item.title}
                              className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface)] px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                  [[{item.title}]]
                                </div>
                                <div className="truncate text-[11px] text-[var(--text-secondary)]">
                                  {item.reason}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  applyContentChange(
                                    `${contentDraft.trimEnd()}\n\nRelated: [[${item.title}]]`,
                                  )
                                }
                                className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-text)] whitespace-nowrap shrink-0"
                              >
                                Add Link
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      {aiResult.data.suggestedTags.length > 0 && (
                        <div>
                          <div className="mb-2 text-[11px] font-medium text-[var(--text-secondary)]">
                            Suggested tags
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {aiResult.data.suggestedTags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => handleAddTagValue(tag)}
                                className="rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-soft)]"
                              >
                                + #{tag}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {aiResult.data.suggestedLinks.length === 0 &&
                        aiResult.data.suggestedTags.length === 0 && (
                          <p className="text-xs text-[var(--text-secondary)]">
                            No additional links or tags suggested for this note.
                          </p>
                        )}
                    </div>
                  )}
                </div>
              )}

              {previewMode ? (
                <div className="mt-7 whitespace-pre-wrap text-base leading-[1.8] text-[var(--text-primary)]">
                  {contentDraft ? renderPreviewContent(contentDraft) : 'Nothing written yet.'}
                </div>
              ) : (
                <textarea
                  value={contentDraft}
                  onChange={(e) => applyContentChange(e.target.value)}
                  onBlur={flushSave}
                  placeholder="Write freely. Type [[Note Title]] to weave a string to another note..."
                  className="mt-7 min-h-[48vh] w-full resize-none bg-transparent text-base leading-[1.8] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              )}
            </div>
          </div>
        </section>
      )}

      {/* Right Connections Inspector */}
      {selectedNote && (
        <aside className="m3-card hidden w-[268px] shrink-0 flex-col overflow-hidden rounded-[28px] lg:flex">
          <div className="px-5 pt-5 pb-4">
            <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              Connections
            </h3>
            <p className="mt-1 font-mono-tabular text-[11px] text-[var(--text-muted)]">
              {outgoingNotes.length} out · {incomingNotes.length} in · {connectedDiaryPages.length}{' '}
              diary · {placedRelics.length} palace
            </p>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-5 text-sm">
            <div className="rounded-2xl bg-[var(--surface-container)] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                <Link2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>Outgoing Strings</span>
              </div>
              <div className="mt-2.5 space-y-1">
                {outgoingNotes.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Type [[Note Title]] to link.</p>
                ) : (
                  outgoingNotes.map((target) => (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => onSelectNote(target.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface)]"
                    >
                      <span className="truncate">{target.title}</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface-container)] p-3.5">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Incoming Backlinks
              </div>
              <div className="mt-2.5 space-y-1">
                {incomingNotes.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No notes link here yet.</p>
                ) : (
                  incomingNotes.map((source) => (
                    <button
                      key={source.id}
                      type="button"
                      onClick={() => onSelectNote(source.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface)]"
                    >
                      <span className="truncate">{source.title}</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface-container)] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                <BookMarked className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>Diary Spreads</span>
              </div>
              <div className="mt-2.5 space-y-1">
                {connectedDiaryPages.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => onJumpToMode('diary')}
                    className="text-xs font-medium text-[var(--accent-text)] hover:opacity-80"
                  >
                    Link from 3D Diary
                  </button>
                ) : (
                  connectedDiaryPages.map((page) => (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => onJumpToMode('diary', { pageId: page.id })}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface)]"
                    >
                      <span className="truncate">
                        Spread {page.pageNumber} · {page.dateLabel || page.title || 'Untitled'}
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface-container)] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                <Landmark className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>Memory Palace</span>
              </div>
              <div className="mt-2.5 space-y-1">
                {placedRelics.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => onJumpToMode('palace')}
                    className="text-xs font-medium text-[var(--accent-text)] hover:opacity-80"
                  >
                    Place as 3D object
                  </button>
                ) : (
                  placedRelics.map((obj) => (
                    <button
                      key={obj.id}
                      type="button"
                      onClick={() =>
                        onJumpToMode('palace', { roomId: obj.roomId, objectId: obj.id })
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface)]"
                    >
                      <span className="truncate">
                        {ROOM_BY_ID[obj.roomId]?.name || obj.roomId} · {obj.objectType}
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
