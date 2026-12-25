"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * A menu that grows out of the button that opened it, like menus on iPhone.
 * It sits above everything (pop-ups too), so it never pushes the page around or gets cut off by a card.
 */
export function useGrowMenu() {
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const closedAt = useRef(0);

  const close = useCallback(() => {
    const m = menu.current;
    if (m?.matches(":popover-open")) m.hidePopover();
  }, []);

  const show = useCallback(() => {
    const b = button.current;
    const m = menu.current;
    // Tapping the button to close the menu also counts as a tap outside it: don't reopen it straight away.
    if (!b || !m || performance.now() - closedAt.current < 250) return;
    const r = b.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    m.style.minWidth = `${Math.min(Math.max(r.width, 190), vw - 24)}px`;
    m.showPopover();
    const w = m.offsetWidth;
    const h = m.offsetHeight;
    const right = Math.min(Math.max(vw - r.right, 12), vw - w - 12);
    const up = r.top + h > vh - 12 && r.bottom - h > 12;
    const top = up ? r.bottom - h : Math.max(12, Math.min(r.top, vh - h - 12));
    m.style.right = `${right}px`;
    m.style.top = `${top}px`;
    // Start at the button's own size and place, then grow.
    m.style.setProperty("--from-x", String(Math.min(1, Math.max(0.15, r.width / w))));
    m.style.setProperty("--from-y", String(Math.min(1, Math.max(0.1, r.height / h))));
    m.style.transformOrigin = `${vw - right - w < r.left ? "100%" : "0%"} ${r.top + r.height / 2 - top}px`;
    const first =
      m.querySelector<HTMLElement>('[aria-selected="true"]') ?? m.querySelector<HTMLElement>("[data-menu-item]");
    if (first) {
      m.scrollTop = Math.max(0, first.offsetTop - h / 2);
      first.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    const m = menu.current;
    if (!m) return;
    const onToggle = (e: Event) => {
      const isOpen = (e as ToggleEvent).newState === "open";
      if (!isOpen) closedAt.current = performance.now();
      setOpen(isOpen);
    };
    m.addEventListener("beforetoggle", onToggle);
    return () => m.removeEventListener("beforetoggle", onToggle);
  }, []);

  // The menu belongs to its button, so it leaves when the page moves under it.
  useEffect(() => {
    if (!open) return;
    const onScroll = (e: Event) => {
      if (!menu.current?.contains(e.target as Node)) close();
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  const onKeyDown = (e: KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>("[data-menu-item]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined || !items.length) return;
    e.preventDefault();
    items[(to + items.length) % items.length].focus();
  };

  return { button, menu, open, show, close, onKeyDown };
}

/** A small button (like "⋯") with a menu of actions. Give each action `data-menu-item`. */
export function ActionMenu({ label, trigger, children }: { label: string; trigger: ReactNode; children: ReactNode }) {
  const { button, menu, open, show, close, onKeyDown } = useGrowMenu();
  const id = useId();
  return (
    <span className="action-menu">
      <button
        ref={button}
        type="button"
        className="action-menu-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={show}
      >
        {trigger}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        className="grow-menu"
        onKeyDown={onKeyDown}
        onSubmit={() => close()}
      >
        {children}
      </div>
    </span>
  );
}

export type MenuOption = { value: string; label: string };

/** One choice from a list: the label on the left, the current choice on the right, and a menu that grows from it. */
export function MenuSelect({
  name,
  label,
  optional,
  hint,
  options,
  value,
  defaultValue = "",
  placeholder = "Choose one",
  required,
  onChange,
  submitOnPick,
  saveButton,
  compact,
}: {
  name: string;
  /** What's being chosen. With `compact` it's only read out by screen readers. */
  label: string;
  optional?: boolean;
  hint?: ReactNode;
  options: MenuOption[];
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
  onChange?: (value: string) => void;
  /** Sends the form as soon as something new is picked. */
  submitOnPick?: boolean;
  /** Shows a Save button once something new is picked, instead of sending it straight away. */
  saveButton?: boolean;
  compact?: boolean;
}) {
  const { button, menu, open, show, close, onKeyDown } = useGrowMenu();
  const id = useId();
  const [own, setOwn] = useState(defaultValue);
  const [missing, setMissing] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const current = value ?? own;
  const chosen = options.find((o) => o.value === current);

  const pick = (v: string) => {
    close();
    setMissing(false);
    if (v === current) return;
    setOwn(v);
    onChange?.(v);
    if (submitOnPick && field.current) {
      field.current.value = v;
      field.current.form?.requestSubmit();
    }
  };

  return (
    <div className={compact ? "menu-select compact" : "menu-select"}>
      <div className="menu-row" onClick={(e) => e.target !== button.current && !open && !compact && show()}>
        <span id={`${id}-label`} className={compact ? "visually-hidden" : "menu-row-label"}>
          {label} {optional && <span className="hint">Optional</span>}
        </span>
        <button
          ref={button}
          type="button"
          className={`menu-value${chosen ? "" : " empty"}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={id}
          aria-labelledby={`${id}-label ${id}-value`}
          onClick={(e) => {
            e.stopPropagation();
            show();
          }}
        >
          <span id={`${id}-value`}>{chosen?.label ?? placeholder}</span>
          <ChevronsUpDown aria-hidden="true" />
        </button>
        {/* Carries the choice in the form, and lets the browser stop a form that's missing it */}
        <input
          ref={field}
          className="menu-field"
          name={name}
          value={current}
          required={required}
          onChange={() => {}}
          tabIndex={-1}
          aria-hidden="true"
          onInvalid={(e) => {
            e.preventDefault();
            setMissing(true);
            button.current?.focus();
          }}
        />
      </div>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="listbox"
        aria-labelledby={`${id}-label`}
        className="grow-menu"
        onKeyDown={onKeyDown}
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="option"
            data-menu-item
            aria-selected={o.value === current}
            className="grow-item"
            onClick={() => pick(o.value)}
          >
            <Check aria-hidden="true" />
            {o.label}
          </button>
        ))}
      </div>
      {saveButton && current !== defaultValue && (
        <button type="submit" className="small">
          Save
        </button>
      )}
      {missing && <span className="small danger-text">Please choose one.</span>}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}
