'use client';

import { useCookieConsent } from '../provider';

export type TrackingScriptsConsent = {
  /** True when Analytics category is permitted (GTM/gtag). */
  analyticsAllowed: boolean;
  /** True when Advertising category is permitted (Meta/Amazon). */
  advertisingAllowed: boolean;
  /** True when Consent documentation category is permitted (TrustedForm/Jornaya). */
  consentDocsAllowed: boolean;
  /** Backward-compatible: analytics or advertising permitted. */
  allowed: boolean;
  /** False until the stored choice has been read. */
  resolved: boolean;
};

/** Consent state for tracking scripts, read straight from the shared provider. */
export function useTrackingScriptsAllowed(): TrackingScriptsConsent {
  const { categories, resolved } = useCookieConsent();
  const analyticsAllowed = Boolean(categories?.analytics);
  const advertisingAllowed = Boolean(categories?.advertising);
  return {
    analyticsAllowed,
    advertisingAllowed,
    consentDocsAllowed: Boolean(categories?.consentDocumentation),
    allowed: analyticsAllowed || advertisingAllowed,
    resolved,
  };
}
