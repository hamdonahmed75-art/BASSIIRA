import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

type SupportedLanguage = 'ar' | 'darija' | 'fr' | 'en';

interface AnalyzeRequestBody {
  fileName: string;
  mimeType: string;
  fileBase64: string;
  fileSize: number;
  language: SupportedLanguage;
}

interface AskRequestBody {
  question: string;
  language: SupportedLanguage;
  documentTitle: string;
  groundedContext: string;
  fileBase64?: string;
  mimeType?: string;
}

interface SearchDocumentItem {
  id: string;
  title: string;
  documentType: string;
  whatIsThis: string;
  embedding?: number[];
}

interface SearchRequestBody {
  query: string;
  documents: SearchDocumentItem[];
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedTtsAi: GoogleGenAI | null = null;

function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

function getTtsStyle(language: SupportedLanguage): string {
  switch (language) {
    case 'darija':
      return 'Clear, warm Moroccan narrator speaking natural Darija and French terms smoothly at a steady pace';
    case 'ar':
      return 'Clear, calm Modern Standard Arabic narrator, well-paced and articulate';
    case 'fr':
      return 'Clear, natural French narrator, calm and articulate';
    case 'en':
    default:
      return 'Clear, warm English narrator, well-paced and articulate';
  }
}

function getLanguageDirective(language: SupportedLanguage): string {
  switch (language) {
    case 'ar':
      return 'Respond strictly in clear, simple Modern Standard Arabic (العربية الفصحى المبسطة).';
    case 'darija':
      return 'Respond strictly in natural everyday Moroccan Darija in Arabic script (الدارجة المغربية الواضحة، بحال: "هاد الوثيقة كتعني..."، "رد البال من..."، "شنو خاصك تدير").';
    case 'fr':
      return 'Respond strictly in clear, everyday French (Français simple et direct).';
    case 'en':
    default:
      return 'Respond strictly in clear, plain everyday English.';
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

const SUPPORTED_INLINE_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint',
  'text/plain',
  'text/csv',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

function normalizeMimeType(mimeType: string, fileName: string): string {
  const lower = (mimeType || '').toLowerCase().trim();
  if (lower === 'image/jpg') return 'image/jpeg';
  if (lower === 'application/x-pdf') return 'application/pdf';
  if (lower && SUPPORTED_INLINE_MIMES.has(lower)) return lower;

  const ext = path.extname(fileName || '').toLowerCase();
  const extMap: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc': 'application/msword',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xls': 'application/vnd.ms-excel',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.ppt': 'application/vnd.ms-powerpoint',
    '.csv': 'text/csv',
    '.txt': 'text/plain',
    '.md': 'text/markdown',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.heic': 'image/heic',
  };
  return extMap[ext] || lower || 'application/octet-stream';
}

const OFFICE_XML_MIMES = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

function extractOfficeXmlText(zipBuffer: Buffer): string {
  const texts: string[] = [];
  let offset = 0;
  // Walk ZIP local file headers (PK\x03\x04)
  while (offset + 30 < zipBuffer.length) {
    if (zipBuffer.readUInt32LE(offset) !== 0x04034b50) {
      offset += 1;
      continue;
    }
    const compressionMethod = zipBuffer.readUInt16LE(offset + 8);
    const compressedSize = zipBuffer.readUInt32LE(offset + 18);
    const fileNameLen = zipBuffer.readUInt16LE(offset + 26);
    const extraLen = zipBuffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLen + extraLen;
    if (dataStart + compressedSize > zipBuffer.length) break;

    const entryName = zipBuffer.toString('utf8', nameStart, nameStart + fileNameLen);
    if (
      entryName.endsWith('.xml') &&
      (entryName.startsWith('word/') ||
        entryName.startsWith('xl/') ||
        entryName.startsWith('ppt/'))
    ) {
      const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);
      try {
        const xmlBuf =
          compressionMethod === 8
            ? zlib.inflateRawSync(compressedData)
            : compressionMethod === 0
            ? compressedData
            : null;
        if (xmlBuf) {
          const stripped = xmlBuf
            .toString('utf8')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .replace(/\s+/g, ' ')
            .trim();
          if (stripped) texts.push(stripped);
        }
      } catch {
        // Ignore individual malformed zip entries
      }
    }
    offset = dataStart + Math.max(compressedSize, 1);
  }
  return texts.join('\n').slice(0, 60000);
}

async function createDocumentPart(
  ai: GoogleGenAI,
  fileBase64: string,
  mimeType: string,
  fileName: string
): Promise<{ part: Record<string, unknown>; uploadedFileName?: string }> {
  const buffer = Buffer.from(fileBase64, 'base64');

  if (OFFICE_XML_MIMES.has(mimeType)) {
    const extracted = extractOfficeXmlText(buffer);
    if (extracted) {
      return {
        part: {
          text: `Extracted content from ${fileName}:\n\n${extracted}`,
        },
      };
    }
  }

  const maxInlineBytes = 15 * 1024 * 1024;

  if (buffer.byteLength <= maxInlineBytes) {
    return {
      part: {
        inlineData: {
          mimeType,
          data: fileBase64,
        },
      },
    };
  }

  const safeExt = path.extname(fileName) || '.bin';
  const tempPath = path.join(os.tmpdir(), `baseera_${Date.now()}${safeExt}`);
  fs.writeFileSync(tempPath, buffer);
  try {
    const uploaded = await ai.files.upload({
      file: tempPath,
      config: { mimeType, displayName: fileName },
    });
    return {
      part: {
        fileData: {
          fileUri: uploaded.uri,
          mimeType: uploaded.mimeType || mimeType,
        },
      },
      uploadedFileName: uploaded.name,
    };
  } finally {
    if (fs.existsSync(tempPath)) {
      fs.unlinkSync(tempPath);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientBusyError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('overloaded') ||
    msg.includes('FIRST_TOKEN_TIMEOUT') ||
    msg.includes('fetch failed') ||
    msg.includes('ECONNRESET')
  );
}

function extractCleanError(error: unknown): { status: number; code: string; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (isTransientBusyError(error)) {
    return {
      status: 503,
      code: 'MODEL_BUSY',
      message: 'The AI service is currently experiencing high demand. Please retry in a few seconds.',
    };
  }
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string; status?: string } };
    if (parsed?.error?.message) {
      return {
        status: parsed.error.code || 500,
        code: parsed.error.status || 'ANALYSIS_ERROR',
        message: parsed.error.message,
      };
    }
  } catch {
    // Plain string error
  }
  return {
    status: 500,
    code: 'ANALYSIS_ERROR',
    message: raw || 'Failed to process document.',
  };
}

