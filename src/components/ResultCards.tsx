import React, { useState } from 'react';
import {
  FileText,
  ShieldAlert,
  ListChecks,
  CheckSquare,
  Square,
  AlertTriangle,
  Info,
  Send,
  Plus,
  Table2,
  MessageSquare,
} from 'lucide-react';
import { DocumentAnalysis, SupportedLanguage } from '../types';
import { TRANSLATIONS, isRtlLanguage } from '../i18n/translations';
import { SpeechPlayer } from './SpeechPlayer';

interface ResultCardsProps {
  document: DocumentAnalysis | null;
  isAnalyzing: boolean;
  language: SupportedLanguage;
  sessionFileCache: { fileBase64: string; mimeType: string } | null;
  onStartNew: () => void;
}

interface QaTurn {
  question: string;
  answer: string;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const ResultCards: React.FC<ResultCardsProps> = ({
  document,
  isAnalyzing,
  language,
  sessionFileCache,
  onStartNew,
}) => {
  const t = TRANSLATIONS[language];
  const isRtl = isRtlLanguage(language);

  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [qaHistory, setQaHistory] = useState<QaTurn[]>([]);
  const [qaError, setQaError] = useState<string | null>(null);

  if (isAnalyzing && (!document || !document.whatIsThis)) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label={t.analyzingTitle}>
        <div className="bg-white border border-[#dce2e9] rounded-2xl p-6 sm:p-8">
          <p className="font-display text-lg font-semibold text-[#0d1a32] mb-1">
            {t.analyzingTitle}
          </p>
          <p className="text-sm text-[#545e6f]">{t.analyzingSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-[#dce2e9] rounded-2xl p-6 space-y-4 animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#edf2f9]" />
                <div className="h-5 w-36 bg-[#edf2f9] rounded" />
              </div>
              <div className="space-y-2.5 pt-2">
                <div className="h-3.5 w-full bg-[#f0f4f9] rounded" />
                <div className="h-3.5 w-5/6 bg-[#f0f4f9] rounded" />
                <div className="h-3.5 w-4/6 bg-[#f0f4f9] rounded" />
              </div>
              <div className="pt-4 border-t border-[#f0f4f9] space-y-2.5">
                <div className="h-3.5 w-full bg-[#f0f4f9] rounded" />
                <div className="h-3.5 w-3/4 bg-[#f0f4f9] rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!document) {
    return null;
  }

  const toggleStep = (stepNumber: number) => {
    setCheckedSteps((prev) => ({
      ...prev,
      [stepNumber]: !prev[stepNumber],
    }));
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || isAsking) return;

    setIsAsking(true);
    setQaError(null);
    setQuestion('');

    const turnIndex = qaHistory.length;
    setQaHistory((prev) => [...prev, { question: trimmed, answer: '' }]);

    try {
      const res = await fetch('/api/ask-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          language,
          documentTitle: document.title,
          groundedContext: document.groundedContext,
          fileBase64: sessionFileCache?.fileBase64,
          mimeType: sessionFileCache?.mimeType,
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error(t.modelBusyError);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let fullAnswer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const blocks = sseBuffer.split('\n\n');
        sseBuffer = blocks.pop() ?? '';
        for (const block of blocks) {
          let eventName = 'message';
          let dataLine = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
          }
          if (!dataLine) continue;
          const payload = JSON.parse(dataLine) as { text?: string; error?: string; code?: string };
          if (eventName === 'error') {
            throw new Error(payload.code === 'MODEL_BUSY' ? t.modelBusyError : payload.error || t.modelBusyError);
          }
          if (eventName === 'chunk' && payload.text) {
            fullAnswer += payload.text;
            setQaHistory((prev) =>
              prev.map((item, idx) => (idx === turnIndex ? { ...item, answer: fullAnswer } : item))
            );
          }
        }
      }
    } catch (err) {
      setQaError(err instanceof Error ? err.message : t.modelBusyError);
      setQaHistory((prev) => prev.filter((_, idx) => idx !== turnIndex || prev[idx].answer.length > 0));
    } finally {
      setIsAsking(false);
    }
  };

  const formattedDate = document.createdAtMillis
    ? new Intl.DateTimeFormat(isRtl ? 'ar-MA' : language === 'fr' ? 'fr-FR' : 'en-US', {
        dateStyle: 'medium',
      }).format(new Date(document.createdAtMillis))
    : '';

