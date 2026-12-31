'use client';

import { useEffect, useRef, type ReactElement } from 'react';

import {
  blockMetaPixel,
  clearAdvertisingCookies,
  clearAnalyticsCookies,
  revokeGoogleTracking,
  updateGoogleConsent,
} from '../revoke-tracking';
import { injectGoogleTracking } from './inject-google-tags';
import { injectTrustedTvScript } from './inject-trustedtv';
import { installScriptGuard, setScriptGuardConsent } from './script-guard';
import { useTrackingScriptsAllowed } from './use-tracking-scripts-allowed';

export type ConsentAwareTagsProps = Readonly<{
  /** NEXT_PUBLIC_GA_MEASUREMENT_ID, read by the site. */
  gaId?: string;
  /** NEXT_PUBLIC_GTM_ID, read by the site. */
  gtmId?: string;
  /** Load the TrustedTV bundle (Meta Pixel, Amazon attribution) when Advertising is allowed. Default true. */
  advertisingPixels?: boolean;
  /** Extra site-specific advertising tags to load when Advertising is allowed (e.g. a Google Ads tag). */
  onAdvertisingAllowed?: () => void;
  enabled?: boolean;
}>;

type Loaded = { google: boolean; advertising: boolean };

/**
 * Shared consent gating. Runs on every consent change, right away:
 * - Turning a category ON loads its tags immediately (Google with matching Consent Mode, ad pixels).
 * - Turning a category OFF denies it in Consent Mode and deletes its first-party cookies immediately.
 *   If that category's scripts already ran on this page, the page reloads so no tag keeps running.
 * - Categories that are off always have their leftover cookies deleted on page load.
 */
export function ConsentAwareTags(props: ConsentAwareTagsProps): ReactElement | null {
  const enabled = props.enabled ?? true;
  const advertisingPixels = props.advertisingPixels ?? true;
  const { gaId, gtmId, onAdvertisingAllowed } = props;
  const { analyticsAllowed, advertisingAllowed, resolved } = useTrackingScriptsAllowed();
  const loaded = useRef<Loaded>({ google: false, advertising: false });

  useEffect(() => {
    if (!enabled || !resolved) return;
    const hasGoogle = Boolean(gaId || gtmId);
    const consent = { analytics: analyticsAllowed, advertising: advertisingAllowed };

    // 0. Hold back ad and session-replay vendors for categories that are off, whoever loads them.
    installScriptGuard();
    setScriptGuardConsent(consent);

    // 1. Withdrawals: stop and delete right away.
    if (!analyticsAllowed) clearAnalyticsCookies();
    if (!advertisingAllowed) clearAdvertisingCookies();
    const googleWithdrawn = loaded.current.google && !analyticsAllowed && !advertisingAllowed;
    const adsWithdrawn = loaded.current.advertising && !advertisingAllowed;
    if (loaded.current.google) updateGoogleConsent(consent);
    if (googleWithdrawn || adsWithdrawn) {
      revokeGoogleTracking();
      // Scripts that already ran cannot be unloaded; a reload guarantees nothing keeps tracking.
      window.location.reload();
      return;
    }

    // 2. Grants: load right away. While Advertising is off, block the Meta Pixel first so a GTM
    //    container cannot start it on its own.
    if (!advertisingAllowed) blockMetaPixel();
    if (hasGoogle && (analyticsAllowed || advertisingAllowed)) {
      injectGoogleTracking({ gaId, gtmId }, consent);
      loaded.current.google = true;
    }
    if (advertisingAllowed && !loaded.current.advertising) {
      onAdvertisingAllowed?.();
      if (advertisingPixels) injectTrustedTvScript();
      loaded.current.advertising = true;
    }
  }, [advertisingAllowed, advertisingPixels, analyticsAllowed, enabled, gaId, gtmId, onAdvertisingAllowed, resolved]);

  return null;
}
