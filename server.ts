import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '512kb' }));

const PORT = Number(process.env.PORT || 3000);
const MODEL = 'gemini-helium';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function safeArrayOfStrings(val: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function formatApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/GEMINI_API_KEY|API_KEY_INVALID|PERMISSION_DENIED|403/i.test(msg)) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return {
      status: 429,
      message: 'AI usage limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: 'AI request failed. Please try again shortly.',
  };
}

// 1. Note Assist (summarize, continue, refine, suggestLinks)
app.post('/api/ai/note-assist', async (req: Request, res: Response) => {
  try {
    const action = clampString(req.body?.action, 32);
    const title = clampString(req.body?.title, 200);
    const content = clampString(req.body?.content, 16000);
    const availableTitles = safeArrayOfStrings(req.body?.availableTitles, 60, 120);

    if (!['summarize', 'continue', 'refine', 'suggestLinks'].includes(action)) {
      res.status(400).json({ error: 'Invalid AI action.' });
      return;
    }
    if (!title && !content) {
      res.status(400).json({ error: 'Write a title or some content first.' });
      return;
    }

    const ai = getClient();

    if (action === 'suggestLinks') {
      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction:
          'You are an editorial knowledge-graph assistant inside Plurality. Analyze the user note and suggest relevant wiki-links from the existing vault titles plus short topic tags. Return valid JSON matching the schema.',
        input: `Active note title: ${title || 'Untitled'}\n\nContent:\n${content}\n\nExisting vault note titles:\n${availableTitles.join(', ') || '(none yet)'}\n\nSuggest up to 5 existing titles that connect meaningfully (only from the provided list if any exist, otherwise suggest new concept titles) and up to 5 lowercase single-word tags.`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              suggestedLinks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    reason: { type: 'string' },
                  },
                  required: ['title', 'reason'],
                },
              },
              suggestedTags: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['suggestedLinks', 'suggestedTags'],
          },
        },
      });
      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw);
      res.json(parsed);
      return;
    }

    const instructions: Record<string, string> = {
      summarize:
        'Provide a crisp 1-sentence core takeaway followed by 3–4 concise bullet points summarizing the note. Keep tone calm, clear, and direct. Plain text only (no markdown headings).',
      continue:
        'Continue the note naturally in the exact voice, pacing, and subject matter of the user. Write 1–2 thoughtful paragraphs that expand the idea cleanly. Return only the continuation text without repeating what was already written.',
      refine:
        'Refine and tighten the note for clarity, flow, and grace while preserving the author’s meaning and every [[wiki-link]] verbatim. Return only the revised note text.',
    };

    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: instructions[action],
      input: `Title: ${title || 'Untitled'}\n\n${content}`,
      store: false,
    });

    res.json({ result: interaction.output_text?.trim() || '' });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// 2. Diary Reflection
app.post('/api/ai/diary-reflect', async (req: Request, res: Response) => {
  try {
    const title = clampString(req.body?.title, 160);
    const dateLabel = clampString(req.body?.dateLabel, 80);
    const leftText = clampString(req.body?.leftText, 6000);
    const rightText = clampString(req.body?.rightText, 6000);

    if (!leftText && !rightText) {
      res.status(400).json({ error: 'Write a few lines on the diary spread first.' });
      return;
    }

    const ai = getClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        'You are a warm, calm reflective journaling companion inside Plurality’s 3D Diary. Read the spread and return JSON with a short reflection (2 sentences), one thoughtful follow-up question for the next line, and 3 concise mood/theme keywords.',
      input: `Date: ${dateLabel || 'Today'}\nTitle: ${title || 'Diary Spread'}\n\nLeft page:\n${leftText}\n\nRight page:\n${rightText}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reflection: { type: 'string' },
            promptQuestion: { type: 'string' },
            themes: { type: 'array', items: { type: 'string' } },
          },
          required: ['reflection', 'promptQuestion', 'themes'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// 3. Memory Palace Object & Room Placement Advisor
app.post('/api/ai/palace-suggest', async (req: Request, res: Response) => {
  try {
    const title = clampString(req.body?.title, 160);
    const content = clampString(req.body?.content, 8000);

    if (!title && !content) {
      res.status(400).json({ error: 'Select a note to place first.' });
      return;
    }

    const ai = getClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        'You advise users on the Method of Loci inside Plurality’s 3D classical mansion. Choose the best room (foyer, library, observatory, or conservatory), best symbolic object (orrery, codex, vial, scroll, bust, lamp, frame, or compass), a fitting accent hex color from (#C9A45C, #D49A6A, #8FA8D1, #7CA89C, #B04A52), and a vivid 1-sentence memory anchor cue.',
      input: `Note title: ${title}\n\nContent:\n${content}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            roomId: { type: 'string', enum: ['foyer', 'library', 'observatory', 'conservatory'] },
            objectType: {
              type: 'string',
              enum: ['orrery', 'codex', 'vial', 'scroll', 'bust', 'lamp', 'frame', 'compass'],
            },
            accentColor: { type: 'string' },
            memoryCue: { type: 'string' },
          },
          required: ['roomId', 'objectType', 'accentColor', 'memoryCue'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// 4. Ask Your Vault (grounded in user notes + diary spreads)
app.post('/api/ai/ask-vault', async (req: Request, res: Response) => {
  try {
    const question = clampString(req.body?.question, 800);
    const notesInput = Array.isArray(req.body?.notes) ? req.body.notes.slice(0, 25) : [];
    const diaryInput = Array.isArray(req.body?.diary) ? req.body.diary.slice(0, 12) : [];

    if (!question) {
      res.status(400).json({ error: 'Ask a question about your notes or diary.' });
      return;
    }

    const vaultLines: string[] = [];
    for (const n of notesInput) {
      const t = clampString(n?.title, 120);
      const c = clampString(n?.content, 700);
      if (t) vaultLines.push(`[Note: ${t}]\n${c}`);
    }
    for (const p of diaryInput) {
      const t = clampString(p?.title, 120);
      const d = clampString(p?.dateLabel, 60);
      const c = clampString(p?.text, 500);
      if (t || c) vaultLines.push(`[Diary: ${t || d || 'Spread'}]\n${c}`);
    }

    const ai = getClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        'You are the intelligent study partner inside Plurality. Answer the user’s question grounded strictly in the provided notes and diary entries. Whenever you reference a note, write its exact title inside [[Double Brackets]] so the UI can turn it into a clickable link. Be concise, insightful, and warm.',
      input: `Vault context:\n${vaultLines.join('\n\n') || '(Vault is currently empty)'}\n\nQuestion: ${question}`,
      store: false,
    });

    res.json({ answer: interaction.output_text?.trim() || 'No answer generated.' });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// Mount Vite in dev or serve static production dist
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR !== 'false';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : undefined,
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) return next();
          const code = result.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR WebSocket disabled in preview */',
            )
            .replace(
              'else throw new SendBeforeConnectError("send was called before connect");',
              'else return;',
            )
            .replace(
              'else throw new SendBeforeConnectError("invoke was called before connect");',
              'else return undefined;',
            );
          res.type('application/javascript').send(code);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Plurality server running on http://localhost:${PORT}`);
  });
}

void startServer();
