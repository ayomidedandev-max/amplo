"use client";

import { BellOff, BellRing } from "lucide-react";
import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "./actions";

type Status = "checking" | "unsupported" | "ios-needs-install" | "blocked" | "off" | "on" | "working";

const toKey = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** "Turn on notifications" for this browser or phone. */
export function PushToggle({ publicKey }: { publicKey: string }) {
  const [status, setStatus] = useState<Status>("checking");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setStatus(ios && !standalone ? "ios-needs-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setStatus("blocked");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setStatus(sub ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  const turnOn = async () => {
    setMsg(null);
    setStatus("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setStatus(permission === "denied" ? "blocked" : "off");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) }));
      await savePushSubscription(sub.toJSON() as never, navigator.userAgent);
      setStatus("on");
      await sendTestPush();
      setMsg("Done. We just sent a test notification to this device.");
    } catch (err) {
      setStatus("off");
      console.error("[notifications]", err);
      setMsg("Couldn't turn them on. Refresh the page and try again.");
    }
  };

  const turnOff = async () => {
    setStatus("working");
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
    setStatus("off");
    setMsg("Notifications are off on this device.");
  };

  return (
    <div className="stack-sm">
      {status === "checking" && <p className="small muted">Checking this device…</p>}
      {status === "unsupported" && (
        <p className="small muted">This browser can&apos;t show notifications. Try Chrome, Edge, Firefox or Safari.</p>
      )}
      {status === "ios-needs-install" && (
        <p className="small muted">
          On iPhone, first add this app to your Home Screen: tap Share, then &ldquo;Add to Home Screen&rdquo;. Open it
          from there and come back to this page.
        </p>
      )}
      {status === "blocked" && (
        <p className="small muted">
          Notifications are blocked for this site. Allow them in your browser&apos;s site settings, then reload.
        </p>
      )}
      {(status === "off" || (status === "working" && !msg)) && (
        <button type="button" onClick={turnOn} disabled={status === "working"} style={{ justifySelf: "start" }}>
          {status === "working" ? "Turning on…" : "Turn on notifications"} <BellRing aria-hidden="true" />
        </button>
      )}
      {status === "on" && (
        <div className="row-start" style={{ gap: 12, alignItems: "center" }}>
          <span className="pill published">On for this device</span>
          <button type="button" className="ghost small" onClick={turnOff}>
            Turn off <BellOff aria-hidden="true" />
          </button>
        </div>
      )}
      {msg && <p className="small muted">{msg}</p>}
    </div>
  );
}
