"use client";

import { useState } from "react";

/** A date box that shows "Pick a date" while empty (iPhones show a blank box otherwise). */
export function DateInput(props: React.InputHTMLAttributes<HTMLInputElement> & { placeholderText?: string }) {
  const { placeholderText = "Pick a date", defaultValue, onChange, ...rest } = props;
  const [empty, setEmpty] = useState(!defaultValue);
  return (
    <span className="date-input">
      <input
        type="date"
        defaultValue={defaultValue}
        onChange={(e) => {
          setEmpty(!e.target.value);
          onChange?.(e);
        }}
        {...rest}
      />
      {empty && (
        <span className="date-input-ph" aria-hidden="true">
          {placeholderText}
        </span>
      )}
    </span>
  );
}
