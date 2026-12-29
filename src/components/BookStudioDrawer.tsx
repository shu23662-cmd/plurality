import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  PenLine,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { BookChapter, BookFoilStyle, LibraryBook } from '../types/plurality';
import { ARCHIVE_COVER_SWATCHES } from '../lib/libraryBuilders';

interface BookStudioDrawerProps {
  open: boolean;
  book: LibraryBook | null;
  chapters: BookChapter[];
  loadingChapters: boolean;
  onClose: () => void;
  onUpdateBook: (
    bookId: string,
    patch: Pick<
      LibraryBook,
      'title' | 'subtitle' | 'author' | 'shelf' | 'synopsis' | 'coverColor' | 'foilStyle' | 'chapterCount'
    >,
  ) => Promise<void>;
  onDeleteBook: (bookId: string) => Promise<void>;
  onCreateChapter: (bookId: string, title?: string) => Promise<BookChapter | null>;
  onUpdateChapter: (
    bookId: string,
    chapterId: string,
    patch: { order: number; title: string; content: string },
  ) => Promise<void>;
  onDeleteChapter: (bookId: string, chapterId: string) => Promise<void>;
  onReorderChapters: (bookId: string, nextOrdered: BookChapter[]) => Promise<void>;
}

const FOIL_OPTIONS: { id: BookFoilStyle; label: string }[] = [
  { id: 'brass', label: 'Brass' },
  { id: 'silver', label: 'Silver' },
  { id: 'rose', label: 'Rose' },
  { id: 'blind', label: 'Blind' },
];

