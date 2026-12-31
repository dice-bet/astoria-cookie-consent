
declare global {
  interface Window {
    google_tag_manager?: Record<string, unknown>;
  }
}

function slugId(value: string, fallback: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '') || fallback;
}

export type GoogleConsentCategories = Readonly<{ analytics: boolean; advertising: boolean }>;

let currentConsent: GoogleConsentCategories = { analytics: false, advertising: false };

/** Consent Mode v2 state matching the visitor's categories. If the page already set a default (e.g. a Google Ads tag in the HTML), this sends an update instead, because a second default is ignored.
 * Defaults matching the visitor's categories (ads stay denied unless Advertising is on). */
function consentDefaultSnippet(): string {
  const a = currentConsent.analytics ? 'granted' : 'denied';
  const ads = currentConsent.advertising ? 'granted' : 'denied';
  return `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
var hadConsentDefault = window.dataLayer.some(function (x) { return x && x[0] === 'consent' && x[1] === 'default'; });
gtag('consent', hadConsentDefault ? 'update' : 'default', {
  'ad_storage': '${ads}',
  'analytics_storage': '${a}',
  'ad_user_data': '${ads}',
  'ad_personalization': '${ads}',
  'functionality_storage': 'granted',
  'personalization_storage': '${ads}',
  'security_storage': 'granted'
});
`.trim();
}

function dataLayerPrepSnippet(gaId: string): string {
  return `
window.dataLayer = window.dataLayer || [];
window.dataLayer.push({ ga_measurement_id: ${JSON.stringify(gaId)} });
`.trim();
}

function gtmBootstrapSnippet(gtmId: string, gaId: string): string {
  const prep = gaId ? `${dataLayerPrepSnippet(gaId)}\n` : '';
  return `${consentDefaultSnippet()}
${prep}(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${gtmId}');`.trim();
}

function appendInlineScript(id: string, content: string): void {
  document.getElementById(id)?.remove();
  const script = document.createElement('script');
  script.id = id;
  script.textContent = content;
  document.head.appendChild(script);
}

function appendExternalScript(id: string, src: string): void {
  document.getElementById(id)?.remove();
  const script = document.createElement('script');
  script.id = id;
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

function isGtmLoaded(gtmId: string): boolean {
  const gtmGlobal = window.google_tag_manager as Record<string, unknown> | undefined;
  return Boolean(
    document.querySelector(`script[src*="gtm.js?id=${gtmId}"]`) || gtmGlobal?.[gtmId],
  );
}

function isGaLoaded(gaId: string): boolean {
  return Boolean(document.getElementById(`google-gtag-config-${slugId(gaId, 'ga')}`));
}

/** Inject GTM and/or gtag GA4 after cookie banner Accept All. Safe to call on each accept. */
export function injectGoogleTracking(
  ids: Readonly<{ gaId?: string; gtmId?: string }>,
  consent: GoogleConsentCategories = { analytics: true, advertising: false },
): void {
  if (typeof window === 'undefined') return;
  currentConsent = consent;

  const gaId = /^G-[A-Z0-9]+$/i.test(ids.gaId?.trim() ?? '') ? ids.gaId!.trim() : '';
  const gtmId = /^GTM-[A-Z0-9]+$/i.test(ids.gtmId?.trim() ?? '') ? ids.gtmId!.trim() : '';
  if (!gaId && !gtmId) return;

  if (gtmId) {
    if (isGtmLoaded(gtmId)) return;
    const gtmSlug = slugId(gtmId, 'gtm');
    appendInlineScript(`gtm-bootstrap-${gtmSlug}`, gtmBootstrapSnippet(gtmId, gaId));
    return;
  }

  if (gaId) {
    if (isGaLoaded(gaId)) return;
    const gaSlug = slugId(gaId, 'ga');
    appendInlineScript(`google-gtag-consent-${gaSlug}`, consentDefaultSnippet());
    appendExternalScript(
      `google-gtag-js-${gaSlug}`,
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`,
    );
    appendInlineScript(
      `google-gtag-config-${gaSlug}`,
      `
window.dataLayer = window.dataLayer || [];
if (typeof window.gtag !== 'function') {
  window.gtag = function gtag(){ window.dataLayer.push(arguments); };
}
window.gtag('js', new Date());
window.gtag('config', ${JSON.stringify(gaId)}, { send_page_view: true });
`.trim(),
    );
  }
}
