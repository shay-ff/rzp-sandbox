"use client";

import { useCredentialsContext } from "@/context/AppContext";
import { useEffect, useState } from "react";

interface CredentialsPanelProps {
  onKeyIdChange?: (id: string) => void;
}

export function CredentialsPanel({ onKeyIdChange }: CredentialsPanelProps) {
  const credentials = useCredentialsContext();
  const [editingSecret, setEditingSecret] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (onKeyIdChange) onKeyIdChange(credentials.keyId);
  }, [credentials.keyId, onKeyIdChange]);

  const copyCredentials = async () => {
    try {
      const response = await fetch("/api/session/credentials", { method: "POST" });
      if (!response.ok) throw new Error("Credentials are not available");
      const data = await response.json();
      if (!data.credentials) throw new Error("Credentials are not available");
      await navigator.clipboard.writeText(data.credentials);
      setCopyStatus("copied");
      setTimeout(() => setCopyStatus("idle"), 2000);
    } catch {
      setCopyStatus("error");
      setTimeout(() => setCopyStatus("idle"), 2000);
    }
  };

  return (
    <div className="px-4 py-4 border-b border-border space-y-2">
      <p className="text-[10px] text-text-low tracking-widest uppercase mb-3">Credentials</p>
      <input
        placeholder="Key ID"
        value={credentials.keyId}
        onChange={(e) => credentials.setKeyId(e.target.value)}
        className="w-full bg-bg border border-border rounded-md px-3 py-1.5 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors"
      />
      <input
        type={credentials.showSecret ? "text" : "password"}
        placeholder="Key Secret"
        value={
          editingSecret
            ? credentials.keySecret
            : credentials.keySecret || (credentials.hasStoredSecret ? "****************" : "")
        }
        onChange={(e) => credentials.setKeySecret(e.target.value)}
        onFocus={() => setEditingSecret(true)}
        onBlur={() => {
          if (!credentials.keySecret) setEditingSecret(false);
        }}
        className="w-full bg-bg border border-border rounded-md px-3 py-1.5 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors"
      />
      <label className="flex items-center gap-2 text-[10px] text-text-medium select-none cursor-pointer">
        <input
          type="checkbox"
          checked={credentials.showSecret}
          onChange={async (e) => {
            const checked = e.target.checked;
            credentials.setShowSecret(checked);
            if (checked) await credentials.revealStoredSecret();
          }}
          className="accent-primary"
        />
        Show secret
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={credentials.saveCredentials}
          disabled={credentials.saving}
          className={`w-full py-1.5 rounded-md text-xs font-semibold tracking-wide transition-all ${
            credentials.credsSaved
              ? "bg-success-bg border border-success/30 text-success"
              : "bg-primary-bg border border-primary/30 text-primary hover:bg-primary/20"
          }`}
        >
          {credentials.saving ? "saving…" : credentials.credsSaved ? "✓ saved" : "save"}
        </button>
        <button
          onClick={credentials.clearCredentials}
          className="w-full py-1.5 rounded-md text-xs font-semibold tracking-wide transition-all bg-error-bg border border-error/30 text-error hover:bg-error/20"
        >
          clear
        </button>
      </div>
      {credentials.credError && <p className="text-[10px] text-error mt-1">{credentials.credError}</p>}
      {credentials.credsSaved && (
        <button
          onClick={copyCredentials}
          title="Copy the saved credentials"
          className="w-full py-1.5 rounded-md text-xs font-semibold tracking-wide transition-all bg-surface border border-border text-text-high hover:bg-surface-hover"
        >
          {copyStatus === "copied" ? "copied" : copyStatus === "error" ? "copy failed" : "copy credentials"}
        </button>
      )}
    </div>
  );
}
