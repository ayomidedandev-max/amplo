"use client";

import { useEffect } from "react";
import { markAllRead } from "./actions";

/** Marks everything read a moment after the page opens (the dots stay visible for this visit). */
export function MarkRead({ unread }: { unread: number }) {
  useEffect(() => {
    if (unread === 0) return;
    const t = setTimeout(() => void markAllRead(), 1500);
    return () => clearTimeout(t);
  }, [unread]);
  return null;
}
