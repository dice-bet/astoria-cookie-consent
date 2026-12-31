'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import {
  DEFAULT_ADVERTISING_DESCRIPTION,
  DEFAULT_CONSENT_DOCS_DESCRIPTION,
  DEFAULT_LEGAL_BASE_URL,
  DEFAULT_NAMED_PARTNERS,
  type CookieBannerConfig,
} from './config';
import {
  ALL_CATEGORIES_ON,
  COOKIE_BANNER_VERSION,
  COOKIE_CONSENT_LEGACY_STORAGE_KEY,
  COOKIE_CONSENT_STORAGE_KEY,
  NECESSARY_ONLY,
  parseStoredConsent,
  type CookieConsentCategories,
  type CookieConsentState,
  type StoredCookieConsentRecord,
} from './consent-keys';


const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 h-10';
const BUTTON_OUTLINE = 'border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground';

function Button(
  props: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'outline' | 'default'; size?: 'lg' },
): React.ReactElement {
  const { variant, size: _size, className, ...rest } = props;
  void _size;
  const look = variant === 'outline' ? BUTTON_OUTLINE : 'shadow';
  return <button className={[BUTTON_BASE, look, className].filter(Boolean).join(' ')} {...rest} />;
}

function Label(props: React.LabelHTMLAttributes<HTMLLabelElement>): React.ReactElement {
  const { className, ...rest } = props;
  return (
    <label
      className={['text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70', className]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    />
  );
}

const LEGAL_PATHS = {
  privacyPolicy: '/privacy-policy',
  terms: '/terms-conditions',
  doNotSellShare: '/do-not-sell-share',
  cookiePolicy: '/cookies',
} as const;

const LegalBaseContext = createContext<string>(DEFAULT_LEGAL_BASE_URL);

function AstoriaLegalLink(props: {
  page: keyof typeof LEGAL_PATHS;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const base = useContext(LegalBaseContext).replace(/\/+$/, '');
  return (
    <a href={`${base}${LEGAL_PATHS[props.page]}`} target="_blank" rel="noopener noreferrer" className={props.className}>
      {props.children}
    </a>
  );
}

/** Optional: listen to sync analytics / tag managers after consent writes. */
export const COOKIE_CONSENT_UPDATED_EVENT = 'blueprint-cookie-consent-updated';

export type CookieConsentUpdatedDetail = Readonly<{
  choice: StoredCookieConsentRecord['choice'];
  categories: CookieConsentCategories;
  gpcHonored: boolean;
  version: string;
  timestamp: string;
}>;

type CookieConsentCtx = Readonly<{
  preference: CookieConsentState;
  categories: CookieConsentCategories | null;
  gpcHonored: boolean;
  bannerVisible: boolean;
  /** True once the stored choice (or its absence) has been read on the client. */
  resolved: boolean;
  acceptAll: () => void;
  decline: () => void;
  openManageCookies: () => void;
}>;

const CookieConsentContext = createContext<CookieConsentCtx | null>(null);

function detectGpc(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl);
}

function readStored(): StoredCookieConsentRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    window.localStorage.removeItem(COOKIE_CONSENT_LEGACY_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  try {
    return parseStoredConsent(window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

function writeStored(record: StoredCookieConsentRecord) {
  window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(record));
  const detail: CookieConsentUpdatedDetail = {
    choice: record.choice,
    categories: record.categories,
    gpcHonored: record.gpcHonored,
    version: record.version,
    timestamp: record.timestamp,
  };
  window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_UPDATED_EVENT, { detail }));
}

function applyGpcToCategories(categories: CookieConsentCategories, gpc: boolean): CookieConsentCategories {
  if (!gpc) return categories;
  return { ...categories, advertising: false };
}

function linkClassName() {
  return 'font-medium text-neutral-900 underline underline-offset-4';
}

/** Sitewide cookie banner / consent state (localStorage). */
export function CookieConsentProvider(
  props: Readonly<{ children: React.ReactNode; config: CookieBannerConfig }>,
): React.ReactElement {
  const { config } = props;
  const siteBrand = config.siteBrand;
  const namedPartners = config.namedPartners ?? DEFAULT_NAMED_PARTNERS;
  // Form consent records (TrustedForm / Jornaya) are part of submitting a lead form, covered by the
  // form's own TCPA consent, so they are disclosed here but not gated by cookie choices.
  const formRecords =
    config.consentDocumentation === false
      ? null
      : (config.consentDocumentation ?? { description: DEFAULT_CONSENT_DOCS_DESCRIPTION });
  const allOn: CookieConsentCategories = ALL_CATEGORIES_ON;
  const [mounted, setMounted] = useState(false);
  const [preference, setPreference] = useState<CookieConsentState>('unset');
  const [categories, setCategories] = useState<CookieConsentCategories | null>(null);
  const [gpcHonored, setGpcHonored] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftCategories, setDraftCategories] = useState<CookieConsentCategories>(NECESSARY_ONLY);

  useEffect(() => {
    setMounted(true);
    const gpc = detectGpc();
    const stored = readStored();
    if (stored) {
      const nextCategories = applyGpcToCategories(stored.categories, gpc);
      const nextGpc = gpc || stored.gpcHonored;
      setPreference(stored.choice === 'accepted' ? 'accepted' : stored.choice === 'rejected' ? 'rejected' : 'custom');
      setCategories(nextCategories);
      setGpcHonored(nextGpc);
      setDraftCategories(nextCategories);
      setManageOpen(false);
      if (gpc && stored.categories.advertising) {
        writeStored({
          ...stored,
          categories: nextCategories,
          gpcHonored: true,
          timestamp: new Date().toISOString(),
        });
      }
      return;
    }
    setPreference('unset');
    setCategories(null);
    setGpcHonored(gpc);
    setDraftCategories(applyGpcToCategories(NECESSARY_ONLY, gpc));
    setManageOpen(true);
  }, []);

  const bannerVisible = mounted && manageOpen;

  const persist = useCallback((choice: StoredCookieConsentRecord['choice'], next: CookieConsentCategories) => {
    const gpc = detectGpc();
    const categoriesWithGpc = applyGpcToCategories(next, gpc);
    const record: StoredCookieConsentRecord = {
      version: COOKIE_BANNER_VERSION,
      choice,
      categories: categoriesWithGpc,
      gpcHonored: gpc,
      timestamp: new Date().toISOString(),
    };
    writeStored(record);
    setPreference(choice === 'accepted' ? 'accepted' : choice === 'rejected' ? 'rejected' : 'custom');
    setCategories(categoriesWithGpc);
    setGpcHonored(gpc);
    setDraftCategories(categoriesWithGpc);
    setManageOpen(false);
    setSettingsOpen(false);
  }, []);

  const acceptAll = useCallback(() => {
    persist('accepted', allOn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist]);

  const decline = useCallback(() => {
    persist('rejected', NECESSARY_ONLY);
  }, [persist]);

  const saveCustom = useCallback(() => {
    persist('custom', { ...draftCategories, consentDocumentation: Boolean(formRecords) });
  }, [draftCategories, persist]);

  const openManageCookies = useCallback(() => {
    setManageOpen(true);
    setSettingsOpen(false);
    setDraftCategories(categories ?? applyGpcToCategories(NECESSARY_ONLY, detectGpc()));
  }, [categories]);

  const value = useMemo(
    (): CookieConsentCtx => ({
      preference,
      categories,
      gpcHonored,
      bannerVisible,
      resolved: mounted,
      acceptAll,
      decline,
      openManageCookies,
    }),
    [acceptAll, bannerVisible, categories, decline, gpcHonored, mounted, openManageCookies, preference],
  );

  return (
    <LegalBaseContext.Provider value={config.legalBaseUrl ?? DEFAULT_LEGAL_BASE_URL}>
    <CookieConsentContext.Provider value={value}>
      {props.children}
      {bannerVisible ? (
        <div
          id="cookie-consent-banner"
          className="cookie-banner fixed inset-x-0 bottom-0 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-banner-title"
        >
          <div className="flex max-h-[min(48dvh,22rem)] w-full flex-col border-t border-border bg-background shadow-[0_-8px_30px_rgba(0,0,0,0.12)] sm:max-h-[min(40dvh,320px)]">
            <div className="cookie-banner-scroll min-h-0 flex-1 overflow-y-scroll overscroll-contain px-4 py-3 sm:px-6 sm:py-4 lg:px-8">
              <div className="mx-auto w-full max-w-none space-y-3 text-[0.8125rem] leading-relaxed text-neutral-900 sm:text-sm">
                <h2 id="cookie-banner-title" className="text-lg font-semibold tracking-tight text-neutral-950">
                  We value your privacy
                </h2>
                {gpcHonored || detectGpc() ? (
                  <p className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-neutral-600" role="status">
                    Your Global Privacy Control signal has been honored. Advertising and sale/sharing cookies stay off
                    unless you later enable them after withdrawing that signal.
                  </p>
                ) : null}
                {!settingsOpen ? (
                  <>
                    <p className="text-pretty text-neutral-600">
                      Some technologies are strictly necessary to operate this website and cannot be disabled. Analytics,
                      advertising, and similar tracking technologies are optional and will not operate unless you provide
                      consent.
                    </p>
                    {formRecords ? (
                      <p className="text-pretty text-neutral-600">
                        If you choose to submit a request form on this website, form consent tools{' '}
                        {`(${formRecords.description.replace(/\.$/, '')})`} record your form session, including the information
                        you enter, to create a certificate of your consent and a legal record of your request. These records
                        are part of submitting a form, which has its own consent disclosure, and are not controlled by the
                        cookie choices below.
                      </p>
                    ) : null}
                    <p className="text-pretty text-neutral-600">
                      Astoria Company and the partners named below use cookies, pixels, embedded third-party content, chat
                      tools, analytics technologies, and similar tracking technologies on this website ({siteBrand}).
                      Some of these technologies monitor, record, and share your interactions with this website in real
                      time, including the pages you view, the links and buttons you click, your mouse movements and
                      scrolling, the information you type into forms, your IP address, and your device and browser
                      identifiers. Depending on the technologies you permit, we and our named partners may also collect or
                      receive online identifiers, cookie identifiers, browser type, operating system, referring URLs,
                      approximate geolocation derived from your IP address, and other information about your device and
                      browsing activity.
                    </p>
                    <p className="text-pretty text-neutral-600">
                      The partners that may receive, record, or combine this information include, where applicable:{' '}
                      {namedPartners}. These partners may combine this information with
                      other information you have provided to them or that they have collected from your use of their
                      services or other websites, and they may use it for analytics and for cross-context behavioral
                      advertising, analytics, measurement, fraud prevention, consent documentation, website functionality,
                      personalized advertising and marketing. The complete and current list of providers appears in our{' '}
                      <AstoriaLegalLink page="cookiePolicy" className={linkClassName()}>
                        Cookie Policy
                      </AstoriaLegalLink>
                      .
                      {config.extraNotice ? <> {config.extraNotice}</> : null}
                    </p>
                    <p className="text-pretty text-neutral-600">
                      Clicking &quot;Accept All&quot; is your electronic signature and means that you consent to our and
                      the named partners&apos; use of these cookies and tracking technologies, including the monitoring,
                      recording, interception, and sharing of your interactions (session replay technology) with this
                      website as described above, for the analytics, advertising, and marketing
                      purposes described in our Cookie Policy. This consent applies only to this website and these
                      purposes.
                    </p>
                    <p className="text-pretty text-neutral-600">
                      You do not have to consent to browse this website or to obtain any product or service. Click
                      &quot;Reject Non-Essential&quot; and we will use only the cookies strictly necessary to operate this website
                      or click &quot;Cookie Settings&quot; to choose by category. You can change or withdraw your choices
                      at any time through the &quot;Cookie Settings&quot; or &quot;Your Privacy Choices&quot; link on this
                      website, and we honor Global Privacy Control signals. Changes apply to future tracking activities
                      and do not affect information lawfully collected before your updated preference was received. This
                      pop-up does not ask you to accept our Privacy Policy or Terms of Use; those documents are linked
                      below for your information.
                    </p>
                  </>
                ) : (
                  <div className="space-y-4">
                    <p className="text-neutral-600">
                      Choose which optional categories to allow. Strictly necessary cookies always remain on.
                    </p>
                    <CategoryToggle
                      id="cookie-cat-analytics"
                      label="Analytics"
                      description="Google Analytics and similar measurement tools."
                      checked={draftCategories.analytics}
                      onCheckedChange={(checked) =>
                        setDraftCategories((prev) => ({ ...prev, analytics: checked }))
                      }
                    />
                    <CategoryToggle
                      id="cookie-cat-advertising"
                      label="Advertising"
                      description={config.advertisingDescription ?? DEFAULT_ADVERTISING_DESCRIPTION}
                      checked={draftCategories.advertising && !detectGpc()}
                      disabled={detectGpc()}
                      onCheckedChange={(checked) =>
                        setDraftCategories((prev) => ({ ...prev, advertising: checked }))
                      }
                    />
                    {formRecords ? (
                      <CategoryToggle
                        id="cookie-cat-consent-docs"
                        label="Form consent records (only when you submit a form)"
                        description={`${formRecords.description} Part of submitting a form, covered by the form's own consent disclosure.`}
                        checked
                        disabled
                        onCheckedChange={() => undefined}
                      />
                    ) : null}
                  </div>
                )}
              </div>
            </div>
            <div className="shrink-0 border-t border-border bg-background px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
              <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  <AstoriaLegalLink page="privacyPolicy" className={linkClassName()}>
                    Privacy Policy
                  </AstoriaLegalLink>
                  <AstoriaLegalLink page="terms" className={linkClassName()}>
                    Terms of Use
                  </AstoriaLegalLink>
                  <AstoriaLegalLink page="cookiePolicy" className={linkClassName()}>
                    Cookie Policy
                  </AstoriaLegalLink>
                  <AstoriaLegalLink page="doNotSellShare" className={linkClassName()}>
                    Your Privacy Choices
                  </AstoriaLegalLink>
                </div>
                <div className="flex flex-wrap gap-2">
                  {settingsOpen ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        className="min-w-[7.5rem] flex-1 px-5 sm:flex-none"
                        onClick={() => setSettingsOpen(false)}
                      >
                        Back
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        className="min-w-[7.5rem] flex-1 px-5 sm:flex-none"
                        onClick={saveCustom}
                      >
                        Save choices
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        className="min-w-[7.5rem] flex-1 px-5 sm:flex-none"
                        onClick={() => setSettingsOpen(true)}
                      >
                        Cookie Settings
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        className="min-w-[7.5rem] flex-1 px-5 sm:flex-none"
                        onClick={decline}
                      >
                        Reject Non-Essential
                      </Button>
                      <Button
                        type="button"
                        size="lg"
                        className="min-w-[7.5rem] flex-1 bg-primary px-5 text-primary-foreground hover:bg-primary/90 sm:flex-none"
                        onClick={acceptAll}
                      >
                        Accept All
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </CookieConsentContext.Provider>
    </LegalBaseContext.Provider>
  );
}

function CategoryToggle(props: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
      <div className="space-y-1">
        <Label htmlFor={props.id} className="text-sm font-medium text-neutral-900">
          {props.label}
        </Label>
        <p className="text-xs text-neutral-600 sm:text-sm">{props.description}</p>
      </div>
      <input
        id={props.id}
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-neutral-900"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onCheckedChange(e.target.checked)}
        aria-label={props.label}
      />
    </div>
  );
}

export function useCookieConsent(): CookieConsentCtx {
  const ctx = useContext(CookieConsentContext);
  if (!ctx) {
    throw new Error('useCookieConsent must be used inside CookieConsentProvider');
  }
  return ctx;
}
