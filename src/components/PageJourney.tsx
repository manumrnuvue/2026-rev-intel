"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { JOURNEY_KEY, addTime, readVisits, recordVisit, type PageVisit } from "../lib/journey";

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

// Counts only the time the tab is visible, so a page left open overnight is not read as interest.
export default function PageJourney() {
    const pathname = usePathname();

    useEffect(() => {
        if (!pathname) return;
        save(recordVisit(load(), pathname, Date.now()));
        let since = document.visibilityState === "visible" ? Date.now() : null;

        const flush = () => {
            if (since === null) return;
            save(addTime(load(), (Date.now() - since) / 1000));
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
