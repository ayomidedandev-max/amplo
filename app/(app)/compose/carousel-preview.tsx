"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";

export type PreviewPhoto = { id: string; url: string; ratio: number | null };

/**
 * Instagram-style preview: swipe on phones, arrows slide smoothly on desktop.
 * Built on native scroll-snap, so it feels right on every device.
 */
export function CarouselPreview({
  photos,
  ratio,
  fit,
  index,
  onIndexChange,
}: {
  photos: PreviewPhoto[];
  ratio: number;
  fit: "crop" | "fit";
  index: number;
  onIndexChange: (i: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  // While we're sliding to a photo ourselves, ignore the in-between scroll positions.
  const slidingTo = useRef<number | null>(null);
  const last = Math.max(0, photos.length - 1);
  const safeIndex = Math.min(index, last);

  // When the index changes from outside (arrows, tapping a thumbnail), slide there.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const target = safeIndex * el.clientWidth;
    if (Math.abs(el.scrollLeft - target) > 2) {
      slidingTo.current = safeIndex;
      el.scrollTo({ left: target, behavior: "smooth" });
    }
  }, [safeIndex, photos.length]);

  // When the person swipes, keep the counter and dots in sync.
  const onScroll = () => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (slidingTo.current !== null) {
      // Arrived (or close enough): stop ignoring.
      if (Math.abs(el.scrollLeft - slidingTo.current * el.clientWidth) < 2) slidingTo.current = null;
      return;
    }
    if (i !== safeIndex) onIndexChange(i);
  };

  return (
    <div className="carousel" style={{ aspectRatio: String(ratio) }}>
      <div
        className="carousel-track"
        ref={track}
        onScroll={onScroll}
        onPointerDown={() => (slidingTo.current = null)}
        onTouchStart={() => (slidingTo.current = null)}
        aria-live="polite"
      >
        {photos.map((p, i) => {
          const differs = Math.abs((p.ratio ?? ratio) - ratio) / ratio > 0.01;
          const padded = differs && fit === "fit";
          return (
            <div
              key={p.id}
              className="carousel-slide"
              aria-hidden={i !== safeIndex}
              aria-label={`Photo ${i + 1} of ${photos.length}`}
            >
              {padded && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="ig-blur" src={p.url} alt="" aria-hidden="true" />
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="ig-img"
                src={p.url}
                alt={`Photo ${i + 1}`}
                style={{ objectFit: padded ? "contain" : "cover" }}
                draggable={false}
              />
            </div>
          );
        })}
      </div>
      {photos.length > 1 && (
        <>
          <span className="ig-count">
            {safeIndex + 1}/{photos.length}
          </span>
          <button
            type="button"
            className="ig-nav prev"
            aria-label="Previous photo"
            disabled={safeIndex === 0}
            onClick={() => onIndexChange(safeIndex - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ig-nav next"
            aria-label="Next photo"
            disabled={safeIndex === last}
            onClick={() => onIndexChange(safeIndex + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
