export type SupportedLanguage = 'ar' | 'darija' | 'fr' | 'en';

export interface LanguageOption {
  code: SupportedLanguage;
  nativeName: string;
  englishName: string;
  subtitle: string;
  dir: 'rtl' | 'ltr';
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  preferredLanguage: SupportedLanguage;
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RiskFlag {
  severity: 'high' | 'medium' | 'low';
  title: string;
  explanation: string;
  clauseReference: string;
}

export interface ActionStep {
  stepNumber: number;
  action: string;
  priority: 'immediate' | 'soon' | 'optional';
  deadlineHint: string;
}

export interface ExtractedField {
  label: string;
  value: string;
}

export interface DocumentAnalysis {
  id: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  language: SupportedLanguage;
  title: string;
  documentType: string;
  whatIsThis: string;
  keyPoints: string[];
  risksAndRedFlags: RiskFlag[];
  actionPlan: ActionStep[];
  extractedFields: ExtractedField[];
  groundedContext: string;
  embedding: number[];
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtMillis?: number;
}

export interface SearchMatch {
  id: string;
  score: number;
}
