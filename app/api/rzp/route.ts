import { expireCredentialsIfNeeded, getSession } from "../../../lib/session";
import { NextResponse } from "next/server";

const UPSTREAM_TIMEOUT_MS = 10_000;

export async function POST(req: Request) {
  const requestStartedAt = performance.now();
  const session = await getSession();
  const sessionMs = Math.round(performance.now() - requestStartedAt);
  if (expireCredentialsIfNeeded(session)) await session.save();

  if (!session.keyId || !session.keySecret) {
    return NextResponse.json({ error: "No credentials in session" }, { status: 401 });
  }

  const { method, url, body, headers: requestHeaders } = await req.json();
  const upstreamStartedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...requestHeaders,
        Authorization:
          "Basic " +
          Buffer.from(`${session.keyId}:${session.keySecret}`).toString("base64"),
      },
      ...(method !== "GET" && { body: JSON.stringify(body) }),
      signal: controller.signal,
    });
    const upstreamMs = Math.round(performance.now() - upstreamStartedAt);

    const contentType = response.headers.get("content-type") || "";
    const isJsonResponse = contentType.includes("application/json");

    if (isJsonResponse) {
      const parseStartedAt = performance.now();
      const data = await response.json();
      const parseMs = Math.round(performance.now() - parseStartedAt);
      const totalMs = Math.round(performance.now() - requestStartedAt);
      console.info("[api/rzp] completed", {
        method,
        url,
        status: response.status,
        sessionMs,
        upstreamMs,
        parseMs,
        totalMs,
      });
      const result = NextResponse.json({
        status: response.status,
        contentType,
        isJson: true,
        data,
      });
      result.headers.set(
        "Server-Timing",
        `session;dur=${sessionMs}, upstream;dur=${upstreamMs}, parse;dur=${parseMs}`
      );
      return result;
    }

    const parseStartedAt = performance.now();
    const text = await response.text();
    const parseMs = Math.round(performance.now() - parseStartedAt);
    const totalMs = Math.round(performance.now() - requestStartedAt);
    console.info("[api/rzp] completed", {
      method,
      url,
      status: response.status,
      sessionMs,
      upstreamMs,
      parseMs,
      totalMs,
    });
    const result = NextResponse.json({
      status: response.status,
      contentType,
      isJson: false,
      raw: text,
    });
    result.headers.set(
      "Server-Timing",
      `session;dur=${sessionMs}, upstream;dur=${upstreamMs}, parse;dur=${parseMs}`
    );
    return result;
  } catch (err: unknown) {
    const upstreamMs = Math.round(performance.now() - upstreamStartedAt);
    const errorName = err instanceof Error ? err.name : "";
    const errorMessage = err instanceof Error ? err.message : "Upstream request failed";
    const timedOut = errorName === "AbortError";
    console.error("[api/rzp] failed", {
      method,
      url,
      sessionMs,
      upstreamMs,
      totalMs: Math.round(performance.now() - requestStartedAt),
      code: timedOut ? "UPSTREAM_TIMEOUT" : "UPSTREAM_REQUEST_FAILED",
      error: errorMessage,
    });
    return NextResponse.json(
      {
        error: timedOut
          ? `Razorpay did not respond within ${UPSTREAM_TIMEOUT_MS / 1000} seconds`
          : errorMessage,
        code: timedOut ? "UPSTREAM_TIMEOUT" : "UPSTREAM_REQUEST_FAILED",
        upstreamMs,
      },
      {
        status: timedOut ? 504 : 502,
        headers: { "Server-Timing": `upstream;dur=${upstreamMs}` },
      }
    );
  } finally {
    clearTimeout(timeout);
  }
}