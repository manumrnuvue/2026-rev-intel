// Same cookie and format as Rate Explorer (apps/rate-explorer/src/explorer/attribution.ts), shared on .nuvae.ai.
export const ATTRIBUTION_COOKIE = "nuvae_attr";
const MAX_AGE = 90 * 24 * 60 * 60;
const MAX_VALUE = 300;
const MAX_COOKIE = 1500;

const KEYS = ["utmSource", "utmMedium", "utmCampaign", "utmContent", "landingPage", "referrer"] as const;
const UTM_PARAMS = {
    utmSource: "utm_source",
    utmMedium: "utm_medium",
    utmCampaign: "utm_campaign",
    utmContent: "utm_content",
} as const;

export type Attribution = Partial<Record<(typeof KEYS)[number], string>>;

function clip(value: string | null | undefined): string | undefined {
    const trimmed = value?.trim();
    return trimmed ? trimmed.slice(0, MAX_VALUE) : undefined;
}

function compact(value: Attribution): Attribution {
    return Object.fromEntries(Object.entries(value).filter(([, v]) => v)) as Attribution;
}

function isOwnHost(host: string): boolean {
    return host === "nuvae.ai" || host.endsWith(".nuvae.ai") || host === "localhost" || host === "127.0.0.1";
}

// Referrer is reduced to its host: a full referring URL can carry the visitor's search terms or tokens.
function externalReferrerHost(referrer: string): string | undefined {
    try {
        const host = new URL(referrer).hostname.toLowerCase();
        return isOwnHost(host) ? undefined : clip(host);
    } catch {
        return undefined;
    }
}

export function attributionFromVisit(url: URL, referrer: string): Attribution {
    const visit: Attribution = { landingPage: clip(url.pathname), referrer: externalReferrerHost(referrer) };
    for (const [key, param] of Object.entries(UTM_PARAMS)) {
        visit[key as keyof typeof UTM_PARAMS] = clip(url.searchParams.get(param));
    }
    return compact(visit);
}

// Server cookie APIs hand the value over decoded and document.cookie encoded; both forms are accepted.
export function parseAttribution(raw: string | undefined | null): Attribution | null {
    if (!raw || raw.length > MAX_COOKIE) return null;
    let decoded: unknown;
    try {
        decoded = JSON.parse(raw.startsWith("{") ? raw : decodeURIComponent(raw));
    } catch {
        return null;
    }
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) return null;
    const source = decoded as Record<string, unknown>;
    const parsed = compact(
        Object.fromEntries(KEYS.map((key) => [key, typeof source[key] === "string" ? clip(source[key] as string) : undefined])),
    );
    return Object.keys(parsed).length ? parsed : null;
}

export function firstTouchCookie(location: URL, referrer: string): string {
    const value = encodeURIComponent(JSON.stringify(attributionFromVisit(location, referrer)));
    const host = location.hostname.toLowerCase();
    const domain = host === "nuvae.ai" || host.endsWith(".nuvae.ai") ? "; Domain=.nuvae.ai" : "";
    const secure = location.protocol === "https:" ? "; Secure" : "";
    return `${ATTRIBUTION_COOKIE}=${value}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax${domain}${secure}`;
}