export function BookStudioDrawer({
  open,
  book,
  chapters,
  loadingChapters,
  onClose,
  onUpdateBook,
  onDeleteBook,
  onCreateChapter,
  onUpdateChapter,
  onDeleteChapter,
  onReorderChapters,
}: BookStudioDrawerProps) {
  const [studioMode, setStudioMode] = useState<'write' | 'read'>('write');
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [confirmDeleteBook, setConfirmDeleteBook] = useState(false);
  const [bookTitle, setBookTitle] = useState('');
  const [bookSubtitle, setBookSubtitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookShelf, setBookShelf] = useState('');
  const [bookSynopsis, setBookSynopsis] = useState('');
  const [bookColor, setBookColor] = useState('#4E1E24');
  const [bookFoil, setBookFoil] = useState<BookFoilStyle>('brass');

  const saveTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef<{
    bookId: string;
    chapterId: string;
    order: number;
    title: string;
    content: string;
  } | null>(null);

  const flushSave = async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = dirtyRef.current;
    if (!pending) return;
    dirtyRef.current = null;
    setSaveState('saving');
    await onUpdateChapter(pending.bookId, pending.chapterId, {
      order: pending.order,
      title: pending.title,
      content: pending.content,
    });
    setSaveState('saved');
  };

  useEffect(() => {
    if (!book) return;
    setBookTitle(book.title);
    setBookSubtitle(book.subtitle);
    setBookAuthor(book.author);
    setBookShelf(book.shelf);
    setBookSynopsis(book.synopsis);
    setBookColor(book.coverColor);
    setBookFoil(book.foilStyle);
    setConfirmDeleteBook(false);
  }, [book?.id, book?.title, book?.subtitle, book?.author, book?.shelf, book?.synopsis, book?.coverColor, book?.foilStyle]);

  useEffect(() => {
    if (!open || !book) {
      void flushSave();
      setDetailsOpen(false);
      setConfirmDeleteBook(false);
      return;
    }
    if (chapters.length > 0 && !chapters.some((c) => c.id === activeChapterId)) {
      setActiveChapterId(chapters[0].id);
    }
  }, [open, book?.id, chapters, activeChapterId]);

  const activeChapter = useMemo(
    () => chapters.find((c) => c.id === activeChapterId) || chapters[0] || null,
    [chapters, activeChapterId],
  );

  const activeIndex = useMemo(
    () => (activeChapter ? chapters.findIndex((c) => c.id === activeChapter.id) : -1),
    [chapters, activeChapter],
  );

  useEffect(() => {
    if (!activeChapter) {
      setDraftTitle('');
      setDraftContent('');
      return;
    }
    setDraftTitle(activeChapter.title);
    setDraftContent(activeChapter.content);
    setSaveState('idle');
  }, [activeChapter?.id]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  if (!open || !book) return null;

  const scheduleChapterSave = (nextTitle: string, nextContent: string) => {
    if (!activeChapter) return;
    dirtyRef.current = {
      bookId: book.id,
      chapterId: activeChapter.id,
      order: activeChapter.order,
      title: nextTitle,
      content: nextContent,
    };
    setSaveState('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void flushSave();
    }, 850);
  };

  const handleSelectChapter = async (chapterId: string) => {
    if (chapterId === activeChapter?.id) return;
    await flushSave();
    setActiveChapterId(chapterId);
  };

  const handleAddChapter = async () => {
    await flushSave();
    const created = await onCreateChapter(book.id, `Chapter ${chapters.length + 1}`);
    if (created) {
      setActiveChapterId(created.id);
      setStudioMode('write');
    }
  };

  const handleMoveChapter = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= chapters.length) return;
    await flushSave();
    const reordered = [...chapters];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const normalized = reordered.map((c, idx) => ({ ...c, order: idx }));
    await onReorderChapters(book.id, normalized);
  };

  const handleSaveBookDetails = async () => {
    await onUpdateBook(book.id, {
      title: bookTitle.trim() || book.title,
      subtitle: bookSubtitle.trim(),
      author: bookAuthor.trim(),
      shelf: bookShelf.trim() || 'Original Works',
      synopsis: bookSynopsis.trim(),
      coverColor: bookColor,
      foilStyle: bookFoil,
      chapterCount: chapters.length || book.chapterCount,
    });
    setDetailsOpen(false);
  };

  const totalWords = chapters.reduce(
    (sum, c) =>
      sum +
      (c.id === activeChapter?.id
        ? draftContent.trim()
          ? draftContent.trim().split(/\s+/).length
          : 0
        : c.wordCount),
    0,
  );
  const draftWords = draftContent.trim() ? draftContent.trim().split(/\s+/).length : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[var(--app-bg)] text-[var(--text-primary)]"
      role="dialog"
      aria-modal="true"
      aria-label={`${book.title} — Book Studio`}
    >
      {/* Studio Top Bar */}
      <header className="flex h-[60px] shrink-0 items-center justify-between gap-4 border-b border-[var(--outline-subtle)] bg-[var(--surface)] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="h-7 w-5 shrink-0 rounded-sm border border-black/15"
            style={{ backgroundColor: book.coverColor }}
          />
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-semibold leading-tight text-[var(--text-primary)]">
              {book.title}
            </h2>
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span className="truncate">{book.shelf}</span>
              <span aria-hidden="true">·</span>
              <span>{chapters.length} chapters</span>
              <span aria-hidden="true">·</span>
              <span>{totalWords.toLocaleString()} words</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Mode Segmented Toggle */}
          <div className="flex items-center rounded-full bg-[var(--surface-container)] p-0.5">
            <button
              type="button"
              onClick={() => setStudioMode('read')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                studioMode === 'read'
                  ? 'bg-[var(--surface)] text-[var(--accent-text)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Read</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('write')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                studioMode === 'write'
                  ? 'bg-[var(--surface)] text-[var(--accent-text)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <PenLine className="h-3.5 w-3.5" />
              <span>Write</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDetailsOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-container)] text-[var(--text-secondary)] hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)]"
            title="Book details & cover"
            aria-label="Book details and cover"
          >
            <Settings2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={async () => {
              await flushSave();
              onClose();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-container)] text-[var(--text-secondary)] hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)]"
            title="Close Book Studio"
            aria-label="Close Book Studio"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Chapter List Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--outline-subtle)] bg-[var(--surface)] md:flex">
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Chapters</span>
            <button
              type="button"
              onClick={() => void handleAddChapter()}
              className="flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)] hover:opacity-90"
            >
              <Plus className="h-3 w-3" />
              <span>Add</span>
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
            {loadingChapters ? (
              <div className="px-3 py-6 text-xs text-[var(--text-muted)]">Loading chapters…</div>
            ) : chapters.length === 0 ? (
              <div className="px-3 py-6 text-xs text-[var(--text-muted)]">
                Add your first chapter to begin.
              </div>
            ) : (
              chapters.map((ch, idx) => {
                const isActive = ch.id === activeChapter?.id;
                return (
                  <div
                    key={ch.id}
                    className={`group mb-1 flex items-center gap-1 rounded-2xl px-2.5 py-2 transition-colors ${
                      isActive ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--surface-container)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void handleSelectChapter(ch.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {idx + 1}. {ch.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {(isActive ? draftWords : ch.wordCount).toLocaleString()} words
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveChapter(idx, -1)}
                        className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
                        title="Move chapter up"
                        aria-label="Move chapter up"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === chapters.length - 1}
                        onClick={() => void handleMoveChapter(idx, 1)}
                        className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
                        title="Move chapter down"
                        aria-label="Move chapter down"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      {chapters.length > 1 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await flushSave();
                            await onDeleteChapter(book.id, ch.id);
                          }}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-red-500"
                          title="Delete chapter"
                          aria-label="Delete chapter"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Reading / Writing Canvas */}
        <main className="relative min-w-0 flex-1 overflow-y-auto px-5 py-8 sm:px-10 lg:px-16">
          {/* Mobile Chapter Switcher */}
          <div className="mb-6 flex items-center gap-2 md:hidden">
            <select
              value={activeChapter?.id || ''}
              onChange={(e) => void handleSelectChapter(e.target.value)}
              className="min-w-0 flex-1 rounded-full bg-[var(--surface-container)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
            >
              {chapters.map((ch, idx) => (
                <option key={ch.id} value={ch.id}>
                  {idx + 1}. {ch.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleAddChapter()}
              className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent-text)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Chapter</span>
            </button>
          </div>

          {detailsOpen ? (
            <div className="mx-auto max-w-xl space-y-5">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  Book Details & Binding
                </h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Updates immediately reflect on this volume&apos;s embossed 3D spine and cover.
                </p>
              </div>

              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Title</span>
                  <input
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    maxLength={120}
                    className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">Subtitle</span>
                    <input
                      value={bookSubtitle}
                      onChange={(e) => setBookSubtitle(e.target.value)}
                      maxLength={160}
                      className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">Author</span>
                    <input
                      value={bookAuthor}
                      onChange={(e) => setBookAuthor(e.target.value)}
                      maxLength={80}
                      className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Shelf / Genre</span>
                  <input
                    value={bookShelf}
                    onChange={(e) => setBookShelf(e.target.value)}
                    maxLength={48}
                    className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Synopsis</span>
                  <textarea
                    value={bookSynopsis}
                    onChange={(e) => setBookSynopsis(e.target.value)}
                    rows={3}
                    maxLength={600}
                    className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                  />
                </label>

                <div>
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Binding Color</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {ARCHIVE_COVER_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => setBookColor(sw.hex)}
                        title={sw.name}
                        className="h-8 w-8 rounded-full border border-black/15 transition-transform hover:scale-105"
                        style={{
                          backgroundColor: sw.hex,
                          outline: bookColor === sw.hex ? '2px solid var(--accent)' : 'none',
                          outlineOffset: '2px',
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Spine Foil</span>
                  <div className="mt-2 flex gap-2">
                    {FOIL_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBookFoil(opt.id)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          bookFoil === opt.id
                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                            : 'bg-[var(--surface-container)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--outline-subtle)] pt-4">
                {!confirmDeleteBook ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteBook(true)}
                    className="flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Book</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-red-500">Delete this book and all chapters?</span>
                    <button
                      type="button"
                      onClick={() => void onDeleteBook(book.id)}
                      className="rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBook(false)}
                      className="rounded-full bg-[var(--surface-container)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailsOpen(false)}
                    className="rounded-full bg-[var(--surface-container)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveBookDetails()}
                    className="rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                  >
                    Save Details
                  </button>
                </div>
              </div>
            </div>
          ) : loadingChapters ? (
            <div className="mx-auto max-w-2xl py-20 text-center text-sm text-[var(--text-muted)]">
              Opening manuscript…
            </div>
          ) : !activeChapter ? (
            <div className="mx-auto max-w-2xl py-20 text-center">
              <p className="font-display text-xl text-[var(--text-primary)]">No chapters yet</p>
              <button
                type="button"
                onClick={() => void handleAddChapter()}
                className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-contrast)]"
              >
                Create Chapter 1
              </button>
            </div>
          ) : studioMode === 'read' ? (
            <article className="mx-auto max-w-[660px] pb-20">
              <div className="text-xs text-[var(--text-muted)]">
                Chapter {activeIndex + 1} of {chapters.length}
                {book.author ? ` · ${book.author}` : ''}
              </div>
              <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-[var(--text-primary)]">
                {draftTitle || 'Untitled Chapter'}
              </h1>
              <div className="mt-2 text-xs text-[var(--text-muted)]">
                {draftWords.toLocaleString()} words · ~{Math.max(1, Math.ceil(draftWords / 220))} min read
              </div>
              <hr className="my-6 border-[var(--outline-subtle)]" />

              {draftContent.trim() ? (
                <div className="space-y-5 font-display text-[19px] leading-[1.8] text-[var(--text-primary)]">
                  {draftContent.split(/\n{2,}/).map((para, i) => (
                    <p key={i} className="whitespace-pre-wrap">
                      {para}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="font-display text-lg italic text-[var(--text-muted)]">
                  This chapter is blank. Switch to Write mode to begin composing.
                </p>
              )}

              <div className="mt-14 flex items-center justify-between border-t border-[var(--outline-subtle)] pt-6">
                <button
                  type="button"
                  disabled={activeIndex <= 0}
                  onClick={() => {
                    if (activeIndex > 0) void handleSelectChapter(chapters[activeIndex - 1].id);
                  }}
                  className="flex items-center gap-1.5 rounded-full bg-[var(--surface-container)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous Chapter</span>
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= chapters.length - 1}
                  onClick={() => {
                    if (activeIndex < chapters.length - 1) {
                      void handleSelectChapter(chapters[activeIndex + 1].id);
                    }
                  }}
                  className="flex items-center gap-1.5 rounded-full bg-[var(--surface-container)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-35"
                >
                  <span>Next Chapter</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </article>
          ) : (
            <div className="mx-auto flex h-full max-w-[740px] flex-col">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>
                  Chapter {activeIndex + 1} · {draftWords.toLocaleString()} words
                </span>
                <span>
                  {saveState === 'saving'
                    ? 'Saving…'
                    : saveState === 'saved'
                      ? 'Saved'
                      : 'Ready'}
                </span>
              </div>

              <input
                value={draftTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftTitle(val);
                  scheduleChapterSave(val, draftContent);
                }}
                maxLength={140}
                placeholder="Chapter title..."
                className="mt-2 bg-transparent font-display text-3xl font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:text-4xl"
              />

              <textarea
                value={draftContent}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftContent(val);
                  scheduleChapterSave(draftTitle, val);
                }}
                maxLength={40000}
                placeholder="Begin writing your chapter…"
                className="mt-6 min-h-[55vh] flex-1 resize-none bg-transparent font-display text-[18px] leading-[1.85] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
