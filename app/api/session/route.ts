import {
  CREDENTIALS_TTL_SECONDS,
  expireCredentialsIfNeeded,
  getSession,
} from "../../../lib/session";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await getSession();
  const expired = expireCredentialsIfNeeded(session);
  if (expired) await session.save();
  return NextResponse.json({
    keyId: session.keyId || null,
    hasCredentials: Boolean(session.keyId && session.keySecret),
  });
}

export async function POST(req: Request) {
  const requestStartedAt = performance.now();
  const { keyId, keySecret } = await req.json();
  const bodyParseMs = Math.round(performance.now() - requestStartedAt);
  const sessionStartedAt = performance.now();
  const session = await getSession();
  const sessionReadMs = Math.round(performance.now() - sessionStartedAt);
  expireCredentialsIfNeeded(session);
  session.keyId = keyId;
  session.keySecret = keySecret;
  session.credentialsExpiresAt = Date.now() + CREDENTIALS_TTL_SECONDS * 1000;
  // Full request/response history lives in browser storage; do not inflate the
  // encrypted credential cookie with potentially large response bodies.
  delete session.requestHistory;
  const saveStartedAt = performance.now();
  await session.save();
  const saveMs = Math.round(performance.now() - saveStartedAt);
  const totalMs = Math.round(performance.now() - requestStartedAt);
  console.info("[api/session] credentials saved", {
    bodyParseMs,
    sessionReadMs,
    saveMs,
    totalMs,
  });
  const response = NextResponse.json({ success: true });
  response.headers.set(
    "Server-Timing",
    `body;dur=${bodyParseMs}, session;dur=${sessionReadMs}, save;dur=${saveMs}`
  );
  return response;
}

export async function DELETE() {
  const session = await getSession();
  delete session.keyId;
  delete session.keySecret;
  delete session.credentialsExpiresAt;
  await session.save();
  return NextResponse.json({ success: true });
}