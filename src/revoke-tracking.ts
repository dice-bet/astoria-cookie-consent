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

/** Tear down marketing tags and clear related first-party cookies after Decline. */
export function revokeGoogleTracking(): void {
  if (typeof window === 'undefined') return;

  denyGoogleConsent();
  revokeMetaConsent();
  removeInjectedTrackingScripts();
  stubRevokedTrackingGlobals();
  clearMatchingCookies(/^(_ga|_gid|_gat|_gac_|_gcl_|_dc_gtm_|FPLC|FPGSID|__utm|_fbp|_fbc)/i);
}
