import { useEffect, useState } from "react";

// The installable app is for staff only: the manifest is attached while a staff page (login / panel) is open,
// so customers browsing the site are never offered "install".
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    listeners.forEach((notify) => notify());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((notify) => notify());
  });
}

function addHeadTag(tag: "link" | "meta", attrs: Record<string, string>): HTMLElement {
  const element = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, value));
  element.dataset.staffPwa = "true";
  document.head.appendChild(element);
  return element;
}

export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Attach the staff manifest + service worker while mounted; expose the install prompt. */
export function useStaffPwa() {
  const [, rerender] = useState(0);
  useEffect(() => {
    const tags = [
      addHeadTag("link", { rel: "manifest", href: "/tim.webmanifest" }),
      addHeadTag("meta", { name: "theme-color", content: "#0F52BA" }),
      addHeadTag("meta", { name: "apple-mobile-web-app-capable", content: "yes" }),
      addHeadTag("meta", { name: "apple-mobile-web-app-title", content: "SR Tim" }),
      addHeadTag("meta", { name: "apple-mobile-web-app-status-bar-style", content: "default" }),
    ];
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw-tim.js").catch(() => undefined);
    const notify = () => rerender((n) => n + 1);
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
      tags.forEach((tag) => tag.remove());
    };
  }, []);
  return {
    installed: isStandalone(),
    canPrompt: deferred !== null,
    ios: isIos(),
    install: async () => {
      if (!deferred) return false;
      await deferred.prompt();
      const choice = await deferred.userChoice;
      deferred = null;
      rerender((n) => n + 1);
      return choice.outcome === "accepted";
    },
  };
}
