"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { HISTORY_STORAGE_KEY, type RequestHistoryEntry } from "@/lib/history";

export function useHistory() {
  const [requestHistory, setRequestHistory] = useState<RequestHistoryEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const hasHydratedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const loadHistory = async () => {
      try {
        const stored = window.localStorage.getItem(HISTORY_STORAGE_KEY);
        const parsed = stored ? JSON.parse(stored) : [];
        if (Array.isArray(parsed) && parsed.length) {
          if (!cancelled) setRequestHistory(parsed);
          return;
        }
      } catch {
        // Fall through to the session API when local storage is unavailable.
      }

      try {
        const response = await fetch("/api/session/history");
        const data = await response.json();
        if (!cancelled && Array.isArray(data.history) && data.history.length) {
          setRequestHistory(data.history);
        }
      } catch {
        // History loading is best-effort.
      }
    };

    loadHistory();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      return;
    }

    try {
      if (requestHistory.length) {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(requestHistory));
      } else {
        window.localStorage.removeItem(HISTORY_STORAGE_KEY);
      }
    } catch {
      // Persistence is best-effort; in-memory history still works.
    }
  }, [requestHistory]);

  const saveRequestHistory = useCallback(async (entry: RequestHistoryEntry) => {
    setRequestHistory((current) => [...current, entry].slice(-20));
    try {
      const sessionEntry: RequestHistoryEntry = {
        ...entry,
        requestBody: null,
        requestHeaders: {},
        responsePreview: entry.responseSummary,
        responseBody: entry.responseSummary,
      };
      await fetch("/api/session/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sessionEntry),
      });
    } catch {
      // History persistence is best-effort and must not block the request UI.
    }
  }, []);

  const clearRequestHistory = useCallback(async () => {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    try {
      await fetch("/api/session/history", { method: "DELETE" });
    } catch {
      // The local history has already been cleared.
    }
    setRequestHistory([]);
  }, []);

  return {
    requestHistory,
    setRequestHistory,
    historyOpen,
    setHistoryOpen,
    saveRequestHistory,
    clearRequestHistory,
  };
}
