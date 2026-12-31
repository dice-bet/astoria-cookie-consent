'use client';

import { useEffect, type ReactElement } from 'react';

import { revokeGoogleTracking } from '../revoke-tracking';
import { injectGoogleTracking } from './inject-google-tags';
import { injectTrustedTvScript } from './inject-trustedtv';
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

/**
 * Shared consent gating. Loads marketing tags only after cookie categories permit them:
 * - Google Tag Manager / gtag GA4 when Analytics is on
 * - TrustedTV bundle (Meta Pixel, Amazon attribution) when Advertising is on
 */
export function ConsentAwareTags(props: ConsentAwareTagsProps): ReactElement | null {
  const enabled = props.enabled ?? true;
  const advertisingPixels = props.advertisingPixels ?? true;
  const { gaId, gtmId, onAdvertisingAllowed } = props;
  const { analyticsAllowed, advertisingAllowed, resolved } = useTrackingScriptsAllowed();

  useEffect(() => {
    if (!enabled || !resolved) return;
    // Tear down then re-inject only permitted categories so toggling categories clears the rest.
    revokeGoogleTracking();
    if (analyticsAllowed && (gaId || gtmId)) injectGoogleTracking({ gaId, gtmId });
    if (advertisingAllowed) {
      onAdvertisingAllowed?.();
      if (advertisingPixels) injectTrustedTvScript();
    }
  }, [advertisingAllowed, advertisingPixels, analyticsAllowed, enabled, gaId, gtmId, onAdvertisingAllowed, resolved]);

  return null;
}