  return (
    <div className="space-y-8">
      {/* Document Header */}
      <div className="bg-white border border-[#dce2e9] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0d1a32] mb-2 truncate">
            {document.title}
          </h2>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#545e6f]">
            <span className="font-medium text-[#dcab53]">{document.documentType}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[220px]">{document.fileName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{formatFileSize(document.fileSize)}</span>
            {formattedDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{formattedDate}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onStartNew}
          disabled={isAnalyzing}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-medium text-[#122d62] bg-[#edf2f9] hover:bg-[#dce2e9]/60 border border-[#dce2e9] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-4 h-4 text-[#dcab53]" />
          <span>{t.newAnalysis}</span>
        </button>
      </div>

      {/* Text-to-Speech Audio Player */}
      <SpeechPlayer document={document} language={language} disabled={isAnalyzing} />

      {/* 3 Distinct Result Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Card 1: What is this? */}
        <article className="bg-white border border-[#dce2e9] rounded-2xl p-6 sm:p-7 flex flex-col">
          <div className="flex items-center gap-3 pb-4 border-b border-[#f0f4f9] mb-5">
            <div className="w-9 h-9 rounded-xl bg-[#edf2f9] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-[#122d62]" />
            </div>
            <h3 className="font-display text-lg font-semibold text-[#0d1a32]">
              {t.cardWhatIsThis}
            </h3>
          </div>

          <p className="text-sm sm:text-[15px] text-[#0d1a32]/85 leading-relaxed mb-6">
            {document.whatIsThis}
          </p>

          {document.keyPoints.length > 0 ? (
            <div className="mt-auto pt-5 border-t border-[#f0f4f9]">
              <h4 className="font-display text-xs font-semibold text-[#545e6f] mb-3">
                {t.cardKeyPoints}
              </h4>
              <ul className="space-y-2.5">
                {document.keyPoints.map((point, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm text-[#0d1a32]/85 leading-relaxed"
                  >
                    <span className="font-mono-tabular text-xs font-semibold text-[#dcab53] mt-0.5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : isAnalyzing ? (
            <div className="mt-auto pt-5 border-t border-[#f0f4f9] space-y-2 animate-pulse">
              <div className="h-3 w-4/5 bg-[#f0f4f9] rounded" />
              <div className="h-3 w-3/5 bg-[#f0f4f9] rounded" />
            </div>
          ) : null}
        </article>

        {/* Card 2: Risks & Red Flags */}
        <article className="bg-white border border-[#dce2e9] rounded-2xl p-6 sm:p-7 flex flex-col">
          <div className="flex items-center gap-3 pb-4 border-b border-[#f0f4f9] mb-5">
            <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-[#cc2827]" />
            </div>
            <h3 className="font-display text-lg font-semibold text-[#0d1a32]">
              {t.cardRisks}
            </h3>
          </div>

          {document.risksAndRedFlags.length === 0 ? (
            isAnalyzing ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-3.5 w-32 bg-[#edf2f9] rounded" />
                <div className="h-3.5 w-full bg-[#f0f4f9] rounded" />
                <div className="h-3.5 w-4/5 bg-[#f0f4f9] rounded" />
              </div>
            ) : (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-emerald-900 text-sm">
                <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{t.noRisksFound}</p>
              </div>
            )
          ) : (
            <div className="divide-y divide-[#f0f4f9]">
              {document.risksAndRedFlags.map((risk, idx) => {
                const isHigh = risk.severity === 'high';
                const isMed = risk.severity === 'medium';
                const severityText = isHigh
                  ? t.severityHigh
                  : isMed
                  ? t.severityMedium
                  : t.severityLow;
                const severityColor = isHigh
                  ? 'text-[#cc2827]'
                  : isMed
                  ? 'text-amber-700'
                  : 'text-[#545e6f]';

                return (
                  <div key={idx} className="py-4 first:pt-0 last:pb-0">
                    <div className={`flex items-center gap-1.5 text-xs font-semibold mb-1.5 ${severityColor}`}>
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{severityText}</span>
                      {risk.clauseReference && (
                        <>
                          <span className="text-[#dce2e9]" aria-hidden="true">·</span>
                          <span className="text-[#545e6f] font-normal">
                            {t.clauseLabel}: {risk.clauseReference}
                          </span>
                        </>
                      )}
                    </div>
                    <h4 className="font-display text-sm font-semibold text-[#0d1a32] mb-1">
                      {risk.title}
                    </h4>
                    <p className="text-sm text-[#545e6f] leading-relaxed">
                      {risk.explanation}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        {/* Card 3: Action Plan */}
        <article className="bg-white border border-[#dce2e9] rounded-2xl p-6 sm:p-7 flex flex-col">
          <div className="flex items-center gap-3 pb-4 border-b border-[#f0f4f9] mb-5">
            <div className="w-9 h-9 rounded-xl bg-[#dcab53]/15 flex items-center justify-center shrink-0">
              <ListChecks className="w-5 h-5 text-[#122d62]" />
            </div>
            <h3 className="font-display text-lg font-semibold text-[#0d1a32]">
              {t.cardActionPlan}
            </h3>
          </div>

          {document.actionPlan.length === 0 && isAnalyzing ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-3.5 w-28 bg-[#edf2f9] rounded" />
              <div className="h-3.5 w-full bg-[#f0f4f9] rounded" />
              <div className="h-3.5 w-3/4 bg-[#f0f4f9] rounded" />
            </div>
          ) : (
            <div className="divide-y divide-[#f0f4f9]">
              {document.actionPlan.map((step, idx) => {
                const stepId = step.stepNumber || idx + 1;
                const isDone = Boolean(checkedSteps[stepId]);
                const priorityLabel =
                  step.priority === 'immediate'
                    ? t.priorityImmediate
                    : step.priority === 'soon'
                    ? t.prioritySoon
                    : t.priorityOptional;
                const priorityColor =
                  step.priority === 'immediate'
                    ? 'text-[#122d62]'
                    : step.priority === 'soon'
                    ? 'text-[#dcab53]'
                    : 'text-[#545e6f]';

                return (
                  <div key={stepId} className="py-3.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => toggleStep(stepId)}
                      className="w-full text-start flex items-start gap-3 group cursor-pointer"
                    >
                      <span className="mt-0.5 shrink-0 text-[#545e6f] group-hover:text-[#122d62] transition-colors">
                        {isDone ? (
                          <CheckSquare className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                          <span className={`font-semibold ${priorityColor}`}>
                            {priorityLabel}
                          </span>
                          {step.deadlineHint && (
                            <>
                              <span className="text-[#dce2e9]" aria-hidden="true">·</span>
                              <span className="text-[#545e6f] font-mono-tabular">
                                {step.deadlineHint}
                              </span>
                            </>
                          )}
                        </div>
                        <p
                          className={`text-sm leading-relaxed ${
                            isDone ? 'line-through text-[#545e6f]/60' : 'text-[#0d1a32]/85'
                          }`}
                        >
                          {step.action}
                        </p>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </div>

      {/* Extracted Data & Grounded Follow-up Q&A */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {document.extractedFields.length > 0 && (
          <section className="lg:col-span-5 bg-white border border-[#dce2e9] rounded-2xl p-6">
            <div className="flex items-center gap-2.5 pb-4 border-b border-[#f0f4f9] mb-4">
              <Table2 className="w-4 h-4 text-[#122d62]" />
              <h3 className="font-display text-base font-semibold text-[#0d1a32]">
                {t.cardExtractedData}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#dce2e9] text-xs text-[#545e6f]">
                    <th className="py-2 text-start font-medium">{t.fieldLabel}</th>
                    <th className="py-2 text-end font-medium">{t.fieldValue}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f4f9]">
                  {document.extractedFields.map((field, idx) => (
                    <tr key={idx} className="hover:bg-[#fcfdff]">
                      <td className="py-2.5 pe-3 text-[#545e6f] align-top">{field.label}</td>
                      <td className="py-2.5 text-end font-medium text-[#0d1a32] tabular-nums align-top">
                        {field.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section
          className={`${
            document.extractedFields.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
          } bg-white border border-[#dce2e9] rounded-2xl p-6 flex flex-col`}
        >
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#f0f4f9] mb-4">
            <MessageSquare className="w-4 h-4 text-[#dcab53]" />
            <h3 className="font-display text-base font-semibold text-[#0d1a32]">
              {t.askTitle}
            </h3>
          </div>

          {qaHistory.length > 0 && (
            <div className="space-y-4 mb-5 max-h-80 overflow-y-auto pe-1">
              {qaHistory.map((turn, idx) => (
                <div key={idx} className="space-y-2 pb-4 border-b border-[#f0f4f9] last:border-b-0">
                  <p className="text-sm font-semibold text-[#0d1a32]">{turn.question}</p>
                  <p className="text-sm text-[#0d1a32]/85 leading-relaxed whitespace-pre-line">
                    {turn.answer || '...'}
                  </p>
                </div>
              ))}
            </div>
          )}

          {qaError && (
            <p role="alert" className="text-xs text-[#cc2827] mb-3">
              {qaError}
            </p>
          )}

          <form onSubmit={(e) => void handleAsk(e)} className="mt-auto flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t.askPlaceholder}
              className="flex-1 min-h-[44px] px-4 py-2.5 text-sm bg-[#f0f4f9] border border-[#dce2e9] rounded-xl text-[#0d1a32] placeholder:text-[#545e6f]/60 focus:outline-none focus:border-[#122d62] focus:bg-white transition-colors"
            />
            <button
              type="submit"
              disabled={isAsking || !question.trim()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-[#fafcfe] bg-[#122d62] hover:bg-[#1b2f6b] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5 text-[#dcab53]" />
              <span>{isAsking ? t.askingButton : t.askButton}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
