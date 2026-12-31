
declare global {
  interface Window {
    google_tag_manager?: Record<string, unknown>;
  }
}

function slugId(value: string, fallback: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '') || fallback;
}

/** Consent Mode v2 defaults, injected once tags are allowed (after Accept All). */
function consentGrantedSnippet(): string {
  return `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('consent', 'default', {
  'ad_storage': 'granted',
  'analytics_storage': 'granted',
  'ad_user_data': 'granted',
  'ad_personalization': 'granted',
  'functionality_storage': 'granted',
  'personalization_storage': 'granted',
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
  return `${consentGrantedSnippet()}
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
export function injectGoogleTracking(ids: Readonly<{ gaId?: string; gtmId?: string }>): void {
  if (typeof window === 'undefined') return;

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
    appendInlineScript(`google-gtag-consent-${gaSlug}`, consentGrantedSnippet());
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
