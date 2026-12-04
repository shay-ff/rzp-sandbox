"use client";

import { createContext, ReactNode, useContext, useEffect } from "react";
import { useCredentials } from "@/hooks/useCredentials";
import { useHistory } from "@/hooks/useHistory";
import { useEndpointState } from "@/hooks/useEndpointState";
import { useRequestHandler } from "@/hooks/useRequestHandler";

type CredentialsState = ReturnType<typeof useCredentials>;
type HistoryState = ReturnType<typeof useHistory>;
type EndpointState = ReturnType<typeof useEndpointState>;
type RequestHandlerState = ReturnType<typeof useRequestHandler>;

const CredentialsContext = createContext<CredentialsState | null>(null);
const HistoryContext = createContext<HistoryState | null>(null);
const EndpointStateContext = createContext<EndpointState | null>(null);
const RequestHandlerContext = createContext<RequestHandlerState | null>(null);

export function CredentialsProvider({ children }: { children: ReactNode }) {
  return (
    <CredentialsContext.Provider value={useCredentials()}>
      {children}
    </CredentialsContext.Provider>
  );
}

export function HistoryProvider({ children }: { children: ReactNode }) {
  return <HistoryContext.Provider value={useHistory()}>{children}</HistoryContext.Provider>;
}

export function EndpointStateProvider({ children }: { children: ReactNode }) {
  return (
    <EndpointStateContext.Provider value={useEndpointState()}>
      {children}
    </EndpointStateContext.Provider>
  );
}

function RequestHandlerProvider({ children }: { children: ReactNode }) {
  const credentials = useCredentialsContext();
  const history = useHistoryContext();
  const endpointState = useEndpointStateContext();

  const handler = useRequestHandler(
    credentials.keyId,
    credentials.keySecret,
    endpointState.bodyValues,
    endpointState.urlValues,
    endpointState.urlParamValues,
    endpointState.selectedVariants,
    endpointState.headerValues,
    history.saveRequestHistory
  );

  return (
    <RequestHandlerContext.Provider value={handler}>
      {children}
    </RequestHandlerContext.Provider>
  );
}

function CheckoutCredentialSync() {
  const credentials = useCredentialsContext();
  const { setCheckoutValues } = useEndpointStateContext();

  useEffect(() => {
    if (!credentials.keyId) return;
    setCheckoutValues((previous) => ({
      ...previous,
      caw_checkout: {
        ...(previous.caw_checkout || {}),
        key: credentials.keyId,
      },
    }));
  }, [credentials.keyId, setCheckoutValues]);

  return null;
}

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <CredentialsProvider>
      <HistoryProvider>
        <EndpointStateProvider>
          <RequestHandlerProvider>
            <CheckoutCredentialSync />
            {children}
          </RequestHandlerProvider>
        </EndpointStateProvider>
      </HistoryProvider>
    </CredentialsProvider>
  );
}

export function useCredentialsContext() {
  const context = useContext(CredentialsContext);
  if (!context) throw new Error("useCredentialsContext must be used within AppProvider");
  return context;
}

export function useHistoryContext() {
  const context = useContext(HistoryContext);
  if (!context) throw new Error("useHistoryContext must be used within AppProvider");
  return context;
}

export function useEndpointStateContext() {
  const context = useContext(EndpointStateContext);
  if (!context) throw new Error("useEndpointStateContext must be used within AppProvider");
  return context;
}

export function useRequestHandlerContext() {
  const context = useContext(RequestHandlerContext);
  if (!context) throw new Error("useRequestHandlerContext must be used within AppProvider");
  return context;
}
