import { createHmac } from "node:crypto";
import type { Attribution } from "./attribution";
import type { Journey } from "./journey";

// Sends demo requests to the Sales Tracker's Inbound Leads tab. Off unless both settings are present.
// The tracker verifies HMAC-SHA256 over `${timestamp}.${body}` with the shared INBOUND_SECRET_WEBSITE.

const POST_TIMEOUT_MS = 10_000;

export type DemoRequest = {
    fullName: string;
    workEmail: string;
    organization: string;
    phone: string;
    role: string;
    message: string;
    attribution: Attribution | null;
    journey: Journey | null;
};

type Config = { url: string; secret: string };

function config(): Config | null {
    const url = process.env.SALES_INBOUND_URL?.trim();
    const secret = process.env.SALES_INBOUND_SECRET?.trim();
    if (!url || !secret) return null;
    return { url, secret };
}

export function inboundPayload(request: DemoRequest, submittedAt: Date) {
    return {
        source: "website_contact",
        externalId: null,
        fullName: request.fullName,
        email: request.workEmail,
        organization: request.organization,
        organizationType: null,
        jobRole: request.role || null,
        phone: request.phone || null,
        message: request.message || null,
        submittedAt: submittedAt.toISOString(),
        ...(request.attribution ? { attribution: request.attribution } : {}),
        ...(request.journey ? { journey: request.journey } : {}),
    };
}

export function signedRequest(payload: ReturnType<typeof inboundPayload>, secret: string, now: Date) {
    const body = JSON.stringify(payload);
    const timestamp = String(Math.floor(now.getTime() / 1000));
    const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
    return {
        body,
        headers: {
            "Content-Type": "application/json",
            "X-Nuvae-Timestamp": timestamp,
            "X-Nuvae-Signature": `sha256=${signature}`,
        },
    };
}

/** Never throws: a Sales Tracker outage must not break the contact form. */
export async function sendToSalesTracker(request: DemoRequest): Promise<"sent" | "skipped" | "failed"> {
    const settings = config();
    if (!settings) return "skipped";
    try {
        const now = new Date();
        const { body, headers } = signedRequest(inboundPayload(request, now), settings.secret, now);
        const res = await fetch(settings.url, {
            method: "POST",
            headers,
            body,
            signal: AbortSignal.timeout(POST_TIMEOUT_MS),
        });
        if (res.ok) return "sent";
        console.error(`[contact] Sales Tracker refused the lead with HTTP ${res.status}`);
        return "failed";
    } catch (err) {
        console.error(`[contact] Sales Tracker unreachable: ${(err as Error)?.name ?? "Error"}`);
        return "failed";
    }
}
