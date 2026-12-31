declare global {
  interface Window {
    dataLayer?: unknown[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- gtag / dataLayer command surface
    gtag?: (...args: any[]) => void;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Meta Pixel command surface
    fbq?: (...args: any[]) => void;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Amazon attribution pixel
    amzn?: (...args: any[]) => void;
    google_tag_manager?: Record<string, unknown>;
    _fbq?: unknown;
  }
}

/** Push Consent Mode v2 "denied" when gtag/GTM is present. */
export function denyGoogleConsent(): void {
  if (typeof window === 'undefined') return;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer!.push(args);
    };
  }

  window.gtag('consent', 'update', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    functionality_storage: 'denied',
    personalization_storage: 'denied',
  });
}

function revokeMetaConsent(): void {
  if (typeof window === 'undefined') return;
  if (typeof window.fbq === 'function') {
    window.fbq('consent', 'revoke');
  }
}

function removeInjectedTrackingScripts(): void {
  const scripts = document.querySelectorAll<HTMLScriptElement>(
    'script[src*="googletagmanager.com"], script[src*="google-analytics.com"], script[src*="connect.facebook.net"], script[src*="trustedtv.com"], script[src*="amazon-adsystem.com"], script[id^="gtm-"], script[id^="google-gtag"], script#trustedtv-marketing, script#amzn-pixel',
  );
  scripts.forEach((script) => script.remove());
}

function noopTrackingCommand(): void {
  // Swallow calls from third-party timers/listeners after revoke.
}

/** Leave inert stubs so TrustedTV's pending timers do not throw after teardown. */
function stubRevokedTrackingGlobals(): void {
  window.fbq = noopTrackingCommand as Window['fbq'];
  window._fbq = window.fbq;
  window.amzn = noopTrackingCommand as Window['amzn'];
  delete window.google_tag_manager;
}

function clearMatchingCookies(matcher: RegExp): void {
  const hostname = window.location.hostname;
  const bareHost = hostname.replace(/^www\./, '');
  const domainVariants = ['', hostname, `.${bareHost}`, `.${hostname}`];
  const pathVariants = ['/', ''];

  const names = document.cookie
    .split(';')
    .map((part) => part.split('=')[0]?.trim())
    .filter((name): name is string => Boolean(name));

  for (const name of names) {
    if (!matcher.test(name)) continue;
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    for (const path of pathVariants) {
      for (const domain of domainVariants) {
        const domainAttr = domain ? `; domain=${domain}` : '';
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${path}${domainAttr}; SameSite=Lax${secure}`;
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${path}${domainAttr}${secure}`;
      }
    }
  }
}

/** First-party cookies set by analytics tags (GA4 / Universal Analytics / GTM). */
export const ANALYTICS_COOKIE_PATTERN = /^(_ga|_gid|_gat|_dc_gtm_|FPLC|FPGSID|FPID|__utm|_hj|_clck|_clsk)/i;
/** First-party cookies set by advertising tags (Google Ads, Meta, TikTok, Outbrain, Taboola, Bing, Reddit, Snap, Pinterest, LinkedIn, X, Amazon). */
export const ADVERTISING_COOKIE_PATTERN = /^(_gcl_|_gac_|_fbp|_fbc|aatSession|_uet|_ttp|_tt_enable_cookie|ttcsid|__obref|obuid|_tfa|_rdt_uuid|_scid|_sctr|_pin_unauth|_epik|li_fat_id|_twclid|muc_ads|__qca)/i;
/** localStorage keys written by advertising tags. */
const ADVERTISING_STORAGE_KEYS = ['lastExternalReferrer', 'lastExternalReferrerTime'];

/** Delete analytics cookies right away (used when Analytics is off). */
export function clearAnalyticsCookies(): void {
  if (typeof window === 'undefined') return;
  clearMatchingCookies(ANALYTICS_COOKIE_PATTERN);
}

/** Delete advertising cookies and storage right away (used when Advertising is off). */
export function clearAdvertisingCookies(): void {
  if (typeof window === 'undefined') return;
  clearMatchingCookies(ADVERTISING_COOKIE_PATTERN);
  for (const key of ADVERTISING_STORAGE_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

/** Consent Mode v2 update for the current categories (granted or denied per category). */
export function updateGoogleConsent(categories: Readonly<{ analytics: boolean; advertising: boolean }>): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer!.push(args);
    };
  }
  const ads = categories.advertising ? 'granted' : 'denied';
  window.gtag('consent', 'update', {
    analytics_storage: categories.analytics ? 'granted' : 'denied',
    ad_storage: ads,
    ad_user_data: ads,
    ad_personalization: ads,
  });
}

/**
 * Block the Meta Pixel before any tag manager can load it. The standard Meta snippet (used by GTM
 * templates) exits early when `window.fbq` already exists, so a queue stub with consent revoked
 * means GTM cannot start the pixel or set _fbp while Advertising is off.
 */
export function blockMetaPixel(): void {
  if (typeof window === 'undefined') return;
  type FbqStub = ((...args: unknown[]) => void) & { queue: unknown[]; loaded: boolean; version: string; push: unknown };
  if (typeof window.fbq !== 'function') {
    const stub = function fbq(...args: unknown[]) {
      stub.queue.push(args);
    } as FbqStub;
    stub.queue = [];
    stub.loaded = true;
    stub.version = '2.0';
    stub.push = stub;
    window.fbq = stub;
    window._fbq = stub;
  }
  window.fbq('consent', 'revoke');
}

/** Tear down every marketing tag and clear all analytics and advertising cookies. */
export function revokeGoogleTracking(): void {
  if (typeof window === 'undefined') return;

  denyGoogleConsent();
  revokeMetaConsent();
  removeInjectedTrackingScripts();
  stubRevokedTrackingGlobals();
  clearAnalyticsCookies();
  clearAdvertisingCookies();
}
