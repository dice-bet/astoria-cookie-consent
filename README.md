# @astoria/cookie-consent

Shared cookie consent banner for every Astoria Company network site. This repo is the single source of truth for the banner code and its standard wording.

Each site installs it pinned to a tag:

    "@astoria/cookie-consent": "https://codeload.github.com/dice-bet/astoria-cookie-consent/tar.gz/refs/tags/v1.1.0"

and passes only its own settings (site name, named partners, category descriptions) through `config`. See `src/config.ts`.

Site setup:
- `next.config.ts`: `transpilePackages: ['@astoria/cookie-consent']`
- `tailwind.config.ts` content: `'./node_modules/@astoria/cookie-consent/src/**/*.{ts,tsx}'`

To change the banner network-wide: edit here, tag a new version, bump the tag in each site.

Script gating is shared too: render `<ConsentAwareTags gaId={...} gtmId={...} />` inside the provider. Sites without ad pixels pass `advertisingPixels={false}`; a site with an extra ad tag passes `onAdvertisingAllowed`.
