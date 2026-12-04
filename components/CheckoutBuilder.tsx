"use client";

import { useState, useCallback, useRef } from "react";
import {
  type PaymentMethodConfig,
  type CheckoutOptions,
  type CustomOptionField,
  PAYMENT_METHODS,
  BANK_ISSUERS,
  CARD_NETWORKS,
  WALLETS,
  PAYLATER_PROVIDERS,
  CURRENCY_PRESETS,
  DEFAULT_CHECKOUT_OPTIONS,
  generateCheckoutCode,
  buildCheckoutOptions,
  applyCustomOptions,
  removeOptionPaths,
} from "@/lib/checkoutConfig";
import { CheckoutCodePreview } from "./CheckoutCodePreview";
import { loadRazorpay } from "@/lib/utils/loadRazorpay";

interface DragState {
  draggedId: string | null;
  draggedOverId: string | null;
}

function FieldHeader({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label className="text-[10px] text-text-medium tracking-widest uppercase">
        {label}
      </label>
      <button
        type="button"
        onClick={onRemove}
        title={`Remove ${label}`}
        className="rounded px-1 text-sm leading-none text-text-low transition-colors hover:text-error"
      >
        ×
      </button>
    </div>
  );
}

export function CheckoutBuilder({ initialOrderId = "" }: { initialOrderId?: string }) {
  const [options, setOptions] = useState<CheckoutOptions>(() => ({
    ...DEFAULT_CHECKOUT_OPTIONS,
    order_id: initialOrderId,
  }));
  const [methods, setMethods] = useState<PaymentMethodConfig[]>(PAYMENT_METHODS);
  const [customFields, setCustomFields] = useState<CustomOptionField[]>([]);
  const [removedFields, setRemovedFields] = useState<Record<string, boolean>>({});
  const customFieldIdRef = useRef(0);
  const [dragState, setDragState] = useState<DragState>({ draggedId: null, draggedOverId: null });
  const [showTestModal, setShowTestModal] = useState(false);
  const [testResult, setTestResult] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const updateOption = useCallback(<K extends keyof CheckoutOptions>(
    key: K,
    value: CheckoutOptions[K]
  ) => {
    setOptions((prev) => ({ ...prev, [key]: value }));
  }, []);

  const updatePrefill = useCallback((field: string, value: string) => {
    setOptions((prev) => ({
      ...prev,
      prefill: { ...prev.prefill, [field]: value },
    }));
  }, []);

  const updateTheme = useCallback((color: string) => {
    setOptions((prev) => ({
      ...prev,
      theme: { color },
    }));
  }, []);

  const addCustomField = useCallback(() => {
    customFieldIdRef.current += 1;
    const id = `field-${customFieldIdRef.current}`;
    setCustomFields((prev) => [...prev, { id, key: "", value: "" }]);
  }, []);

  const updateCustomField = useCallback((id: string, patch: Partial<CustomOptionField>) => {
    setCustomFields((prev) =>
      prev.map((field) => (field.id === id ? { ...field, ...patch } : field))
    );
  }, []);

  const removeCustomField = useCallback((id: string) => {
    setCustomFields((prev) => prev.filter((field) => field.id !== id));
  }, []);

  const removeField = useCallback((path: string) => {
    setRemovedFields((prev) => ({ ...prev, [path]: true }));
  }, []);

  const restoreFields = useCallback(() => {
    setRemovedFields({});
  }, []);

  const isFieldRemoved = useCallback(
    (path: string) => Boolean(removedFields[path]),
    [removedFields]
  );

  const removedPaths = Object.keys(removedFields).filter((path) => removedFields[path]);

  const toggleMethod = useCallback((id: string) => {
    setMethods((prev) =>
      prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m))
    );
  }, []);

  const updateMethodConfig = useCallback((id: string, config: Record<string, any>) => {
    setMethods((prev) =>
      prev.map((m) => (m.id === id ? { ...m, config: { ...m.config, ...config } } : m))
    );
  }, []);

  const handleDragStart = useCallback((id: string) => {
    setDragState({ draggedId: id, draggedOverId: null });
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, id: string) => {
    e.preventDefault();
    setDragState((prev) => ({ ...prev, draggedOverId: id }));
  }, []);

  const handleDragEnd = useCallback(() => {
    setDragState({ draggedId: null, draggedOverId: null });
  }, []);

  const handleDrop = useCallback((e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const draggedId = dragState.draggedId;
    if (!draggedId || draggedId === targetId) {
      setDragState({ draggedId: null, draggedOverId: null });
      return;
    }

    setMethods((prev) => {
      const draggedIndex = prev.findIndex((m) => m.id === draggedId);
      const targetIndex = prev.findIndex((m) => m.id === targetId);
      if (draggedIndex === -1 || targetIndex === -1) return prev;

      const newMethods = [...prev];
      const [removed] = newMethods.splice(draggedIndex, 1);
      newMethods.splice(targetIndex, 0, removed);

      return newMethods.map((m, i) => ({ ...m, order: i + 1 }));
    });

    setDragState({ draggedId: null, draggedOverId: null });
  }, [dragState.draggedId]);

  const toggleIssuer = useCallback((methodId: string, issuerCode: string, issuerList: string) => {
    const current = methods.find((m) => m.id === methodId)?.config[issuerList] || [];
    const exists = current.includes(issuerCode);
    const updated = exists ? current.filter((c: string) => c !== issuerCode) : [...current, issuerCode];
    updateMethodConfig(methodId, { [issuerList]: updated });
  }, [methods, updateMethodConfig]);

  const toggleWallet = useCallback((walletCode: string) => {
    const current = methods.find((m) => m.id === "wallet")?.config.wallets || [];
    const exists = current.includes(walletCode);
    const updated = exists ? current.filter((c: string) => c !== walletCode) : [...current, walletCode];
    updateMethodConfig("wallet", { wallets: updated });
  }, [methods, updateMethodConfig]);

  const togglePaylaterProvider = useCallback((provider: string) => {
    const current = methods.find((m) => m.id === "paylater")?.config.providers || [];
    const exists = current.includes(provider);
    const updated = exists ? current.filter((c: string) => c !== provider) : [...current, provider];
    updateMethodConfig("paylater", { providers: updated });
  }, [methods, updateMethodConfig]);

  const generatedOptions = applyCustomOptions(
    removeOptionPaths(buildCheckoutOptions(options, methods), removedPaths),
    customFields
  );
  const code = generateCheckoutCode(generatedOptions);

  const copyCode = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const testCheckout = async () => {
    if (!options.key) {
      setTestResult("Error: Key is required to test checkout.");
      setShowTestModal(true);
      return;
    }
    try {
      await loadRazorpay();
      const rzp = new (window as any).Razorpay({
        ...generatedOptions,
        modal: {
          ...generatedOptions.modal,
          // Razorpay expects a function here; the builder only stores a boolean toggle.
          ondismiss: generatedOptions.modal?.ondismiss
            ? function () {
                console.log("Checkout form closed by user");
              }
            : undefined,
        },
        handler: function (response: any) {
          // Razorpay auto-closes on success, but close explicitly so the
          // overlay/iframe never lingers behind our own result modal.
          rzp.close();
          setTestResult(
            `Payment Success!\nPayment ID: ${response.razorpay_payment_id}\nOrder ID: ${response.razorpay_order_id}\nSignature: ${response.razorpay_signature}`
          );
          setShowTestModal(true);
        },
      });
      rzp.on("payment.failed", function (response: any) {
        // Razorpay keeps its modal open after a failure (to allow retry) —
        // close it first, otherwise its overlay stays stuck behind ours
        // and the page becomes unscrollable once our modal is dismissed.
        rzp.close();
        setTestResult(
          `Payment Failed!\nError: ${response.error.description}\nCode: ${response.error.code}`
        );
        setShowTestModal(true);
      });
      rzp.open();
    } catch (err: any) {
      setTestResult(`Error: ${err.message || "Failed to initialize checkout"}`);
      setShowTestModal(true);
    }
  };

  const enabledMethods = methods.filter((m) => m.enabled).sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-8">
      {/* Basic Fields */}
      <section className="rounded-lg border border-border bg-surface p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xs font-semibold text-text-high tracking-widest uppercase">
            Checkout Configuration
          </h2>
          {removedPaths.length > 0 && (
            <button
              onClick={restoreFields}
              className="rounded-md border border-border bg-bg px-2.5 py-1 text-[10px] font-semibold text-text-medium transition-colors hover:text-text-high"
            >
              restore removed ({removedPaths.length})
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {!isFieldRemoved("key") && (
            <div>
              <FieldHeader label="Key ID" onRemove={() => removeField("key")} />
              <input
                value={options.key}
                onChange={(e) => updateOption("key", e.target.value)}
                placeholder="rzp_test_... or rzp_live_..."
                className="w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors font-mono"
              />
              <p className="text-[10px] text-text-low mt-1">No credentials required. Just paste your key.</p>
            </div>
          )}
          {!isFieldRemoved("order_id") && (
            <div>
              <FieldHeader label="Order ID" onRemove={() => removeField("order_id")} />
              <input
                value={options.order_id || ""}
                onChange={(e) => updateOption("order_id", e.target.value)}
                placeholder="order_... (optional)"
                className="w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors font-mono"
              />
              <p className="text-[10px] text-text-low mt-1">Optional. Checkout can run without an order_id (amount-only mode).</p>
            </div>
          )}
          {!isFieldRemoved("amount") && (
            <div>
              <FieldHeader label="Amount (in paise)" onRemove={() => removeField("amount")} />
              <input
                type="number"
                value={options.amount}
                onChange={(e) => updateOption("amount", Number(e.target.value))}
                className="w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors"
              />
            </div>
          )}
          {!isFieldRemoved("currency") && (
            <div>
              <FieldHeader label="Currency" onRemove={() => removeField("currency")} />
              <select
                value={CURRENCY_PRESETS.includes(options.currency) ? options.currency : "custom"}
                onChange={(e) => {
                  if (e.target.value === "custom") {
                    updateOption("currency", "");
                  } else {
                    updateOption("currency", e.target.value);
                  }
                }}
                className="w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high outline-none focus:border-primary transition-colors"
              >
                {CURRENCY_PRESETS.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
                <option value="custom">Custom...</option>
              </select>
              {!CURRENCY_PRESETS.includes(options.currency) && (
                <input
                  value={options.currency}
                  onChange={(e) => updateOption("currency", e.target.value.toUpperCase())}
                  placeholder="e.g. SGD, AED, MYR"
                  maxLength={3}
                  className="mt-2 w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors font-mono uppercase"
                />
              )}
            </div>
          )}
          {!isFieldRemoved("name") && (
            <div>
              <FieldHeader label="Business Name" onRemove={() => removeField("name")} />
              <input
                value={options.name}
                onChange={(e) => updateOption("name", e.target.value)}
                className="w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors"
              />
            </div>
          )}
          {!isFieldRemoved("description") && (
            <div>
              <FieldHeader label="Description" onRemove={() => removeField("description")} />
              <input
                value={options.description}
                onChange={(e) => updateOption("description", e.target.value)}
                className="w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors"
              />
            </div>
          )}
          {!isFieldRemoved("prefill.name") && (
            <div>
              <FieldHeader label="Customer Name" onRemove={() => removeField("prefill.name")} />
              <input
                value={options.prefill.name}
                onChange={(e) => updatePrefill("name", e.target.value)}
                className="w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors"
              />
            </div>
          )}
          {!isFieldRemoved("prefill.email") && (
            <div>
              <FieldHeader label="Customer Email" onRemove={() => removeField("prefill.email")} />
              <input
                type="email"
                value={options.prefill.email}
                onChange={(e) => updatePrefill("email", e.target.value)}
                className="w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors"
              />
            </div>
          )}
          {!isFieldRemoved("prefill.contact") && (
            <div>
              <FieldHeader label="Customer Phone" onRemove={() => removeField("prefill.contact")} />
              <input
                value={options.prefill.contact}
                onChange={(e) => updatePrefill("contact", e.target.value)}
                className="w-full bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors"
              />
            </div>
          )}
          {!isFieldRemoved("theme.color") && (
            <div>
              <FieldHeader label="Theme Color" onRemove={() => removeField("theme.color")} />
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={options.theme.color}
                  onChange={(e) => updateTheme(e.target.value)}
                  className="h-8 w-8 rounded border border-border cursor-pointer bg-transparent"
                />
                <input
                  value={options.theme.color}
                  onChange={(e) => updateTheme(e.target.value)}
                  className="flex-1 bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high font-mono outline-none focus:border-primary transition-colors"
                />
              </div>
            </div>
          )}
        </div>
        {removedPaths.length > 0 && (
          <p className="mt-3 text-[10px] text-text-low">
            Removed fields are excluded from the generated code. Add them back from
            Custom Options if you need them.
          </p>
        )}
      </section>

      {/* Custom Options - dynamic key:value fields */}
      <section className="rounded-lg border border-border bg-surface p-5">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xs font-semibold text-text-high tracking-widest uppercase">
            Custom Options
          </h2>
          <button
            onClick={addCustomField}
            className="rounded-md border border-primary/30 bg-primary-bg px-3 py-1.5 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/20"
          >
            + Add field
          </button>
        </div>
        <p className="text-[10px] text-text-low mb-3">
          Add any option to the generated code. Use dot-notation for nested fields
          (e.g. <code className="font-mono">notes.order_ref</code>,{" "}
          <code className="font-mono">prefill.email</code>,{" "}
          <code className="font-mono">theme.color</code>). Values are auto-typed:
          numbers, booleans, null, and JSON objects/arrays are detected automatically.
        </p>

        {customFields.length ? (
          <div className="space-y-2">
            {customFields.map((field) => (
              <div key={field.id} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  value={field.key}
                  onChange={(e) => updateCustomField(field.id, { key: e.target.value })}
                  placeholder="key (e.g. notes.order_ref)"
                  className="w-full flex-1 bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors font-mono"
                />
                <input
                  value={field.value}
                  onChange={(e) => updateCustomField(field.id, { value: e.target.value })}
                  placeholder="value"
                  className="w-full flex-1 bg-bg border border-border rounded-md px-3 py-2 text-xs text-text-high placeholder-text-low outline-none focus:border-primary transition-colors font-mono"
                />
                <button
                  onClick={() => removeCustomField(field.id)}
                  title="Remove field"
                  className="shrink-0 rounded-md border border-error/30 bg-error-bg px-3 py-2 text-[10px] font-semibold text-error transition-colors hover:bg-error/20"
                >
                  remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-border bg-bg px-4 py-5 text-center text-[10px] text-text-low">
            No custom fields yet. Click “Add field” to inject your own options into the
            generated code.
          </div>
        )}
      </section>

      {/* Payment Methods - Draggable */}
      <section className="rounded-lg border border-border bg-surface p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs font-semibold text-text-high tracking-widest uppercase">
            Payment Methods
          </h2>
          <span className="text-[10px] text-text-low">Drag to reorder</span>
        </div>

        <div className="space-y-2">
          {enabledMethods.map((method) => {
            const isDragged = dragState.draggedId === method.id;
            const isDraggedOver = dragState.draggedOverId === method.id;
            const methodFull = methods.find((m) => m.id === method.id)!;

            return (
              <div
                key={method.id}
                draggable
                onDragStart={() => handleDragStart(method.id)}
                onDragOver={(e) => handleDragOver(e, method.id)}
                onDrop={(e) => handleDrop(e, method.id)}
                onDragEnd={handleDragEnd}
                className={`rounded-md border transition-all cursor-move ${
                  isDragged
                    ? "border-primary opacity-50"
                    : isDraggedOver
                    ? "border-primary bg-primary-bg"
                    : "border-border bg-bg"
                }`}
              >
                <div className="px-4 py-3 flex items-center gap-3">
                  <div className="text-text-low cursor-grab active:cursor-grabbing">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
                      <circle cx="2" cy="3" r="1.5" />
                      <circle cx="7" cy="3" r="1.5" />
                      <circle cx="12" cy="3" r="1.5" />
                      <circle cx="2" cy="7" r="1.5" />
                      <circle cx="7" cy="7" r="1.5" />
                      <circle cx="12" cy="7" r="1.5" />
                      <circle cx="2" cy="11" r="1.5" />
                      <circle cx="7" cy="11" r="1.5" />
                      <circle cx="12" cy="11" r="1.5" />
                    </svg>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={methodFull.enabled}
                      onChange={() => toggleMethod(method.id)}
                      className="accent-primary rounded"
                    />
                    <span className="text-xs font-medium text-text-high">{method.label}</span>
                  </label>
                  <span className="text-[10px] text-text-low ml-auto">Order #{method.order}</span>
                </div>

                {methodFull.enabled && (
                  <div className="border-t border-border px-4 py-3">
                    {/* Cards - Credit / Debit split, each with issuer / network / IIN filters */}
                    {method.id === "card" && (
                      <div className="space-y-4">
                        {(["credit", "debit"] as const).map((cardType) => {
                          const enabledKey = cardType === "credit" ? "creditEnabled" : "debitEnabled";
                          const issuersKey = cardType === "credit" ? "creditIssuers" : "debitIssuers";
                          const networksKey = cardType === "credit" ? "creditNetworks" : "debitNetworks";
                          const typeEnabled = methodFull.config[enabledKey] !== false;
                          return (
                            <div key={cardType} className="space-y-2">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={typeEnabled}
                                  onChange={() =>
                                    updateMethodConfig("card", { [enabledKey]: !typeEnabled })
                                  }
                                  className="accent-primary rounded"
                                />
                                <span className="text-[10px] text-text-medium uppercase tracking-wider">
                                  {cardType === "credit" ? "Credit Cards" : "Debit Cards"}
                                </span>
                              </label>
                              {typeEnabled && (
                                <div className="pl-6 space-y-3">
                                  <div className="space-y-1.5">
                                    <p className="text-[10px] text-text-low">
                                      Issuing banks. Leave empty to allow all.
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {BANK_ISSUERS.map((issuer) => {
                                        const selected =
                                          methodFull.config[issuersKey]?.includes(issuer.code) || false;
                                        return (
                                          <button
                                            key={issuer.code}
                                            onClick={() => toggleIssuer("card", issuer.code, issuersKey)}
                                            className={`px-2.5 py-1 rounded-full text-[10px] font-medium transition-all border ${
                                              selected
                                                ? "border-primary bg-primary-bg text-primary"
                                                : "border-border bg-surface text-text-medium hover:border-primary/40"
                                            }`}
                                          >
                                            {issuer.name}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div className="space-y-1.5">
                                    <p className="text-[10px] text-text-low">
                                      Card networks. Leave empty to allow all.
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {CARD_NETWORKS.map((network) => {
                                        const selected =
                                          methodFull.config[networksKey]?.includes(network.code) || false;
                                        return (
                                          <button
                                            key={network.code}
                                            onClick={() => toggleIssuer("card", network.code, networksKey)}
                                            className={`px-2.5 py-1 rounded-full text-[10px] font-medium transition-all border ${
                                              selected
                                                ? "border-primary bg-primary-bg text-primary"
                                                : "border-border bg-surface text-text-medium hover:border-primary/40"
                                            }`}
                                          >
                                            {network.name}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Net Banking - Bank issuers */}
                    {method.id === "netbanking" && (
                      <div className="space-y-2">
                        <p className="text-[10px] text-text-medium uppercase tracking-wider">
                          Preferred Banks
                        </p>
                        <p className="text-[10px] text-text-low">
                          Select banks to show at the top. Leave empty for default list.
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {BANK_ISSUERS.map((bank) => {
                            const selected = methodFull.config.banks?.includes(bank.code) || false;
                            return (
                              <button
                                key={bank.code}
                                onClick={() => toggleIssuer("netbanking", bank.code, "banks")}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-medium transition-all border ${
                                  selected
                                    ? "border-primary bg-primary-bg text-primary"
                                    : "border-border bg-surface text-text-medium hover:border-primary/40"
                                }`}
                              >
                                {bank.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* UPI - Intent only, no Collect flow */}
                    {method.id === "upi" && (
                      <div className="space-y-2">
                        <p className="text-[10px] text-text-medium uppercase tracking-wider">
                          UPI Configuration
                        </p>
                        <p className="text-[10px] text-text-low">
                          Intent flow only — the customer picks their UPI app directly. Collect
                          (VPA entry) is disabled.
                        </p>
                      </div>
                    )}

                    {/* Wallets */}
                    {method.id === "wallet" && (
                      <div className="space-y-2">
                        <p className="text-[10px] text-text-medium uppercase tracking-wider">
                          Allowed Wallets
                        </p>
                        <p className="text-[10px] text-text-low">
                          Select wallets to display. Leave empty to show all.
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {WALLETS.map((wallet) => {
                            const selected = methodFull.config.wallets?.includes(wallet.code) || false;
                            return (
                              <button
                                key={wallet.code}
                                onClick={() => toggleWallet(wallet.code)}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-medium transition-all border ${
                                  selected
                                    ? "border-primary bg-primary-bg text-primary"
                                    : "border-border bg-surface text-text-medium hover:border-primary/40"
                                }`}
                              >
                                {wallet.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* EMI */}
                    {method.id === "emi" && (
                      <div className="space-y-2">
                        <p className="text-[10px] text-text-medium uppercase tracking-wider">
                          EMI Banks
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {BANK_ISSUERS.map((bank) => {
                            const selected = methodFull.config.issuers?.includes(bank.code) || false;
                            return (
                              <button
                                key={bank.code}
                                onClick={() => toggleIssuer("emi", bank.code, "issuers")}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-medium transition-all border ${
                                  selected
                                    ? "border-primary bg-primary-bg text-primary"
                                    : "border-border bg-surface text-text-medium hover:border-primary/40"
                                }`}
                              >
                                {bank.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Pay Later */}
                    {method.id === "paylater" && (
                      <div className="space-y-2">
                        <p className="text-[10px] text-text-medium uppercase tracking-wider">
                          Pay Later Providers
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {PAYLATER_PROVIDERS.map((provider) => {
                            const selected = methodFull.config.providers?.includes(provider.code) || false;
                            return (
                              <button
                                key={provider.code}
                                onClick={() => togglePaylaterProvider(provider.code)}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-medium transition-all border ${
                                  selected
                                    ? "border-primary bg-primary-bg text-primary"
                                    : "border-border bg-surface text-text-medium hover:border-primary/40"
                                }`}
                              >
                                {provider.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Disabled methods */}
        <div className="mt-3 space-y-2">
          {methods
            .filter((m) => !m.enabled)
            .map((method) => (
              <div
                key={method.id}
                className="rounded-md border border-border bg-bg opacity-60"
              >
                <div className="px-4 py-2.5 flex items-center gap-3">
                  <div className="text-text-low opacity-40">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
                      <circle cx="2" cy="3" r="1.5" />
                      <circle cx="7" cy="3" r="1.5" />
                      <circle cx="12" cy="3" r="1.5" />
                      <circle cx="2" cy="7" r="1.5" />
                      <circle cx="7" cy="7" r="1.5" />
                      <circle cx="12" cy="7" r="1.5" />
                      <circle cx="2" cy="11" r="1.5" />
                      <circle cx="7" cy="11" r="1.5" />
                      <circle cx="12" cy="11" r="1.5" />
                    </svg>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={false}
                      onChange={() => toggleMethod(method.id)}
                      className="accent-primary rounded"
                    />
                    <span className="text-xs text-text-medium">{method.label}</span>
                  </label>
                </div>
              </div>
            ))}
        </div>
      </section>

      {/* Generated Code */}
      <CheckoutCodePreview code={code} onCopy={copyCode} copied={copied} />

      {/* Test Button */}
      <div className="flex items-center gap-3">
        <button
          onClick={testCheckout}
          className="px-5 py-2.5 bg-primary text-white text-xs font-semibold rounded-md hover:bg-primary-hover transition-all"
        >
          Test Live Checkout
        </button>
        <p className="text-[10px] text-text-low">
          Requires a valid key. Order ID is optional — this will open the actual Razorpay checkout.
        </p>
      </div>

      {/* Test Result Modal */}
      {showTestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-lg w-full rounded-xl border border-border bg-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-text-high">
                {testResult.startsWith("Payment Success") ? "Success" : testResult.startsWith("Payment Failed") ? "Failed" : "Info"}
              </h3>
              <button
                onClick={() => setShowTestModal(false)}
                className="text-text-low hover:text-text-high transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z" />
                </svg>
              </button>
            </div>
            <pre className="bg-bg border border-border rounded-md p-4 text-xs text-text-medium whitespace-pre-wrap font-mono leading-relaxed">
              {testResult}
            </pre>
            <button
              onClick={() => setShowTestModal(false)}
              className="mt-4 w-full py-2 bg-primary-bg border border-primary/30 text-primary text-xs font-semibold rounded-md hover:bg-primary/20 transition-all"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
