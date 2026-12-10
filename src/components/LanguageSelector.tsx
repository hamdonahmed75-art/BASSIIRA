import React from 'react';
import { Check, Eye, X } from 'lucide-react';
import { SupportedLanguage } from '../types';
import { LANGUAGE_OPTIONS, TRANSLATIONS, isRtlLanguage } from '../i18n/translations';

interface LanguageSelectorProps {
  currentLanguage: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
  mode: 'onboarding' | 'modal';
  onClose?: () => void;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  currentLanguage,
  onSelectLanguage,
  mode,
  onClose,
}) => {
  const t = TRANSLATIONS[currentLanguage];
  const isRtl = isRtlLanguage(currentLanguage);

  const handlePick = (lang: SupportedLanguage) => {
    onSelectLanguage(lang);
    if (onClose) onClose();
  };

  const cardContent = (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="w-full max-w-lg bg-white border border-[#dce2e9] rounded-2xl p-6 sm:p-8 shadow-sm relative"
    >
      {mode === 'modal' && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 end-4 min-h-[44px] min-w-[44px] flex items-center justify-center text-[#545e6f] hover:text-[#0d1a32] rounded-xl hover:bg-[#edf2f9] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      <div className="flex flex-col items-center text-center mb-7">
        <div className="flex items-center gap-2.5 mb-4">
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-xl bg-[#122d62] text-[#dcab53]"
          >
            <Eye className="size-5" />
          </span>
          <span className="flex items-baseline gap-2 font-display text-lg font-semibold text-[#0d1a32]">
            <span>Baseera</span>
            <span className="text-[#dcab53]" lang="ar">بصيرة</span>
          </span>
        </div>

        <h1
          className="font-display text-2xl sm:text-3xl font-semibold text-[#0d1a32] tracking-tight mb-1.5"
          style={{ textWrap: 'balance' }}
        >
          {mode === 'onboarding' ? 'مرحبا بيك' : t.onboardingTitle}
        </h1>
        <p className="text-sm text-[#545e6f] leading-relaxed">
          {mode === 'onboarding'
            ? 'اختر لغتك · Choose your language · Choisissez votre langue'
            : t.onboardingSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {LANGUAGE_OPTIONS.map((opt) => {
          const isActive = mode === 'modal' && currentLanguage === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => handlePick(opt.code)}
              dir={opt.dir}
              className={`text-start min-h-[84px] p-4 rounded-2xl border transition-all cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#dcab53]/50 ${
                isActive
                  ? 'border-[#122d62] bg-[#edf2f9]/60 ring-1 ring-[#122d62]'
                  : 'border-[#dce2e9] bg-white hover:border-[#122d62]/60 hover:bg-[#f0f4f9]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-display text-lg font-semibold text-[#0d1a32]">
                  {opt.nativeName}
                </span>
                {isActive && (
                  <span className="w-5 h-5 rounded-full bg-[#122d62] text-[#dcab53] flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <p className="text-xs text-[#545e6f] mb-1">
                {opt.englishName} · {opt.dir.toUpperCase()}
              </p>
              <p className="text-xs text-[#545e6f] leading-relaxed">{opt.subtitle}</p>
            </button>
          );
        })}
      </div>
    </div>
  );

  if (mode === 'onboarding') {
    return (
      <div className="min-h-dvh bg-[#fcfdff] flex items-center justify-center px-5 py-10">
        {cardContent}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0d1a32]/45 backdrop-blur-xs flex items-center justify-center px-4 py-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      {cardContent}
    </div>
  );
};
