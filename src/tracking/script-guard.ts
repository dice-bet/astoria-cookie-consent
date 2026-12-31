/**
 * Network-wide script guard. Tag managers (GTM custom HTML tags) can start ad or session-replay
 * vendors on their own, outside the site code. While a category is off, this holds back any
 * <script src> for that category's vendors, whoever inserts it, and plays it back as soon as the
 * visitor allows the category. Google tags are not listed: they follow Consent Mode instead.
 */
export type GuardCategory = 'analytics' | 'advertising';

/** Advertising vendors (hosts of their loader scripts). */
export const ADVERTISING_SCRIPT_HOSTS: readonly RegExp[] = [
  /(^|\.)connect\.facebook\.net$/i, // Meta Pixel
  /(^|\.)analytics\.tiktok\.com$/i, // TikTok Pixel
  /(^|\.)amplify\.outbrain\.com$/i, // Outbrain
  /(^|\.)outbrain\.com$/i,
  /(^|\.)cdn\.taboola\.com$/i, // Taboola
  /(^|\.)trc\.taboola\.com$/i,
  /(^|\.)bat\.bing\.com$/i, // Microsoft Ads UET
  /(^|\.)redditstatic\.com$/i, // Reddit Pixel
  /(^|\.)sc-static\.net$/i, // Snap Pixel
  /(^|\.)s\.pinimg\.com$/i, // Pinterest Tag
  /(^|\.)snap\.licdn\.com$/i, // LinkedIn Insight
  /(^|\.)static\.ads-twitter\.com$/i, // X (Twitter) Pixel
  /(^|\.)a\.quora\.com$/i, // Quora Pixel
  /(^|\.)amazon-adsystem\.com$/i, // Amazon attribution
  /(^|\.)bzrcdn\.openai\.com$/i, // OpenAI (ChatGPT) ads pixel
  /(^|\.)bzr\.openai\.com$/i,
  /(^|\.)googleadservices\.com$/i, // Google Ads remarketing loaded outside Consent Mode
  /(^|\.)doubleclick\.net$/i,
];

/** Session replay / heatmap vendors, treated as Analytics. */
export const ANALYTICS_SCRIPT_HOSTS: readonly RegExp[] = [
  /(^|\.)hotjar\.com$/i,
  /(^|\.)clarity\.ms$/i,
  /(^|\.)fullstory\.com$/i,
  /(^|\.)mouseflow\.com$/i,
  /(^|\.)luckyorange\.com$/i,
];

type Held = { node: HTMLScriptElement; parent: Node; category: GuardCategory };

const allowed: Record<GuardCategory, boolean> = { analytics: false, advertising: false };
const held: Held[] = [];
let installed = false;

/** Which category a script URL belongs to, or null when the guard does not cover it. */
export function scriptCategory(src: string): GuardCategory | null {
  let host = '';
  try {
    host = new URL(src, window.location.href).hostname;
  } catch {
    return null;
  }
  if (ADVERTISING_SCRIPT_HOSTS.some((re) => re.test(host))) return 'advertising';
  if (ANALYTICS_SCRIPT_HOSTS.some((re) => re.test(host))) return 'analytics';
  return null;
}

function shouldHold(node: Node): GuardCategory | null {
  if (!(node instanceof HTMLScriptElement) || !node.src) return null;
  const category = scriptCategory(node.src);
  return category && !allowed[category] ? category : null;
}

/** Patch DOM insertion once so held vendors cannot load while their category is off. */
export function installScriptGuard(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const proto = Node.prototype;
  const append = proto.appendChild;
  const insertBefore = proto.insertBefore;
  proto.appendChild = function <T extends Node>(this: Node, node: T): T {
    const category = shouldHold(node);
    if (category) {
      held.push({ node: node as unknown as HTMLScriptElement, parent: this, category });
      return node;
    }
    return append.call(this, node) as T;
  };
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    const category = shouldHold(node);
    if (category) {
      held.push({ node: node as unknown as HTMLScriptElement, parent: this, category });
      return node;
    }
    return insertBefore.call(this, node, ref) as T;
  };
  // Scripts already in the page before the guard (none expected) are left alone.
  (window as unknown as { __astoriaScriptGuard?: unknown }).__astoriaScriptGuard = { held, allowed };
}

/** Update the allowed categories and play back any held scripts that are now allowed. */
export function setScriptGuardConsent(next: Readonly<{ analytics: boolean; advertising: boolean }>): void {
  allowed.analytics = next.analytics;
  allowed.advertising = next.advertising;
  for (let i = held.length - 1; i >= 0; i -= 1) {
    const h = held[i];
    if (!allowed[h.category]) continue;
    held.splice(i, 1);
    const target = h.parent.isConnected ? h.parent : document.head;
    target.appendChild(h.node);
  }
}

/** Number of scripts currently held back (for tests and debugging). */
export function heldScriptCount(): number {
  return held.length;
}
