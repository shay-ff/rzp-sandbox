"use client";

import { useState, useEffect, useCallback } from "react";

export function useCredentials() {
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [credsSaved, setCredsSaved] = useState(false);
  const [credError, setCredError] = useState("");
  const [saving, setSaving] = useState(false);
  const hasStoredSecret = credsSaved && !keySecret;

  useEffect(() => {
    fetch("/api/session")
      .then((r) => r.json())
      .then((data) => {
        if (data.keyId) {
          setKeyId(data.keyId);
        }
        setCredsSaved(Boolean(data.hasCredentials));
      })
      .catch(() => {});
  }, []);

  const saveCredentials = useCallback(async () => {
    if (!keyId || !keySecret) return;
    if (!keyId.startsWith("rzp_test_") && !keyId.startsWith("rzp_live_")) {
      setCredError("Key ID should start with 'rzp_test_' or 'rzp_live_'");
      return;
    }
    setCredError("");
    setSaving(true);
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyId, keySecret }),
      });
      if (!response.ok) throw new Error("Could not save credentials");
      setCredsSaved(true);
      setKeySecret("");
      setShowSecret(false);
    } catch (error) {
      setCredError(error instanceof Error ? error.message : "Could not save credentials");
    } finally {
      setSaving(false);
    }
  }, [keyId, keySecret]);

  const clearCredentials = useCallback(async () => {
    await fetch("/api/session", { method: "DELETE" });
    setKeyId("");
    setKeySecret("");
    setCredError("");
    setCredsSaved(false);
    setShowSecret(false);
  }, []);

  const revealStoredSecret = useCallback(async () => {
    if (keySecret || !credsSaved) return;
    try {
      const response = await fetch("/api/session/credentials", { method: "POST" });
      if (!response.ok) throw new Error("Credentials are not available");
      const data = await response.json();
      if (!data.keySecret) throw new Error("Credentials are not available");
      setKeySecret(data.keySecret);
    } catch (error) {
      setCredError(error instanceof Error ? error.message : "Could not load saved secret");
    }
  }, [keySecret, credsSaved]);

  return {
    keyId,
    setKeyId,
    keySecret,
    hasStoredSecret,
    setKeySecret,
    showSecret,
    setShowSecret,
    credsSaved,
    saving,
    credError,
    saveCredentials,
    clearCredentials,
    revealStoredSecret,
  };
}
