import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, Play, Pause, Square, RotateCcw, Loader2 } from 'lucide-react';
import { DocumentAnalysis, SupportedLanguage } from '../types';
import { TRANSLATIONS } from '../i18n/translations';

type AudioScope = 'all' | 'summary' | 'risks' | 'actionPlan';
type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused';

interface SpeechSegment {
  sectionLabel: string;
  text: string;
}

interface SpeechPlayerProps {
  document: DocumentAnalysis;
  language: SupportedLanguage;
  disabled?: boolean;
}

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;

function splitIntoFastSegments(
  sectionLabel: string,
  rawText: string,
  maxLength = 420
): SpeechSegment[] {
  const cleaned = rawText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLength) {
    return [{ sectionLabel, text: cleaned }];
  }

  const sentences = cleaned.split(/(?<=[.!?؟،؛])\s+/);
  const result: SpeechSegment[] = [];
  let buffer = '';

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (buffer && buffer.length + sentence.length + 1 > maxLength) {
      result.push({ sectionLabel, text: buffer.trim() });
      buffer = sentence;
    } else {
      buffer = buffer ? `${buffer} ${sentence}` : sentence;
    }
  }

  if (buffer.trim()) {
    result.push({ sectionLabel, text: buffer.trim() });
  }

  return result;
}

