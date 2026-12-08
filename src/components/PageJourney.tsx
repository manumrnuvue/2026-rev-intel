"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
    BOOKED_FROM_KEY,
    CONTACT_PATH,
    JOURNEY_KEY,
    addTime,
    bookingPage,
    readVisits,
    recordVisit,
    type PageVisit,
} from "../lib/journey";

function load(): PageVisit[] {
    try {
        return readVisits(localStorage.getItem(JOURNEY_KEY), Date.now());
    } catch {
        return [];
    }
}

function save(list: PageVisit[]) {
    try {
        localStorage.setItem(JOURNEY_KEY, JSON.stringify(list));
    } catch {
        // Storage blocked or full: the form still works, just without the journey.
    }
}

// Per tab, so a page open in another tab is never taken for the one the visitor booked from.
function rememberBookingPage(previous: string | null) {
    try {
        const page = bookingPage(previous, document.referrer, window.location.origin);
        if (page) sessionStorage.setItem(BOOKED_FROM_KEY, page);
        else sessionStorage.removeItem(BOOKED_FROM_KEY);
    } catch {
        // Storage blocked: the journey still goes, without a booking page.
    }
}

// Counts only the time the tab is visible, so a page left open overnight is not read as interest.
export default function PageJourney() {
    const pathname = usePathname();
    const previous = useRef<string | null>(null);

    useEffect(() => {
        if (!pathname) return;
        if (pathname === CONTACT_PATH && previous.current !== CONTACT_PATH) rememberBookingPage(previous.current);
        previous.current = pathname;
        const { list, visit } = recordVisit(load(), pathname, Date.now());
        if (!visit) return;
        save(list);
        let since = document.visibilityState === "visible" ? Date.now() : null;

        const flush = () => {
            if (since === null) return;
            save(addTime(load(), visit, (Date.now() - since) / 1000));
            since = null;
        };
        const onVisibility = () => {
            if (document.visibilityState === "visible") since = Date.now();
            else flush();
        };

        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pagehide", flush);
        return () => {
            flush();
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("pagehide", flush);
        };
    }, [pathname]);

    return null;
}
