"use client";

import { useEffect } from "react";
import { ATTRIBUTION_COOKIE, firstTouchCookie } from "../lib/attribution";

export default function FirstTouch() {
    useEffect(() => {
        if (document.cookie.split("; ").some((c) => c.startsWith(`${ATTRIBUTION_COOKIE}=`))) return;
        document.cookie = firstTouchCookie(new URL(window.location.href), document.referrer);
    }, []);
    return null;
}
