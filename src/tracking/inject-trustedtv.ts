const TRUSTEDTV_SCRIPT_ID = 'trustedtv-marketing';
const TRUSTEDTV_SCRIPT_SRC =
  'https://p3.trustedtv.com/4e57aa83-4826-44ff-9349-c76bfbf4655a.js';

/** Meta Pixel + Amazon attribution bundle, only after cookie banner Accept All. */
export function injectTrustedTvScript(): void {
  if (typeof window === 'undefined') return;
  if (document.getElementById(TRUSTEDTV_SCRIPT_ID)) return;

  // TrustedTV skips pixel bootstrap when fbq already exists, clear revoke stubs first.
  delete window.fbq;
  delete window._fbq;
  delete window.amzn;

  const script = document.createElement('script');
  script.id = TRUSTEDTV_SCRIPT_ID;
  script.src = TRUSTEDTV_SCRIPT_SRC;
  script.async = true;
  document.body.appendChild(script);
}
