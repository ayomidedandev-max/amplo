"use client";

import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { APP_NAME } from "@/lib/brand";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global {
  interface Window {
    __amploInstall?: InstallEvent | null;
  }
}

const HIDE_KEY = "amplo-install-hidden-until";
const HIDE_DAYS = 14;

/**
 * Mounted once in the app layout: catches the browser's "this can be installed" signal early
 * (it can fire before Home is on screen) and registers the service worker.
 */
export function InstallCapture() {
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // we show our own bar instead of the browser's
      window.__amploInstall = e as InstallEvent;
      window.dispatchEvent(new Event("amplo-installable"));
    };
    const onInstalled = () => {
      window.__amploInstall = null;
      window.dispatchEvent(new Event("amplo-installable"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

function hiddenForNow() {
  try {
    return Number(localStorage.getItem(HIDE_KEY) || 0) > Date.now();
  } catch {
    return false;
  }
}

/** The "Install Amplo" bar on Home. One tap on Android and desktop Chrome; on iPhone it shows the two steps. */
export function InstallBar() {
  const [mode, setMode] = useState<"none" | "prompt" | "ios">("none");
  const [steps, setSteps] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const decide = () => {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (standalone || hiddenForNow()) return setMode("none");
      if (window.__amploInstall) return setMode("prompt");
      const ua = navigator.userAgent;
      const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
      setMode(ios ? "ios" : "none");
    };
    decide();
    window.addEventListener("amplo-installable", decide);
    return () => window.removeEventListener("amplo-installable", decide);
  }, []);

  if (mode === "none") return null;

  const close = () => {
    try {
      localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_DAYS * 86400000));
    } catch {}
    setLeaving(true);
    window.setTimeout(() => setMode("none"), 250);
  };

  const install = async () => {
    if (mode === "ios") return setSteps((s) => !s);
    const e = window.__amploInstall;
    if (!e) return;
    await e.prompt();
    const { outcome } = await e.userChoice;
    window.__amploInstall = null;
    if (outcome === "accepted") setMode("none");
  };

  return (
    <div className={`install-bar${leaving ? " leaving" : ""}`}>
      <div className="install-row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="install-icon" width={40} height={40} />
        <div className="install-text">
          <b>Install {APP_NAME}</b>
          <span className="small muted">One tap from your home screen.</span>
        </div>
        <button
          type="button"
          className="button small"
          onClick={install}
          aria-expanded={mode === "ios" ? steps : undefined}
        >
          <Download size={16} aria-hidden="true" />
          {mode === "ios" ? "How" : "Install"}
        </button>
        <button type="button" className="ghost small install-close" onClick={close} aria-label="Not now">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {mode === "ios" && steps && (
        <ol className="install-steps">
          <li>
            Tap <Share size={16} aria-label="Share" className="install-glyph" /> <b>Share</b> at the bottom of Safari.
          </li>
          <li>
            Choose <SquarePlus size={16} aria-hidden="true" className="install-glyph" /> <b>Add to Home Screen</b>, then{" "}
            <b>Add</b>.
          </li>
        </ol>
      )}
    </div>
  );
}