export const SpeechPlayer: React.FC<SpeechPlayerProps> = ({
  document,
  language,
  disabled = false,
}) => {
  const t = TRANSLATIONS[language];
  const isAudioSupported = typeof window !== 'undefined' && typeof Audio !== 'undefined';

  const [scope, setScope] = useState<AudioScope>('all');
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [rate, setRate] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [activeIndex, setActiveIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlCacheRef = useRef<Map<string, string>>(new Map());
  const pendingFetchRef = useRef<Map<string, Promise<string>>>(new Map());
  const abortControllerRef = useRef<AbortController | null>(null);
  const sessionRef = useRef(0);
  const rateRef = useRef<(typeof SPEED_OPTIONS)[number]>(1);

  rateRef.current = rate;

  const segments = useMemo<SpeechSegment[]>(() => {
    const list: SpeechSegment[] = [];
    const includeSummary = scope === 'all' || scope === 'summary';
    const includeRisks = scope === 'all' || scope === 'risks';
    const includeActionPlan = scope === 'all' || scope === 'actionPlan';
    const includeDetails = scope === 'all';

    if (includeSummary) {
      const summaryParts: string[] = [];
      if (document.title?.trim()) summaryParts.push(document.title.trim());
      if (document.whatIsThis?.trim()) summaryParts.push(document.whatIsThis.trim());
      if (document.keyPoints?.length) {
        summaryParts.push(`${t.cardKeyPoints}: ${document.keyPoints.join('. ')}`);
      }
      if (summaryParts.length > 0) {
        list.push(...splitIntoFastSegments(t.cardWhatIsThis, summaryParts.join('. ')));
      }
    }

    if (includeRisks && document.risksAndRedFlags?.length) {
      const riskItems = document.risksAndRedFlags.map((risk) => {
        const sevLabel =
          risk.severity === 'high'
            ? t.severityHigh
            : risk.severity === 'medium'
            ? t.severityMedium
            : t.severityLow;
        return `${sevLabel}: ${risk.title}. ${risk.explanation}`;
      });
      list.push(
        ...splitIntoFastSegments(
          t.cardRisks,
          `${t.cardRisks}. ${riskItems.join(' ')}`
        )
      );
    }

    if (includeActionPlan && document.actionPlan?.length) {
      const stepItems = document.actionPlan.map((step, idx) => {
        const stepNum = step.stepNumber || idx + 1;
        const deadline =
          step.deadlineHint && step.deadlineHint !== 'N/A' ? ` (${step.deadlineHint})` : '';
        return `${t.audioStepLabel} ${stepNum}: ${step.action}${deadline}.`;
      });
      list.push(
        ...splitIntoFastSegments(
          t.cardActionPlan,
          `${t.cardActionPlan}. ${stepItems.join(' ')}`
        )
      );
    }

    if (includeDetails && document.extractedFields?.length) {
      const fieldItems = document.extractedFields
        .slice(0, 8)
        .map((field) => `${field.label}: ${field.value}.`);
      list.push(
        ...splitIntoFastSegments(
          t.cardExtractedData,
          `${t.cardExtractedData}. ${fieldItems.join(' ')}`
        )
      );
    }

    return list;
  }, [document, scope, t]);

  const stopPlayback = useCallback(() => {
    sessionRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    setStatus('idle');
    setActiveIndex(0);
    setErrorMsg(null);
  }, []);

  // Clean up audio element & cached Blob URLs when document, language, or unmount occurs
  useEffect(() => {
    stopPlayback();

    return () => {
      sessionRef.current += 1;
      abortControllerRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      for (const url of audioUrlCacheRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      audioUrlCacheRef.current.clear();
      pendingFetchRef.current.clear();
    };
  }, [document.id, language, stopPlayback]);

  const fetchAudioUrl = useCallback(
    async (text: string, signal?: AbortSignal): Promise<string> => {
      const cacheKey = `${document.id}::${language}::${text}`;
      const cached = audioUrlCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const existingPromise = pendingFetchRef.current.get(cacheKey);
      if (existingPromise) return existingPromise;

      const fetchPromise = (async () => {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, language }),
          signal,
        });

        if (!res.ok) {
          let message = t.audioError;
          try {
            const errJson = (await res.json()) as { error?: string; code?: string };
            if (errJson.code === 'MODEL_BUSY') {
              message = t.modelBusyError;
            } else if (errJson.error) {
              message = errJson.error;
            }
          } catch {
            // Keep default message
          }
          throw new Error(message);
        }

        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        audioUrlCacheRef.current.set(cacheKey, objectUrl);
        return objectUrl;
      })();

      pendingFetchRef.current.set(cacheKey, fetchPromise);
      try {
        return await fetchPromise;
      } finally {
        pendingFetchRef.current.delete(cacheKey);
      }
    },
    [document.id, language, t.audioError, t.modelBusyError]
  );

  const playSegmentAt = useCallback(
    async (index: number) => {
      if (!isAudioSupported || disabled || segments.length === 0) return;

      if (index >= segments.length) {
        setStatus('idle');
        setActiveIndex(0);
        return;
      }

      const sessionToken = ++sessionRef.current;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setErrorMsg(null);
      setActiveIndex(index);
      setStatus('loading');

      try {
        const audioUrl = await fetchAudioUrl(segments[index].text, controller.signal);
        if (sessionRef.current !== sessionToken) return;

        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        const audio = audioRef.current;
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.src = audioUrl;
        audio.playbackRate = rateRef.current;

        audio.onended = () => {
          if (sessionRef.current !== sessionToken) return;
          void playSegmentAt(index + 1);
        };

        audio.onerror = () => {
          if (sessionRef.current !== sessionToken) return;
          setErrorMsg(t.audioError);
          setStatus('idle');
        };

        await audio.play();
        if (sessionRef.current !== sessionToken) {
          audio.pause();
          return;
        }

        setStatus('playing');

        // Stagger prefetch of next segment cleanly so we don't burst concurrent TTS calls
        if (index + 1 < segments.length) {
          window.setTimeout(() => {
            if (sessionRef.current === sessionToken) {
              void fetchAudioUrl(segments[index + 1].text).catch(() => undefined);
            }
          }, 800);
        }
      } catch (err) {
        if (controller.signal.aborted || sessionRef.current !== sessionToken) {
          return;
        }
        setErrorMsg(err instanceof Error ? err.message : t.audioError);
        setStatus('idle');
      }
    },
    [disabled, fetchAudioUrl, isAudioSupported, segments, t.audioError]
  );

  const handlePlayPause = () => {
    if (!isAudioSupported || disabled || segments.length === 0) return;

    if (status === 'loading') {
      stopPlayback();
      return;
    }

    if (status === 'playing' && audioRef.current) {
      audioRef.current.pause();
      setStatus('paused');
      return;
    }

    if (status === 'paused' && audioRef.current) {
      audioRef.current.playbackRate = rateRef.current;
      void audioRef.current.play().then(() => {
        setStatus('playing');
      });
      return;
    }

    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    // Synchronously unlock audio playback on mobile browsers during the user gesture
    try {
      audioRef.current.src =
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      void audioRef.current.play().catch(() => undefined);
    } catch {
      // Ignore if browser rejects silent prime
    }

    void playSegmentAt(0);
  };

  const handleScopeChange = (nextScope: AudioScope) => {
    if (nextScope === scope) return;
    stopPlayback();
    setScope(nextScope);
  };

  const handleSpeedCycle = () => {
    const currentIdx = SPEED_OPTIONS.indexOf(rate);
    const nextRate = SPEED_OPTIONS[(currentIdx + 1) % SPEED_OPTIONS.length];
    setRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const hasSummary = Boolean(document.whatIsThis?.trim());
  const hasRisks = Boolean(document.risksAndRedFlags?.length);
  const hasActionPlan = Boolean(document.actionPlan?.length);

  if (!hasSummary && !hasRisks && !hasActionPlan) {
    return null;
  }

  const progressPercent =
    status === 'idle' || segments.length === 0
      ? 0
      : Math.round(((activeIndex + 1) / segments.length) * 100);
  const currentSection = segments[activeIndex]?.sectionLabel ?? t.audioPlayerTitle;

  const scopeOptions: Array<{ id: AudioScope; label: string; visible: boolean }> = [
    { id: 'all', label: t.audioScopeAll, visible: true },
    { id: 'summary', label: t.audioScopeSummary, visible: hasSummary },
    { id: 'risks', label: t.audioScopeRisks, visible: hasRisks },
    { id: 'actionPlan', label: t.audioScopeActionPlan, visible: hasActionPlan },
  ];

  return (
    <section
      aria-label={t.audioPlayerTitle}
      className="bg-white border border-[#dce2e9] rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Play/Pause/Stop + Live Reading Section */}
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={handlePlayPause}
            disabled={!isAudioSupported || disabled || segments.length === 0}
            aria-label={
              status === 'playing'
                ? t.audioPause
                : status === 'paused'
                ? t.audioResume
                : t.audioPlay
            }
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-[#fafcfe] bg-[#122d62] hover:bg-[#1b2f6b] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {status === 'loading' ? (
              <Loader2 className="w-4 h-4 text-[#dcab53] animate-spin" />
            ) : status === 'playing' ? (
              <Pause className="w-4 h-4 text-[#dcab53]" />
            ) : (
              <Play className="w-4 h-4 text-[#dcab53]" />
            )}
            <span>
              {status === 'loading'
                ? t.audioLoading
                : status === 'playing'
                ? t.audioPause
                : status === 'paused'
                ? t.audioResume
                : t.audioPlay}
            </span>
          </button>

          {status !== 'idle' && (
            <button
              type="button"
              onClick={stopPlayback}
              aria-label={t.audioStop}
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] text-[#545e6f] hover:text-[#cc2827] bg-[#f0f4f9] hover:bg-red-50 border border-[#dce2e9] rounded-xl transition-colors shrink-0 cursor-pointer"
            >
              <Square className="w-4 h-4" />
            </button>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#dcab53] shrink-0" />
              <p className="font-display text-sm font-semibold text-[#0d1a32] truncate">
                {t.audioPlayerTitle}
              </p>
            </div>
            {!isAudioSupported ? (
              <p className="text-xs text-[#cc2827] mt-0.5">{t.audioUnsupported}</p>
            ) : errorMsg ? (
              <p role="alert" className="text-xs text-[#cc2827] mt-0.5 truncate">
                {errorMsg}
              </p>
            ) : status !== 'idle' ? (
              <p className="text-xs text-[#545e6f] truncate mt-0.5">
                <span>{t.audioNowReading}: </span>
                <span className="font-medium text-[#122d62]">{currentSection}</span>
                <span className="mx-1.5 text-[#dce2e9]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono-tabular">
                  {activeIndex + 1}/{segments.length}
                </span>
              </p>
            ) : null}
          </div>
        </div>

        {/* Right: Scope selector + playback rate + restart */}
        {isAudioSupported && (
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label={t.audioPlayerTitle}
              className="inline-flex flex-wrap items-center bg-[#f0f4f9] border border-[#dce2e9] rounded-xl p-1"
            >
              {scopeOptions
                .filter((opt) => opt.visible)
                .map((opt) => {
                  const isActive = scope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleScopeChange(opt.id)}
                      className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                        isActive
                          ? 'bg-white text-[#122d62] font-semibold shadow-xs border border-[#dce2e9]/80'
                          : 'text-[#545e6f] hover:text-[#0d1a32]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
            </div>

            <button
              type="button"
              onClick={handleSpeedCycle}
              disabled={disabled}
              aria-label={`${t.audioSpeed}: ${rate}x`}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-semibold font-mono-tabular text-[#122d62] bg-[#edf2f9] hover:bg-[#dce2e9]/60 border border-[#dce2e9] rounded-xl transition-colors shrink-0 cursor-pointer disabled:opacity-50"
            >
              <span>{rate}x</span>
            </button>

            {status !== 'idle' && (
              <button
                type="button"
                onClick={() => void playSegmentAt(0)}
                disabled={disabled}
                aria-label={t.audioPlay}
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] text-[#545e6f] hover:text-[#122d62] bg-[#f0f4f9] hover:bg-[#edf2f9] border border-[#dce2e9] rounded-xl transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Reading progress bar while active */}
      {status !== 'idle' && segments.length > 0 && (
        <progress
          value={progressPercent}
          max={100}
          className="mt-3.5 block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-[#edf2f9] [&::-webkit-progress-bar]:bg-[#edf2f9] [&::-webkit-progress-value]:bg-[#dcab53] [&::-webkit-progress-value]:transition-all [&::-webkit-progress-value]:duration-300 [&::-moz-progress-bar]:bg-[#dcab53]"
        />
      )}
    </section>
  );
};
