import { FormEvent, ReactNode, useState } from 'react';
import { Loader2, Send, Sparkles, X } from 'lucide-react';
import { askVaultAI } from '../lib/aiClient';
import { DiaryPage, NoteItem } from '../types/plurality';

interface VaultAIDrawerProps {
  open: boolean;
  onClose: () => void;
  notes: NoteItem[];
  diaryPages: DiaryPage[];
  onOpenNoteByTitle: (title: string) => void;
}

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
}

const STARTER_PROMPTS = [
  'What themes connect my recent notes?',
  'Summarize my diary reflections so far',
  'Suggest new [[links]] between my notes',
];

function renderWithWikiLinks(text: string, onOpenTitle: (title: string) => void): ReactNode[] {
  const parts = text.split(/(\[\[[^[\]]+\]\])/g);
  return parts.map((part, idx) => {
    const match = part.match(/^\[\[([^[\]]+)\]\]$/);
    if (!match) {
      return <span key={idx}>{part}</span>;
    }
    const title = match[1].trim();
    return (
      <button
        key={idx}
        type="button"
        onClick={() => onOpenTitle(title)}
        className="mx-0.5 inline rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--accent-text)] transition-opacity hover:opacity-80"
      >
        {title}
      </button>
    );
  });
}

export function VaultAIDrawer({
  open,
  onClose,
  notes,
  diaryPages,
  onOpenNoteByTitle,
}: VaultAIDrawerProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<ChatEntry[]>([]);

  if (!open) return null;

  const submitQuestion = async (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    setQuestion('');
    const userEntry: ChatEntry = { id: `u_${Date.now()}`, role: 'user', text: q };
    setHistory((prev) => [...prev, userEntry]);
    setLoading(true);
    try {
      const res = await askVaultAI(q, notes, diaryPages);
      setHistory((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: res.answer },
      ]);
    } catch (err) {
      setHistory((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach AI assistant right now.',
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex justify-end bg-black/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ask Your Vault AI"
    >
      <aside
        className="m3-elevated flex h-full w-full max-w-md flex-col overflow-hidden sm:m-3 sm:h-[calc(100%-24px)] sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[var(--outline-subtle)] px-6 pt-5 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-2xl font-semibold leading-none text-[var(--text-primary)]">
                Ask Your Vault
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {notes.length} notes · {diaryPages.length} diary spreads
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI drawer"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {history.length === 0 ? (
            <div className="space-y-4 pt-4">
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                Ask questions across your notes and diary entries. Cited notes appear as clickable
                links to jump straight into your workspace.
              </p>
              <div className="space-y-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void submitQuestion(prompt)}
                    className="block w-full rounded-2xl bg-[var(--surface-container)] px-4 py-3 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-high)]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    item.role === 'user'
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] rounded-br-md'
                      : item.isError
                        ? 'bg-[var(--danger-soft)] text-[var(--danger)] rounded-bl-md'
                        : 'bg-[var(--surface-container)] text-[var(--text-primary)] rounded-bl-md'
                  }`}
                >
                  {item.role === 'assistant' && !item.isError
                    ? renderWithWikiLinks(item.text, (title) => {
                        onOpenNoteByTitle(title);
                        onClose();
                      })
                    : item.text}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex items-center gap-2 rounded-2xl bg-[var(--surface-container)] px-4 py-3 text-xs text-[var(--text-secondary)] w-fit">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" />
              <span>Searching notes &amp; diary...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-[var(--outline-subtle)] bg-[var(--surface)] p-4"
        >
          <div className="flex items-center gap-2 rounded-full bg-[var(--surface-container)] py-1.5 pr-1.5 pl-4">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask across your notes and diary..."
              className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!question.trim() || loading}
              aria-label="Send question"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] transition-opacity disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
