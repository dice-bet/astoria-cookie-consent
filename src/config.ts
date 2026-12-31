/** Per-site settings. Everything not listed here is shared network-wide. */
export type CookieBannerConfig = Readonly<{
  /** Display name of the site, e.g. "LegalCaseReview". */
  siteBrand: string;
  /** Base URL for Astoria legal pages. Default https://www.astoriacompany.com */
  legalBaseUrl?: string;
  /**
   * Named-partner list sentence fragment, after "include, where applicable: ".
   * Default is the standard Astoria lead-form list.
   */
  namedPartners?: string;
  /** Advertising category description. */
  advertisingDescription?: string;
  /** Form consent record tools (TrustedForm/Jornaya). Disclosed, not gated. Set to false for sites without them. */
  consentDocumentation?: false | Readonly<{ description: string }>;
  /** Optional sentence appended after the Cookie Policy link in the partners paragraph. */
  extraNotice?: string;
}>;

export const DEFAULT_NAMED_PARTNERS =
  'Google (including Google Analytics), Meta Platforms (Facebook), Amazon Web Services, ActiveProspect (TrustedForm), Jornaya (a Verisk business), and Astoria Company lead-form embeds (reports.astoriacompany.com)';
export const DEFAULT_ADVERTISING_DESCRIPTION = 'Meta Pixel, Amazon attribution, and similar advertising technologies.';
export const DEFAULT_CONSENT_DOCS_DESCRIPTION = 'ActiveProspect TrustedForm and Jornaya LeadiD.';
export const DEFAULT_LEGAL_BASE_URL = 'https://www.astoriacompany.com';
