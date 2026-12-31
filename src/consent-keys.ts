/** Key + values for banner consent (v2 category model). */
export const COOKIE_CONSENT_STORAGE_KEY = 'lead-gen-blueprint.cookie-consent.v2';
/** Prior binary key; ignored so material banner changes re-prompt. */
export const COOKIE_CONSENT_LEGACY_STORAGE_KEY = 'lead-gen-blueprint.cookie-consent.v1';

export const COOKIE_BANNER_VERSION = '2026-07-13-v1';

export type CookieConsentCategories = Readonly<{
  necessary: true;
  analytics: boolean;
  advertising: boolean;
  consentDocumentation: boolean;
}>;

export type StoredCookieConsentRecord = Readonly<{
  version: string;
  choice: 'accepted' | 'rejected' | 'custom';
  categories: CookieConsentCategories;
  gpcHonored: boolean;
  timestamp: string;
}>;

/** Hydration / preference state for the provider. */
export type CookieConsentState =
  | 'unset'
  | 'accepted'
  | 'rejected'
  | 'custom';

export const ALL_CATEGORIES_ON: CookieConsentCategories = {
  necessary: true,
  analytics: true,
  advertising: true,
  consentDocumentation: true,
};

export const NECESSARY_ONLY: CookieConsentCategories = {
  necessary: true,
  analytics: false,
  advertising: false,
  consentDocumentation: false,
};

export function categoriesAllowAnalytics(categories: CookieConsentCategories | null | undefined): boolean {
  return Boolean(categories?.analytics);
}

export function categoriesAllowAdvertising(categories: CookieConsentCategories | null | undefined): boolean {
  return Boolean(categories?.advertising);
}

export function categoriesAllowConsentDocs(categories: CookieConsentCategories | null | undefined): boolean {
  return Boolean(categories?.consentDocumentation);
}

export function parseStoredConsent(raw: string | null): StoredCookieConsentRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredCookieConsentRecord>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.choice !== 'accepted' && parsed.choice !== 'rejected' && parsed.choice !== 'custom') return null;
    if (!parsed.categories || typeof parsed.categories !== 'object') return null;
    return {
      version: typeof parsed.version === 'string' ? parsed.version : COOKIE_BANNER_VERSION,
      choice: parsed.choice,
      categories: {
        necessary: true,
        analytics: Boolean(parsed.categories.analytics),
        advertising: Boolean(parsed.categories.advertising),
        consentDocumentation: Boolean(parsed.categories.consentDocumentation),
      },
      gpcHonored: Boolean(parsed.gpcHonored),
      timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
