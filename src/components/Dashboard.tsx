import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  Eye,
  FileText,
  FileUp,
  Globe2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DocumentAnalysis,
  SearchMatch,
  SupportedLanguage,
} from '../types';
import { LANGUAGE_OPTIONS, TRANSLATIONS, isRtlLanguage } from '../i18n/translations';
import { UploadZone } from './UploadZone';
import { ResultCards } from './ResultCards';
import { LanguageSelector } from './LanguageSelector';

interface DashboardProps {
  language: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
}

const STORAGE_DOCS_KEY = 'baseera_documents_v1';
const MAX_SAVED_DOCS = 30;

function loadLocalDocuments(): DocumentAnalysis[] {
  try {
    const raw = localStorage.getItem(STORAGE_DOCS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DocumentAnalysis[]) : [];
  } catch {
    return [];
  }
}

function saveLocalDocuments(docs: DocumentAnalysis[]): void {
  try {
    localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(docs.slice(0, MAX_SAVED_DOCS)));
  } catch {
    try {
      const compact = docs.slice(0, 15).map((d, i) =>
        i > 5 ? { ...d, embedding: [] } : d
      );
      localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(compact));
    } catch {
      // Ignore if storage is disabled
    }
  }
}

async function prepareFileBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  const looksLikeImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|bmp)$/i.test(file.name);
  const isCompressibleImage =
    looksLikeImage &&
    file.type !== 'image/gif' &&
    !/\.heic$|\.heif$/i.test(file.name) &&
    file.size > 120 * 1024;

  if (isCompressibleImage) {
    try {
      const compressed = await new Promise<{ base64: string; mimeType: string }>((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);
          const maxDim = 1200;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context unavailable'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          const commaIdx = dataUrl.indexOf(',');
          resolve({
            base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
            mimeType: 'image/jpeg',
          });
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Image decode failed'));
        };
        img.src = objectUrl;
      });
      return compressed;
    } catch {
      // Fallback to raw file reading
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Could not read file contents.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve({
        base64: commaIdx >= 0 ? result.slice(commaIdx + 1) : result,
        mimeType: file.type,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function generateDocId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `doc_${Date.now()}_${random}`;
}

function buildGroundedContext(docItem: DocumentAnalysis): string {
  return [
    `Title: ${docItem.title}`,
    `Type: ${docItem.documentType}`,
    `Summary: ${docItem.whatIsThis}`,
    docItem.keyPoints.length ? `Key Points:\n- ${docItem.keyPoints.join('\n- ')}` : '',
    docItem.extractedFields.length
      ? `Details:\n${docItem.extractedFields.map((f) => `${f.label}: ${f.value}`).join('\n')}`
      : '',
    docItem.risksAndRedFlags.length
      ? `Risks:\n${docItem.risksAndRedFlags
          .map((r) => `${r.title} (${r.clauseReference}): ${r.explanation}`)
          .join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 12000);
}

export const Dashboard: React.FC<DashboardProps> = ({
  language,
  onSelectLanguage,
}) => {
  const t = TRANSLATIONS[language];
  const isRtl = isRtlLanguage(language);
  const currentLangLabel =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.nativeName || language;

  const [documents, setDocuments] = useState<DocumentAnalysis[]>(() => loadLocalDocuments());
  const [activeTab, setActiveTab] = useState<'analyze' | 'history'>('analyze');
  const [activeDoc, setActiveDoc] = useState<DocumentAnalysis | null>(null);
  const [sessionFileCache, setSessionFileCache] = useState<{
    fileBase64: string;
    mimeType: string;
  } | null>(null);
  const [lastSubmittedFile, setLastSubmittedFile] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [showLanguageModal, setShowLanguageModal] = useState(false);

  const quickCameraInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchMatches, setSearchMatches] = useState<Record<string, number> | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    saveLocalDocuments(documents);
  }, [documents]);

  const computeEmbeddingInBackground = (docItem: DocumentAnalysis) => {
    const summaryText = [
      `Title: ${docItem.title}`,
      `Type: ${docItem.documentType}`,
      `File: ${docItem.fileName}`,
      `Summary: ${docItem.whatIsThis}`,
      `Key Points: ${docItem.keyPoints.join(' | ')}`,
      `Extracted Data: ${docItem.extractedFields.map((f) => `${f.label}: ${f.value}`).join(' | ')}`,
      `Risks: ${docItem.risksAndRedFlags.map((r) => `${r.title}: ${r.explanation}`).join(' | ')}`,
    ]
      .join('\n')
      .slice(0, 6000);

    void fetch('/api/embed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: summaryText }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { embedding?: number[] } | null) => {
        if (data?.embedding && data.embedding.length > 0) {
          setDocuments((prev) =>
            prev.map((d) => (d.id === docItem.id ? { ...d, embedding: data.embedding! } : d))
          );
        }
      })
      .catch(() => {
        // Non-critical background embedding
      });
  };

  const handleFileSelected = async (file: File) => {
    setAnalyzeError(null);
    setLastSubmittedFile(file);
    setActiveTab('analyze');
    setIsAnalyzing(true);
    setActiveDoc(null);

    const executeNonStreamAnalyze = async (
      prepared: { base64: string; mimeType: string }
    ): Promise<DocumentAnalysis> => {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: prepared.mimeType,
          fileBase64: prepared.base64,
          fileSize: file.size,
          language,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<DocumentAnalysis> & {
        error?: string;
        code?: string;
      };
      if (!res.ok || !data.whatIsThis) {
        const isBusy = res.status === 503 || res.status === 429 || data.code === 'MODEL_BUSY';
        throw new Error(isBusy ? t.modelBusyError : data.error || t.analyzeErrorTitle);
      }
      return {
        id: generateDocId(),
        ownerId: 'local',
        fileName: file.name.slice(0, 250),
        mimeType: data.mimeType || prepared.mimeType || 'application/octet-stream',
        fileSize: file.size,
        language,
        title: String(data.title || file.name),
        documentType: String(data.documentType || 'Document'),
        whatIsThis: String(data.whatIsThis || ''),
        keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints : [],
        risksAndRedFlags: Array.isArray(data.risksAndRedFlags) ? data.risksAndRedFlags : [],
        actionPlan: Array.isArray(data.actionPlan) ? data.actionPlan : [],
        extractedFields: Array.isArray(data.extractedFields) ? data.extractedFields : [],
        groundedContext: String(data.groundedContext || ''),
        embedding: [],
        createdAtMillis: Date.now(),
      };
    };

    const executeAnalyzeStream = async (attempt: number): Promise<DocumentAnalysis> => {
      const prepared = await prepareFileBase64(file);
      const res = await fetch('/api/analyze-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: prepared.mimeType,
          fileBase64: prepared.base64,
          fileSize: file.size,
          language,
        }),
      });

      if (!res.ok || !res.body) {
        const errPayload = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
        const isBusy = res.status === 503 || res.status === 429 || errPayload.code === 'MODEL_BUSY';
        if (!isBusy) {
          return executeNonStreamAnalyze(prepared);
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 900));
          return executeAnalyzeStream(1);
        }
        throw new Error(t.modelBusyError);
      }

      const newId = generateDocId();
      let workingDoc: DocumentAnalysis = {
        id: newId,
        ownerId: 'local',
        fileName: file.name.slice(0, 250),
        mimeType: prepared.mimeType || 'application/octet-stream',
        fileSize: file.size,
        language,
        title: file.name,
        documentType: 'Document',
        whatIsThis: '',
        keyPoints: [],
        risksAndRedFlags: [],
        actionPlan: [],
        extractedFields: [],
        groundedContext: '',
        embedding: [],
        createdAtMillis: Date.now(),
      };

      setSessionFileCache({
        fileBase64: prepared.base64,
        mimeType: workingDoc.mimeType,
      });

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let streamError: { message: string; isBusy: boolean } | null = null;

      const processEventBlock = (block: string) => {
        let eventName = 'message';
        let dataLine = '';
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLine += line.slice(5).trim();
          }
        }
        if (!dataLine) return;

        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(dataLine) as Record<string, unknown>;
        } catch {
          return;
        }
        if (eventName === 'error') {
          const isBusy = payload.code === 'MODEL_BUSY';
          streamError = {
            isBusy,
            message: isBusy ? t.modelBusyError : String(payload.error || t.analyzeErrorTitle),
          };
          return;
        }
        if (eventName === 'done') {
          if (typeof payload.mimeType === 'string') {
            workingDoc = { ...workingDoc, mimeType: payload.mimeType };
          }
          return;
        }
        if (eventName === 'item') {
          const itemType = String(payload.type || '');
          if (itemType === 'summary') {
            workingDoc = {
              ...workingDoc,
              title: String(payload.title || file.name).slice(0, 290),
              documentType: String(payload.documentType || 'Document').slice(0, 115),
              whatIsThis: String(payload.whatIsThis || '').slice(0, 7800),
            };
          } else if (itemType === 'keyPoint' && payload.text) {
            workingDoc = {
              ...workingDoc,
              keyPoints: [...workingDoc.keyPoints, String(payload.text).slice(0, 780)],
            };
          } else if (itemType === 'risk') {
            const sev = payload.severity;
            workingDoc = {
              ...workingDoc,
              risksAndRedFlags: [
                ...workingDoc.risksAndRedFlags,
                {
                  severity: sev === 'high' || sev === 'medium' || sev === 'low' ? sev : 'medium',
                  title: String(payload.title || '').slice(0, 220),
                  explanation: String(payload.explanation || '').slice(0, 1200),
                  clauseReference: String(payload.clauseReference || '').slice(0, 180),
                },
              ],
            };
          } else if (itemType === 'action') {
            const pri = payload.priority;
            workingDoc = {
              ...workingDoc,
              actionPlan: [
                ...workingDoc.actionPlan,
                {
                  stepNumber: Number(payload.stepNumber) || workingDoc.actionPlan.length + 1,
                  action: String(payload.action || '').slice(0, 1000),
                  priority: pri === 'immediate' || pri === 'soon' || pri === 'optional' ? pri : 'soon',
                  deadlineHint: String(payload.deadlineHint || '').slice(0, 160),
                },
              ],
            };
          } else if (itemType === 'field' && payload.label) {
            workingDoc = {
              ...workingDoc,
              extractedFields: [
                ...workingDoc.extractedFields,
                {
                  label: String(payload.label || '').slice(0, 140),
                  value: String(payload.value || '').slice(0, 400),
                },
              ],
            };
          }

          workingDoc = {
            ...workingDoc,
            groundedContext: buildGroundedContext(workingDoc),
          };
          setActiveDoc(workingDoc);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const blocks = sseBuffer.split(/\r?\n\r?\n/);
        sseBuffer = blocks.pop() ?? '';
        for (const block of blocks) {
          if (block.trim()) {
            processEventBlock(block);
          }
        }
      }

      if (sseBuffer.trim()) {
        processEventBlock(sseBuffer);
      }

      if (streamError) {
        const { isBusy, message } = streamError as { isBusy: boolean; message: string };
        if (isBusy && attempt === 0) {
          await new Promise((r) => setTimeout(r, 900));
          return executeAnalyzeStream(1);
        }
        if (!isBusy) {
          return executeNonStreamAnalyze(prepared);
        }
        throw new Error(message);
      }

      if (!workingDoc.whatIsThis) {
        return executeNonStreamAnalyze(prepared);
      }

      return workingDoc;
    };

    try {
      const workingDoc = await executeAnalyzeStream(0);
      setActiveDoc(workingDoc);
      setDocuments((prev) => [workingDoc, ...prev]);
      computeEmbeddingInBackground(workingDoc);
    } catch (err) {
      setActiveDoc(null);
      setAnalyzeError(err instanceof Error ? err.message : t.analyzeErrorTitle);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDeleteDocument = (e: React.MouseEvent, docId: string) => {
    e.stopPropagation();
    setDocuments((prev) => prev.filter((item) => item.id !== docId));
    if (activeDoc?.id === docId) {
      setActiveDoc(null);
      setSessionFileCache(null);
    }
  };

  const handleSmartSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchMatches(null);
      setSearchError(null);
      return;
    }
    if (documents.length === 0) return;

    setIsSearching(true);
    setSearchError(null);
    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          documents: documents.map((d) => ({
            id: d.id,
            title: d.title,
            documentType: d.documentType,
            whatIsThis: d.whatIsThis,
            embedding: d.embedding,
          })),
        }),
      });
      const data = (await res.json()) as { results?: SearchMatch[]; error?: string };
      if (!res.ok || !data.results) {
        throw new Error(data.error || t.modelBusyError);
      }

      const map: Record<string, number> = {};
      for (const item of data.results) {
        map[item.id] = item.score;
      }
      setSearchMatches(map);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : t.modelBusyError);
    } finally {
      setIsSearching(false);
    }
  };

  const displayedDocuments = useMemo(() => {
    if (!searchMatches) return documents;
    return [...documents].sort((a, b) => (searchMatches[b.id] ?? 0) - (searchMatches[a.id] ?? 0));
  }, [documents, searchMatches]);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-dvh bg-[#fcfdff] text-[#0d1a32] flex flex-col pb-20 md:pb-0"
    >
      <input
        ref={quickCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void handleFileSelected(picked);
          e.target.value = '';
        }}
      />

      <header className="w-full bg-white/95 backdrop-blur-md border-b border-[#dce2e9] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => {
              setActiveTab('analyze');
              setActiveDoc(null);
              setSessionFileCache(null);
              setAnalyzeError(null);
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-xl bg-[#122d62] text-[#dcab53]"
            >
              <Eye className="size-4" />
            </span>
            <span className="flex items-baseline gap-1.5 font-display text-base font-semibold text-[#0d1a32]">
              <span>Baseera</span>
              <span className="text-[#dcab53]" lang="ar">بصيرة</span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-1 p-1 bg-[#f0f4f9] rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('analyze')}
              className={`px-4 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'analyze'
                  ? 'bg-white text-[#122d62] shadow-xs'
                  : 'text-[#545e6f] hover:text-[#0d1a32]'
              }`}
            >
              {t.navWorkspace}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-4 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-[#122d62] shadow-xs'
                  : 'text-[#545e6f] hover:text-[#0d1a32]'
              }`}
            >
              {t.navHistory} ({documents.length})
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setShowLanguageModal(true)}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 text-xs sm:text-sm font-medium text-[#122d62] bg-[#edf2f9] border border-[#dce2e9] hover:border-[#dcab53] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe2 className="w-4 h-4 text-[#dcab53]" />
            <span>{currentLangLabel}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        {activeTab === 'analyze' && (
          <section className="space-y-6">
            {!activeDoc && !isAnalyzing && (
              <p className="text-sm sm:text-base text-[#545e6f] leading-relaxed">
                {t.dashboardSubtitle}
              </p>
            )}

            {!activeDoc && !isAnalyzing && (
              <UploadZone
                language={language}
                isAnalyzing={isAnalyzing}
                onFileSelected={(file) => void handleFileSelected(file)}
                errorMessage={analyzeError}
                canRetry={Boolean(lastSubmittedFile)}
                onRetry={() => {
                  if (lastSubmittedFile) void handleFileSelected(lastSubmittedFile);
                }}
              />
            )}

            {(isAnalyzing || activeDoc) && (
              <ResultCards
                key={activeDoc?.id || 'loading'}
                document={activeDoc}
                isAnalyzing={isAnalyzing}
                language={language}
                sessionFileCache={sessionFileCache}
                onStartNew={() => {
                  setActiveDoc(null);
                  setSessionFileCache(null);
                  setAnalyzeError(null);
                }}
              />
            )}

            {!activeDoc && !isAnalyzing && documents.length > 0 && (
              <div className="pt-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-base font-semibold text-[#0d1a32] flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#dcab53]" />
                    <span>{t.historyTitle}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="text-xs sm:text-sm font-medium text-[#122d62] hover:underline cursor-pointer"
                  >
                    {t.navHistory} ({documents.length})
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {documents.slice(0, 3).map((docItem) => (
                    <button
                      key={docItem.id}
                      type="button"
                      onClick={() => {
                        setActiveDoc(docItem);
                        setSessionFileCache(null);
                      }}
                      className="text-start bg-white border border-[#dce2e9] hover:border-[#122d62]/60 rounded-2xl p-5 transition-colors cursor-pointer"
                    >
                      <p className="font-display text-sm font-semibold text-[#0d1a32] line-clamp-1 mb-1">
                        {docItem.title}
                      </p>
                      <p className="text-xs text-[#dcab53] font-medium mb-2">
                        {docItem.documentType}
                      </p>
                      <p className="text-xs text-[#545e6f] line-clamp-2 leading-relaxed">
                        {docItem.whatIsThis}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'history' && (
          <section className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-[#dcab53]" />
                <h1 className="font-display text-xl font-semibold text-[#0d1a32]">
                  {t.historyTitle}
                </h1>
              </div>

              {documents.length > 0 && (
                <form
                  onSubmit={(e) => void handleSmartSearch(e)}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto lg:min-w-[440px]"
                >
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-[#545e6f] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (!e.target.value.trim()) {
                          setSearchMatches(null);
                        }
                      }}
                      placeholder={t.searchPlaceholder}
                      className="w-full min-h-[44px] ps-9 pe-3 py-2 text-sm bg-white border border-[#dce2e9] rounded-xl text-[#0d1a32] placeholder:text-[#545e6f]/60 focus:outline-none focus:border-[#122d62]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearching || !searchQuery.trim()}
                    className="min-h-[44px] px-4 py-2 text-sm font-medium text-[#fafcfe] bg-[#122d62] hover:bg-[#1b2f6b] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isSearching ? t.searching : t.searchButton}
                  </button>
                  {searchMatches && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchMatches(null);
                        setSearchError(null);
                      }}
                      className="inline-flex items-center gap-1 min-h-[44px] px-3 py-2 text-sm font-medium text-[#545e6f] hover:text-[#0d1a32] bg-white border border-[#dce2e9] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t.clearSearch}</span>
                    </button>
                  )}
                </form>
              )}
            </div>

            {searchError && (
              <p role="alert" className="text-sm text-[#cc2827]">
                {searchError}
              </p>
            )}

            {documents.length === 0 ? (
              <div className="bg-white border border-[#dce2e9] rounded-2xl p-10 text-center">
                <FileText className="w-8 h-8 text-[#545e6f]/40 mx-auto mb-3" />
                <p className="font-display text-base font-semibold text-[#0d1a32] mb-1">
                  {t.historyEmpty}
                </p>
                <p className="text-sm text-[#545e6f] max-w-md mx-auto mb-5">
                  {t.historyEmptyHint}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('analyze')}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-[#fafcfe] bg-[#122d62] rounded-xl cursor-pointer"
                >
                  <FileUp className="w-4 h-4 text-[#dcab53]" />
                  <span>{t.navWorkspace}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {displayedDocuments.map((docItem) => {
                  const matchScore = searchMatches ? searchMatches[docItem.id] : undefined;
                  const matchPercent =
                    typeof matchScore === 'number'
                      ? Math.max(0, Math.min(99, Math.round(matchScore * 100)))
                      : null;
                  const dateLabel = docItem.createdAtMillis
                    ? new Intl.DateTimeFormat(
                        isRtl ? 'ar-MA' : language === 'fr' ? 'fr-FR' : 'en-US',
                        { dateStyle: 'medium' }
                      ).format(new Date(docItem.createdAtMillis))
                    : '';

                  return (
                    <div
                      key={docItem.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setActiveDoc(docItem);
                        setSessionFileCache(null);
                        setActiveTab('analyze');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveDoc(docItem);
                          setSessionFileCache(null);
                          setActiveTab('analyze');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className="text-start bg-white border border-[#dce2e9] hover:border-[#122d62]/60 rounded-2xl p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#dcab53]/50"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <h3 className="font-display text-base font-semibold text-[#0d1a32] line-clamp-1">
                            {docItem.title}
                          </h3>
                          <button
                            type="button"
                            aria-label={t.deleteDocument}
                            onClick={(e) => handleDeleteDocument(e, docItem.id)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#545e6f] hover:text-[#cc2827] rounded-lg transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#545e6f] mb-3">
                          <span className="text-[#dcab53] font-medium">{docItem.documentType}</span>
                          {dateLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{dateLabel}</span>
                            </>
                          )}
                          {matchPercent !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular font-semibold text-[#122d62]">
                                {t.matchScoreLabel}: {matchPercent}%
                              </span>
                            </>
                          )}
                        </div>

                        <p className="text-sm text-[#545e6f] line-clamp-2 leading-relaxed">
                          {docItem.whatIsThis}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#f0f4f9] flex items-center justify-between text-xs text-[#545e6f]">
                        <span className="truncate max-w-[180px]">{docItem.fileName}</span>
                        <span className="font-mono-tabular shrink-0">
                          {docItem.risksAndRedFlags.length} {t.cardRisks.split(' ')[0]}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      <nav
        aria-label="App Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#dce2e9] grid grid-cols-4 h-14"
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab('analyze');
            setActiveDoc(null);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            activeTab === 'analyze' ? 'text-[#122d62]' : 'text-[#545e6f]'
          }`}
        >
          <FileUp className="w-5 h-5" />
          <span>{t.navWorkspace}</span>
        </button>

        <button
          type="button"
          onClick={() => quickCameraInputRef.current?.click()}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#122d62] cursor-pointer"
        >
          <Camera className="w-5 h-5 text-[#dcab53]" />
          <span>{t.uploadCamera}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            activeTab === 'history' ? 'text-[#122d62]' : 'text-[#545e6f]'
          }`}
        >
          <Clock className="w-5 h-5" />
          <span>{t.navHistory}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLanguageModal(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#545e6f] cursor-pointer"
        >
          <Globe2 className="w-5 h-5" />
          <span>{t.changeLanguage}</span>
        </button>
      </nav>

      {showLanguageModal && (
        <LanguageSelector
          mode="modal"
          currentLanguage={language}
          onSelectLanguage={onSelectLanguage}
          onClose={() => setShowLanguageModal(false)}
        />
      )}
    </div>
  );
};
