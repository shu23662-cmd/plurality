import { DiaryPage, NoteItem, PalaceObjectType, RoomId } from '../types/plurality';

export type NoteAIAction = 'summarize' | 'continue' | 'refine' | 'suggestLinks';

export interface SuggestedLinksResponse {
  suggestedLinks: { title: string; reason: string }[];
  suggestedTags: string[];
}

export interface DiaryReflectionResponse {
  reflection: string;
  promptQuestion: string;
  themes: string[];
}

export interface PalaceSuggestResponse {
  roomId: RoomId;
  objectType: PalaceObjectType;
  accentColor: string;
  memoryCue: string;
}

async function postJson<T>(url: string, payload: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'AI request failed.');
  }
  return data as T;
}

export function runNoteAssist(
  action: 'summarize' | 'continue' | 'refine',
  title: string,
  content: string,
): Promise<{ result: string }> {
  return postJson('/api/ai/note-assist', { action, title, content });
}

export function suggestNoteLinks(
  title: string,
  content: string,
  availableTitles: string[],
): Promise<SuggestedLinksResponse> {
  return postJson('/api/ai/note-assist', {
    action: 'suggestLinks',
    title,
    content,
    availableTitles,
  });
}

export function reflectOnDiary(
  page: Pick<DiaryPage, 'title' | 'dateLabel' | 'leftText' | 'rightText'>,
): Promise<DiaryReflectionResponse> {
  return postJson('/api/ai/diary-reflect', page);
}

export function suggestPalacePlacement(
  title: string,
  content: string,
): Promise<PalaceSuggestResponse> {
  return postJson('/api/ai/palace-suggest', { title, content });
}

export function askVaultAI(
  question: string,
  notes: NoteItem[],
  diaryPages: DiaryPage[],
): Promise<{ answer: string }> {
  return postJson('/api/ai/ask-vault', {
    question,
    notes: notes.slice(0, 25).map((n) => ({
      title: n.title,
      content: n.content.slice(0, 700),
    })),
    diary: diaryPages.slice(0, 12).map((p) => ({
      title: p.title,
      dateLabel: p.dateLabel,
      text: `${p.leftText}\n${p.rightText}`.slice(0, 500),
    })),
  });
}
