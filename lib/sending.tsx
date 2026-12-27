import { createContext, useContext } from "react";

export interface Sending {
  stateOf(component: string): "ready" | "sending" | "sent";
  /** Called by the tap itself, right before the action: what isn't begun is never sent. */
  begin(component: string, label: string): void;
}
export const SendingContext = createContext<Sending>({ stateOf: () => "ready", begin: () => undefined });
export const useSending = () => useContext(SendingContext);