function buildGroundedContext(data: {
  title: string;
  documentType: string;
  whatIsThis: string;
  keyPoints: string[];
  risksAndRedFlags: Array<{ title: string; explanation: string; clauseReference: string }>;
  extractedFields: Array<{ label: string; value: string }>;
}): string {
  return [
    `Title: ${data.title}`,
    `Type: ${data.documentType}`,
    `Summary: ${data.whatIsThis}`,
    data.keyPoints.length ? `Key Points:\n- ${data.keyPoints.join('\n- ')}` : '',
    data.extractedFields.length
      ? `Details:\n${data.extractedFields.map((f) => `${f.label}: ${f.value}`).join('\n')}`
      : '',
    data.risksAndRedFlags.length
      ? `Risks:\n${data.risksAndRedFlags
          .map((r) => `${r.title} (${r.clauseReference}): ${r.explanation}`)
          .join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 12000);
}

const app = express();
app.use(express.json({ limit: '50mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

/**
 * Fast Streaming Analysis Endpoint (SSE + NDJSON line streaming)
 * Sends Card 1 ("What is this?") immediately as soon as the first line arrives (~1-2s),
 * then streams key points, risks, action plan, and extracted details live.
 */
app.post('/api/analyze-stream', async (req, res) => {
  const body = req.body as Partial<AnalyzeRequestBody>;
  if (!body.fileBase64 || !body.fileName) {
    res.status(400).json({ error: 'Missing required file data or filename.', code: 'BAD_REQUEST' });
    return;
  }

  const language: SupportedLanguage =
    body.language && ['ar', 'darija', 'fr', 'en'].includes(body.language)
      ? body.language
      : 'en';
  const mimeType = normalizeMimeType(body.mimeType || '', body.fileName);

  let ai: GoogleGenAI;
  try {
    ai = getGenAIClient();
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Server configuration error.',
      code: 'SERVER_CONFIG_ERROR',
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  let uploadedFileName: string | undefined;

  try {
    const { part, uploadedFileName: tempRemoteName } = await createDocumentPart(
      ai,
      body.fileBase64,
      mimeType,
      body.fileName
    );
    uploadedFileName = tempRemoteName;

    const languageDirective = getLanguageDirective(language);
    const streamPrompt = [
      `Analyze the attached document ("${body.fileName}", MIME: ${mimeType}).`,
      languageDirective,
      'Output ONLY compact NDJSON (one valid JSON object per line, NO markdown code fences, NO extra text).',
      'Emit lines in this exact order so the UI displays immediately:',
      'Line 1 (Summary): {"type":"summary","title":"short title","documentType":"category","whatIsThis":"2-3 crisp plain sentences explaining what this is, who is involved, and core effect"}',
      'Next 3-5 lines (Key Points): {"type":"keyPoint","text":"concise key takeaway"}',
      'Next lines (Risks & Red Flags, only genuine risks): {"type":"risk","severity":"high|medium|low","title":"short risk title","explanation":"1-2 sentences","clauseReference":"section or page"}',
      'Next 2-4 lines (Action Plan): {"type":"action","stepNumber":1,"action":"concrete step","priority":"immediate|soon|optional","deadlineHint":"timing or N/A"}',
      'Last 2-8 lines (Extracted Key Facts): {"type":"field","label":"field name","value":"extracted value"}',
    ].join('\n');

    const systemInstruction =
      'You are Baseera (بصيرة), an ultra-fast document analyst. Output strictly valid NDJSON lines grounded in the file. Keep every field concise.';

    const streamFromModel = async (useSecondaryModel: boolean) => {
      const model = useSecondaryModel ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite';
      const config = useSecondaryModel
        ? { systemInstruction, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
        : { systemInstruction };

      const streamIter = await ai.models.generateContentStream({
        model,
        contents: { parts: [part, { text: streamPrompt }] },
        config,
      });

      let buffer = '';
      let emittedCount = 0;

      const tryEmitLine = (rawLine: string) => {
        const cleaned = rawLine
          .trim()
          .replace(/^```(?:json|ndjson)?/i, '')
          .replace(/```$/i, '')
          .trim();
        if (!cleaned || !cleaned.startsWith('{')) return;
        try {
          const obj = JSON.parse(cleaned) as Record<string, unknown>;
          if (obj && typeof obj.type === 'string') {
            emittedCount++;
            sendEvent('item', obj);
          }
        } catch {
          // Ignore malformed partial line
        }
      };

      const iterator = streamIter[Symbol.asyncIterator]();
      let firstChunk = true;

      while (true) {
        const nextPromise = iterator.next();
        if (firstChunk && !useSecondaryModel) {
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('FIRST_TOKEN_TIMEOUT')), 12000)
          );
          const result = await Promise.race([nextPromise, timeoutPromise]);
          firstChunk = false;
          if (result.done) break;
          buffer += result.value.text ?? '';
        } else {
          const result = await nextPromise;
          firstChunk = false;
          if (result.done) break;
          buffer += result.value.text ?? '';
        }

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          tryEmitLine(line);
        }
      }

      if (buffer.trim()) {
        tryEmitLine(buffer);
      }

      if (emittedCount === 0) {
        throw new Error('Empty stream response.');
      }
    };

    const runStructuredFallback = async () => {
      const structuredPrompt = [
        `Analyze the attached document ("${body.fileName}", MIME: ${mimeType}).`,
        languageDirective,
        'Be concise and direct. Return valid JSON matching the schema.',
      ].join('\n');

      const fallbackRes = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: { parts: [part, { text: structuredPrompt }] },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              documentType: { type: Type.STRING },
              whatIsThis: { type: Type.STRING },
              keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              risksAndRedFlags: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    severity: { type: Type.STRING },
                    title: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    clauseReference: { type: Type.STRING },
                  },
                  required: ['severity', 'title', 'explanation', 'clauseReference'],
                },
              },
              actionPlan: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepNumber: { type: Type.INTEGER },
                    action: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    deadlineHint: { type: Type.STRING },
                  },
                  required: ['stepNumber', 'action', 'priority', 'deadlineHint'],
                },
              },
              extractedFields: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    value: { type: Type.STRING },
                  },
                  required: ['label', 'value'],
                },
              },
            },
            required: ['title', 'documentType', 'whatIsThis', 'keyPoints', 'risksAndRedFlags', 'actionPlan', 'extractedFields'],
          },
        },
      });

      const raw = (fallbackRes.text ?? '').trim();
      if (!raw) throw new Error('Empty structured fallback response.');
      const parsed = JSON.parse(raw) as {
        title?: string;
        documentType?: string;
        whatIsThis?: string;
        keyPoints?: string[];
        risksAndRedFlags?: Array<{ severity?: string; title?: string; explanation?: string; clauseReference?: string }>;
        actionPlan?: Array<{ stepNumber?: number; action?: string; priority?: string; deadlineHint?: string }>;
        extractedFields?: Array<{ label?: string; value?: string }>;
      };

      sendEvent('item', {
        type: 'summary',
        title: parsed.title || body.fileName,
        documentType: parsed.documentType || 'Document',
        whatIsThis: parsed.whatIsThis || '',
      });
      for (const kp of parsed.keyPoints || []) {
        sendEvent('item', { type: 'keyPoint', text: kp });
      }
      for (const r of parsed.risksAndRedFlags || []) {
        sendEvent('item', { type: 'risk', ...r });
      }
      for (const a of parsed.actionPlan || []) {
        sendEvent('item', { type: 'action', ...a });
      }
      for (const f of parsed.extractedFields || []) {
        sendEvent('item', { type: 'field', ...f });
      }
    };

    try {
      await streamFromModel(false);
    } catch (primaryErr) {
      console.warn('Primary stream failed, falling back to structured JSON:', primaryErr);
      try {
        await runStructuredFallback();
      } catch (structuredErr) {
        if (isTransientBusyError(structuredErr)) {
          await sleep(600);
          await streamFromModel(true);
        } else {
          throw structuredErr;
        }
      }
    }

    sendEvent('done', { mimeType });
    res.end();
  } catch (err) {
    console.error('Analyze stream error:', err);
    const clean = extractCleanError(err);
    sendEvent('error', { error: clean.message, code: clean.code, status: clean.status });
    res.end();
  } finally {
    if (uploadedFileName) {
      try {
        await ai.files.delete({ name: uploadedFileName });
      } catch {
        // Ignore cleanup errors
      }
    }
  }
});

app.post('/api/analyze', async (req, res) => {
  const body = req.body as Partial<AnalyzeRequestBody>;
  if (!body.fileBase64 || !body.fileName) {
    res.status(400).json({ error: 'Missing required file data or filename.', code: 'BAD_REQUEST' });
    return;
  }

  const language: SupportedLanguage =
    body.language && ['ar', 'darija', 'fr', 'en'].includes(body.language)
      ? body.language
      : 'en';
  const mimeType = normalizeMimeType(body.mimeType || '', body.fileName);

  let ai: GoogleGenAI;
  try {
    ai = getGenAIClient();
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Server configuration error.',
      code: 'SERVER_CONFIG_ERROR',
    });
    return;
  }

  let uploadedFileName: string | undefined;

  try {
    const { part, uploadedFileName: tempRemoteName } = await createDocumentPart(
      ai,
      body.fileBase64,
      mimeType,
      body.fileName
    );
    uploadedFileName = tempRemoteName;

    const languageDirective = getLanguageDirective(language);
    const analysisPrompt = [
      `Analyze the attached document ("${body.fileName}", MIME: ${mimeType}).`,
      languageDirective,
      'Be concise and direct.',
      'Return JSON: title, documentType, whatIsThis (2-3 plain sentences), keyPoints (3-5 short items), risksAndRedFlags, actionPlan (2-4 steps), extractedFields (up to 10 key-value facts).',
    ].join('\n');

    const baseSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        documentType: { type: Type.STRING },
        whatIsThis: { type: Type.STRING },
        keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
        risksAndRedFlags: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              severity: { type: Type.STRING },
              title: { type: Type.STRING },
              explanation: { type: Type.STRING },
              clauseReference: { type: Type.STRING },
            },
            required: ['severity', 'title', 'explanation', 'clauseReference'],
          },
        },
        actionPlan: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              stepNumber: { type: Type.INTEGER },
              action: { type: Type.STRING },
              priority: { type: Type.STRING },
              deadlineHint: { type: Type.STRING },
            },
            required: ['stepNumber', 'action', 'priority', 'deadlineHint'],
          },
        },
        extractedFields: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              value: { type: Type.STRING },
            },
            required: ['label', 'value'],
          },
        },
      },
      required: [
        'title',
        'documentType',
        'whatIsThis',
        'keyPoints',
        'risksAndRedFlags',
        'actionPlan',
        'extractedFields',
      ],
    };

    const sharedSystemInstruction =
      'You are Baseera (بصيرة), a fast document analyst. Keep explanations concise and strictly grounded in the file.';

    let analysisResponse;
    try {
      analysisResponse = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: { parts: [part, { text: analysisPrompt }] },
        config: {
          systemInstruction: sharedSystemInstruction,
          responseMimeType: 'application/json',
          responseSchema: baseSchema,
        },
      });
    } catch (primaryErr) {
      if (isTransientBusyError(primaryErr)) {
        analysisResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts: [part, { text: analysisPrompt }] },
          config: {
            systemInstruction: sharedSystemInstruction,
            responseMimeType: 'application/json',
            responseSchema: baseSchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      } else {
        throw primaryErr;
      }
    }

    const rawText = (analysisResponse.text ?? '').trim();
    if (!rawText) {
      throw new Error('The AI model returned an empty analysis.');
    }

    const parsed = JSON.parse(rawText) as {
      title: string;
      documentType: string;
      whatIsThis: string;
      keyPoints: string[];
      risksAndRedFlags: Array<{
        severity: string;
        title: string;
        explanation: string;
        clauseReference: string;
      }>;
      actionPlan: Array<{
        stepNumber: number;
        action: string;
        priority: string;
        deadlineHint: string;
      }>;
      extractedFields: Array<{ label: string; value: string }>;
    };

    const sanitized = {
      title: String(parsed.title || body.fileName).slice(0, 290),
      documentType: String(parsed.documentType || 'Document').slice(0, 115),
      whatIsThis: String(parsed.whatIsThis || '').slice(0, 7800),
      keyPoints: Array.isArray(parsed.keyPoints)
        ? parsed.keyPoints.slice(0, 18).map((p) => String(p).slice(0, 780))
        : [],
      risksAndRedFlags: Array.isArray(parsed.risksAndRedFlags)
        ? parsed.risksAndRedFlags.slice(0, 18).map((r) => ({
            severity:
              r.severity === 'high' || r.severity === 'medium' || r.severity === 'low'
                ? r.severity
                : 'medium',
            title: String(r.title || '').slice(0, 220),
            explanation: String(r.explanation || '').slice(0, 1200),
            clauseReference: String(r.clauseReference || '').slice(0, 180),
          }))
        : [],
      actionPlan: Array.isArray(parsed.actionPlan)
        ? parsed.actionPlan.slice(0, 18).map((a, idx) => ({
            stepNumber: Number.isFinite(a.stepNumber) ? a.stepNumber : idx + 1,
            action: String(a.action || '').slice(0, 1000),
            priority:
              a.priority === 'immediate' || a.priority === 'soon' || a.priority === 'optional'
                ? a.priority
                : 'soon',
            deadlineHint: String(a.deadlineHint || '').slice(0, 160),
          }))
        : [],
      extractedFields: Array.isArray(parsed.extractedFields)
        ? parsed.extractedFields.slice(0, 22).map((f) => ({
            label: String(f.label || '').slice(0, 140),
            value: String(f.value || '').slice(0, 400),
          }))
        : [],
    };

    res.json({
      ...sanitized,
      groundedContext: buildGroundedContext(sanitized),
      mimeType,
      embedding: [],
    });
  } catch (err) {
    console.error('Analyze endpoint error:', err);
    const clean = extractCleanError(err);
    res.status(clean.status).json({ error: clean.message, code: clean.code });
  } finally {
    if (uploadedFileName) {
      try {
        await ai.files.delete({ name: uploadedFileName });
      } catch {
        // Ignore cleanup errors
      }
    }
  }
});

app.post('/api/ask-stream', async (req, res) => {
  const body = req.body as Partial<AskRequestBody>;
  if (!body.question || (!body.groundedContext && !body.fileBase64)) {
    res.status(400).json({ error: 'Question and document context are required.' });
    return;
  }

  const language: SupportedLanguage =
    body.language && ['ar', 'darija', 'fr', 'en'].includes(body.language)
      ? body.language
      : 'en';

  let ai: GoogleGenAI;
  try {
    ai = getGenAIClient();
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Server configuration error.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    const parts: Array<Record<string, unknown>> = [];
    if (body.fileBase64 && body.mimeType) {
      const normalized = normalizeMimeType(body.mimeType, body.documentTitle || 'document');
      const byteLen = Buffer.from(body.fileBase64, 'base64').byteLength;
      if (byteLen <= 15 * 1024 * 1024) {
        parts.push({
          inlineData: {
            mimeType: normalized,
            data: body.fileBase64,
          },
        });
      }
    }

    const prompt = [
      `Document: ${body.documentTitle || 'Uploaded Document'}`,
      `Context:\n${body.groundedContext || ''}`,
      `Question: ${body.question}`,
      getLanguageDirective(language),
      'Answer concisely in 2-4 sentences grounded strictly in the document.',
    ].join('\n\n');

    parts.push({ text: prompt });

    const askInstruction =
      'You are Baseera (بصيرة). Answer questions strictly grounded in the user document.';

    const runStream = async (useSecondary: boolean) => {
      const streamIter = await ai.models.generateContentStream({
        model: useSecondary ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite',
        contents: { parts },
        config: useSecondary
          ? { systemInstruction: askInstruction, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : { systemInstruction: askInstruction },
      });

      const iterator = streamIter[Symbol.asyncIterator]();
      let firstChunk = true;
      while (true) {
        const nextPromise = iterator.next();
        const result =
          firstChunk && !useSecondary
            ? await Promise.race([
                nextPromise,
                new Promise<never>((_, reject) =>
                  setTimeout(() => reject(new Error('FIRST_TOKEN_TIMEOUT')), 8000)
                ),
              ])
            : await nextPromise;
        firstChunk = false;
        if (result.done) break;
        const delta = result.value.text ?? '';
        if (delta) sendEvent('chunk', { text: delta });
      }
    };

    try {
      await runStream(false);
    } catch (primaryErr) {
      if (isTransientBusyError(primaryErr)) {
        await runStream(true);
      } else {
        throw primaryErr;
      }
    }

    sendEvent('done', {});
    res.end();
  } catch (err) {
    console.error('Ask stream error:', err);
    const clean = extractCleanError(err);
    sendEvent('error', { error: clean.message, code: clean.code });
    res.end();
  }
});

app.post('/api/ask', async (req, res) => {
  const body = req.body as Partial<AskRequestBody>;
  if (!body.question || (!body.groundedContext && !body.fileBase64)) {
    res.status(400).json({ error: 'Question and document context are required.' });
    return;
  }

  const language: SupportedLanguage =
    body.language && ['ar', 'darija', 'fr', 'en'].includes(body.language)
      ? body.language
      : 'en';

  let ai: GoogleGenAI;
  try {
    ai = getGenAIClient();
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Server configuration error.' });
    return;
  }

  try {
    const parts: Array<Record<string, unknown>> = [];
    if (body.fileBase64 && body.mimeType) {
      const normalized = normalizeMimeType(body.mimeType, body.documentTitle || 'document');
      const byteLen = Buffer.from(body.fileBase64, 'base64').byteLength;
      if (byteLen <= 15 * 1024 * 1024) {
        parts.push({
          inlineData: {
            mimeType: normalized,
            data: body.fileBase64,
          },
        });
      }
    }

    const prompt = [
      `Document Title: ${body.documentTitle || 'Uploaded Document'}`,
      `Grounded Document Context:\n${body.groundedContext || ''}`,
      `User Question: ${body.question}`,
      getLanguageDirective(language),
      'Answer concisely and accurately based strictly on the document and context above.',
    ].join('\n\n');

    parts.push({ text: prompt });

    const askConfig = {
      systemInstruction:
        'You are Baseera (بصيرة). Answer questions strictly grounded in the user document.',
    };

    let response;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: { parts },
        config: askConfig,
      });
    } catch (primaryErr) {
      if (isTransientBusyError(primaryErr)) {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            ...askConfig,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      } else {
        throw primaryErr;
      }
    }

    res.json({ answer: (response.text ?? '').trim() });
  } catch (err) {
    console.error('Ask endpoint error:', err);
    const clean = extractCleanError(err);
    res.status(clean.status).json({ error: clean.message, code: clean.code });
  }
});

app.post('/api/embed', async (req, res) => {
  const body = req.body as { text?: string };
  if (!body.text || typeof body.text !== 'string') {
    res.status(400).json({ error: 'Text is required for embedding.' });
    return;
  }

  try {
    const ai = getGenAIClient();
    const embedRes = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: body.text.slice(0, 6000),
      config: { outputDimensionality: 768 },
    });
    const vector = embedRes.embeddings?.[0]?.values || [];
    res.json({ embedding: vector.slice(0, 768) });
  } catch (err) {
    console.warn('Background embed error:', err);
    res.json({ embedding: [] });
  }
});

app.post('/api/search', async (req, res) => {
  const body = req.body as Partial<SearchRequestBody>;
  if (!body.query || !Array.isArray(body.documents)) {
    res.status(400).json({ error: 'Search query and documents list are required.' });
    return;
  }

  let ai: GoogleGenAI;
  try {
    ai = getGenAIClient();
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Server configuration error.' });
    return;
  }

  try {
    const queryEmbedRes = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: body.query.trim(),
      config: { outputDimensionality: 768 },
    });
    const queryVector = queryEmbedRes.embeddings?.[0]?.values;
    if (!queryVector || queryVector.length === 0) {
      throw new Error('Failed to generate query embedding.');
    }

    const scored = await Promise.all(
      body.documents.map(async (docItem) => {
        let docVector = docItem.embedding;
        if (!Array.isArray(docVector) || docVector.length === 0) {
          const fallbackText = `${docItem.title}\n${docItem.documentType}\n${docItem.whatIsThis}`.slice(0, 4000);
          try {
            const docEmbed = await ai.models.embedContent({
              model: 'gemini-embedding-2',
              contents: fallbackText,
              config: { outputDimensionality: 768 },
            });
            docVector = docEmbed.embeddings?.[0]?.values || [];
          } catch {
            docVector = [];
          }
        }
        const score = cosineSimilarity(queryVector, docVector || []);
        return { id: docItem.id, score };
      })
    );

    scored.sort((a, b) => b.score - a.score);
    res.json({ results: scored });
  } catch (err) {
    console.error('Search endpoint error:', err);
    const clean = extractCleanError(err);
    res.status(clean.status).json({ error: clean.message, code: clean.code });
  }
});

app.post('/api/tts', async (req, res) => {
  const body = req.body as { text?: string; language?: SupportedLanguage };
  const rawText = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
  if (!rawText) {
    res.status(400).json({ error: 'Text is required for speech synthesis.', code: 'BAD_REQUEST' });
    return;
  }

  const language: SupportedLanguage =
    body.language && ['ar', 'darija', 'fr', 'en'].includes(body.language)
      ? body.language
      : 'en';

  let ttsAi: GoogleGenAI;
  try {
    ttsAi = getTtsClient();
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Server configuration error.',
      code: 'SERVER_CONFIG_ERROR',
    });
    return;
  }

  const spokenText = rawText.slice(0, 2800);

  const synthesizeOnce = async () => {
    return ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: spokenText,
              speechMetadata: {
                style: getTtsStyle(language),
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });
  };

  try {
    let response;
    try {
      response = await synthesizeOnce();
    } catch (firstErr) {
      if (isTransientBusyError(firstErr)) {
        await sleep(750);
        try {
          response = await synthesizeOnce();
        } catch (secondErr) {
          if (isTransientBusyError(secondErr)) {
            await sleep(1400);
            response = await synthesizeOnce();
          } else {
            throw secondErr;
          }
        }
      } else {
        throw firstErr;
      }
    }

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error('Speech synthesis returned empty audio.');
    }

    const wavBuffer = Buffer.from(base64Audio, 'base64');
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(wavBuffer.byteLength));
    res.send(wavBuffer);
  } catch (err) {
    console.error('TTS endpoint error:', err);
    const clean = extractCleanError(err);
    res.status(clean.status).json({ error: clean.message, code: clean.code });
  }
});

async function startServer() {
  // Prevent non-Vercel previews from returning HTML for /_vercel/insights/* requests
  if (!process.env.VERCEL) {
    app.use('/_vercel', (_req, res) => {
      res.status(204).end();
    });
  }

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Baseera server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
