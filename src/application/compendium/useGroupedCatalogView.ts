import { useSyncExternalStore } from "react";

const viewChangeEvent = "catalog-grouped-view-change";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(viewChangeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(viewChangeEvent, onChange);
  };
}

const serverView = () => false;

export function useGroupedCatalogView(section: string) {
  const key = `${section}-grouped-view`;
  const isGroupedView = useSyncExternalStore(subscribe, () => localStorage.getItem(key) === "true", serverView);
  const toggleViewMode = () => {
    localStorage.setItem(key, String(!isGroupedView));
    window.dispatchEvent(new Event(viewChangeEvent));
  };
  return { isGroupedView, toggleViewMode };
}
