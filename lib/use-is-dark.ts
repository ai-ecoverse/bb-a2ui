import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
export const useIsDark = () => useSyncExternalStore(subscribe, () => document.documentElement.classList.contains("dark"));
