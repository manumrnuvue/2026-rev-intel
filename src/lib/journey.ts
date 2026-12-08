// The pages a visitor read before asking for a demo. Kept in their own browser and sent only with the contact form.
export const JOURNEY_KEY = "nuvae_journey";
export const BOOKED_FROM_KEY = "nuvae_booked_from";
const MAX_PAGES = 10;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_SECONDS = 24 * 60 * 60;
const SESSION_GAP_MS = 30 * 60 * 1000;
export const CONTACT_PATH = "/contact";
const PATH = /^\/[A-Za-z0-9\-/]{0,120}$/;

export type PageVisit = { path: string; seconds: number; at: string };
export type Journey = { bookedFrom: string | null; pages: PageVisit[] };

function visit(value: unknown): PageVisit | null {
    if (!value || typeof value !== "object") return null;
    const { path, seconds, at } = value as Record<string, unknown>;
    if (typeof path !== "string" || !PATH.test(path)) return null;
    const time = typeof at === "string" ? new Date(at) : null;
    if (!time || Number.isNaN(time.getTime())) return null;
    const secs = typeof seconds === "number" && Number.isFinite(seconds) ? Math.round(seconds) : 0;
    return { path, seconds: Math.min(Math.max(secs, 0), MAX_SECONDS), at: time.toISOString() };
}

function visits(value: unknown): PageVisit[] {
    return Array.isArray(value) ? value.slice(-MAX_PAGES).map(visit).filter((v): v is PageVisit => v !== null) : [];
}

export function readVisits(raw: string | null, now: number): PageVisit[] {
    if (!raw) return [];
    try {
        return visits(JSON.parse(raw)).filter((v) => now - new Date(v.at).getTime() < MAX_AGE_MS);
    } catch {
        return [];
    }
}

const atMs = (visit: PageVisit) => new Date(visit.at).getTime();

/** Returns the list with this page on the end, and the entry its read time belongs to. A reload or quick return reuses the last entry. */
export function recordVisit(list: PageVisit[], path: string, now: number): { list: PageVisit[]; visit: PageVisit | null } {
    if (!PATH.test(path)) return { list, visit: null };
    const last = list.at(-1);
    if (last?.path === path && now - atMs(last) < SESSION_GAP_MS) return { list, visit: last };
    const visit = { path, seconds: 0, at: new Date(now).toISOString() };
    return { list: [...list, visit].slice(-MAX_PAGES), visit };
}

// Matched by path and start time, not by position: another tab may have added pages since this one opened.
export function addTime(list: PageVisit[], visit: Pick<PageVisit, "path" | "at">, seconds: number): PageVisit[] {
    const secs = Math.round(seconds);
    if (secs <= 0) return list;
    return list.map((v) =>
        v.path === visit.path && v.at === visit.at ? { ...v, seconds: Math.min(v.seconds + secs, MAX_SECONDS) } : v,
    );
}

const sitePath = (path: string | null | undefined) => (path && PATH.test(path) && path !== CONTACT_PATH ? path : null);

// The page this tab left to reach /contact, else a same-site referrer (a link opened in a new tab). Arriving from outside books from nowhere.
export function bookingPage(previous: string | null, referrer: string, origin: string): string | null {
    if (previous) return sitePath(previous);
    try {
        const url = new URL(referrer);
        return url.origin === origin ? sitePath(url.pathname) : null;
    } catch {
        return null;
    }
}

export function journeyForForm(list: PageVisit[], bookedFrom: string | null): Journey | null {
    const pages = list.filter((v) => v.path !== CONTACT_PATH);
    if (!pages.length) return null;
    return { bookedFrom: sitePath(bookedFrom), pages };
}

export function parseJourney(value: unknown): Journey | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const source = value as Record<string, unknown>;
    const pages = visits(source.pages).filter((v) => v.path !== CONTACT_PATH);
    if (!pages.length) return null;
    const bookedFrom = typeof source.bookedFrom === "string" && PATH.test(source.bookedFrom) ? source.bookedFrom : null;
    return { bookedFrom, pages };
}
