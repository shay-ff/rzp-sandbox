import { NextResponse } from "next/server";
import { expireCredentialsIfNeeded, getSession } from "../../../../lib/session";
import type { RequestHistoryEntry } from "../../../../lib/history";
import { HISTORY_MAX_ITEMS } from "../../../../lib/history";

const HISTORY_SESSION_JSON_LIMIT = 1200;

const truncate = (value: string, limit: number) =>
  value.length <= limit ? value : `${value.slice(0, limit - 1)}…`;

const sanitizeEntry = (entry: RequestHistoryEntry): RequestHistoryEntry => ({
  id: truncate(String(entry.id || ""), 80),
  endpointId: truncate(String(entry.endpointId || ""), 80),
  endpointLabel: truncate(String(entry.endpointLabel || ""), 120),
  endpointGroup: entry.endpointGroup ? truncate(entry.endpointGroup, 80) : undefined,
  method: truncate(String(entry.method || ""), 12),
  url: truncate(String(entry.url || ""), 240),
  requestBody: null,
  requestHeaders: {},
  responseSummary: truncate(String(entry.responseSummary || ""), 240),
  responsePreview: truncate(String(entry.responseSummary || ""), 240),
  responseBody: truncate(String(entry.responseSummary || ""), 240),
  responseContentType: undefined,
  responseTruncated: false,
  status: entry.status,
  timestamp: truncate(String(entry.timestamp || ""), 40),
  completedAt: entry.completedAt ? truncate(entry.completedAt, 40) : undefined,
  latencyMs: entry.latencyMs,
  variantKey: entry.variantKey ? truncate(entry.variantKey, 80) : undefined,
});

const trimToSessionBudget = (entries: RequestHistoryEntry[]) => {
  let trimmed: RequestHistoryEntry[] = [];

  for (let index = entries.length - 1; index >= 0 && trimmed.length < HISTORY_MAX_ITEMS; index -= 1) {
    const candidate = [entries[index], ...trimmed];
    if (Buffer.byteLength(JSON.stringify(candidate), "utf8") > HISTORY_SESSION_JSON_LIMIT) {
      break;
    }
    trimmed = candidate;
  }

  return trimmed;
};

const readHistory = async () => {
  const session = await getSession();
  return Array.isArray(session.requestHistory) ? (session.requestHistory as RequestHistoryEntry[]) : [];
};

export async function GET() {
  const history = await readHistory();
  return NextResponse.json({ history });
}

export async function POST(req: Request) {
  const session = await getSession();
  expireCredentialsIfNeeded(session);
  const incoming = (await req.json()) as RequestHistoryEntry;
  const existingHistory = Array.isArray(session.requestHistory)
    ? session.requestHistory.map(sanitizeEntry)
    : [];
  const nextHistory = trimToSessionBudget([...existingHistory, sanitizeEntry(incoming)]);
  session.requestHistory = nextHistory;
  await session.save();
  return NextResponse.json({ history: nextHistory });
}

export async function DELETE() {
  const session = await getSession();
  session.requestHistory = [];
  await session.save();
  return NextResponse.json({ success: true });
}