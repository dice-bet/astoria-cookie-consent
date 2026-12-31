'use client';

import { useEffect, useLayoutEffect, useState } from 'react';

import {
  COOKIE_CONSENT_UPDATED_EVENT,
  type CookieConsentUpdatedDetail,
  useCookieConsent,
} from '../provider';
import {
  categoriesAllowAdvertising,
  categoriesAllowAnalytics,
  categoriesAllowConsentDocs,
  COOKIE_CONSENT_STORAGE_KEY,
  parseStoredConsent,
  type CookieConsentCategories,
} from '../consent-keys';

export type TrackingScriptsConsent = {
  /** True when Analytics category is permitted (GTM/gtag). */
  analyticsAllowed: boolean;
  /** True when Advertising category is permitted (Meta/Amazon). */
  advertisingAllowed: boolean;
  /** True when Consent documentation category is permitted (TrustedForm/Jornaya). */
  consentDocsAllowed: boolean;
  /** Backward-compatible: analytics or advertising permitted. */
  allowed: boolean;
  /** False until localStorage / provider preference has been read. */
  resolved: boolean;
};

function categoriesFromStorage(): CookieConsentCategories | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseStoredConsent(window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY))?.categories ?? null;
  } catch {
    return null;
  }
}

function toState(categories: CookieConsentCategories | null, resolved: boolean): TrackingScriptsConsent {
  const analyticsAllowed = categoriesAllowAnalytics(categories);
  const advertisingAllowed = categoriesAllowAdvertising(categories);
  const consentDocsAllowed = categoriesAllowConsentDocs(categories);
  return {
    analyticsAllowed,
    advertisingAllowed,
    consentDocsAllowed,
    allowed: analyticsAllowed || advertisingAllowed,
    resolved,
  };
}

/** Consent state for tracking scripts. Wait for `resolved` before injecting tags. */
export function useTrackingScriptsAllowed(): TrackingScriptsConsent {
  const { categories } = useCookieConsent();
  const [state, setState] = useState<TrackingScriptsConsent>({
    analyticsAllowed: false,
    advertisingAllowed: false,
    consentDocsAllowed: false,
    allowed: false,
    resolved: false,
  });

  useLayoutEffect(() => {
    setState(toState(categoriesFromStorage(), true));

    function onConsentUpdated(e: Event): void {
      const detail = (e as CustomEvent<CookieConsentUpdatedDetail>).detail;
      setState(toState(detail?.categories ?? null, true));
    }
    window.addEventListener(COOKIE_CONSENT_UPDATED_EVENT, onConsentUpdated);
    return () => window.removeEventListener(COOKIE_CONSENT_UPDATED_EVENT, onConsentUpdated);
  }, []);

  useEffect(() => {
    if (categories) {
      setState(toState(categories, true));
    }
  }, [categories]);

  return state;
}
