// The pages a visitor read before asking for a demo. Kept in their own browser and sent only with the contact form.
export const JOURNEY_KEY = "nuvae_journey";
const MAX_PAGES = 10;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_SECONDS = 24 * 60 * 60;
const CONTACT_PATH = "/contact";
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

export function recordVisit(list: PageVisit[], path: string, now: number): PageVisit[] {
    if (!PATH.test(path) || list.at(-1)?.path === path) return list;
    return [...list, { path, seconds: 0, at: new Date(now).toISOString() }].slice(-MAX_PAGES);
}

export function addTime(list: PageVisit[], seconds: number): PageVisit[] {
    const last = list.at(-1);
    if (!last || seconds <= 0) return list;
    return [...list.slice(0, -1), { ...last, seconds: Math.min(last.seconds + Math.round(seconds), MAX_SECONDS) }];
}

// The booking page is the last page read before /contact: every "Book a walkthrough" button links there.
export function journeyForForm(list: PageVisit[]): Journey | null {
    const pages = list.filter((v) => v.path !== CONTACT_PATH);
    if (!pages.length) return null;
    return { bookedFrom: pages.at(-1)?.path ?? null, pages };
}

export function parseJourney(value: unknown): Journey | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const source = value as Record<string, unknown>;
    const pages = visits(source.pages).filter((v) => v.path !== CONTACT_PATH);
    if (!pages.length) return null;
    const bookedFrom = typeof source.bookedFrom === "string" && PATH.test(source.bookedFrom) ? source.bookedFrom : null;
    return { bookedFrom, pages };
}
