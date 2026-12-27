import { useState } from "react";
import { Field, inputCls } from "@/components/ui";
import { sessionEnd } from "@/lib/utils";

const LENGTHS = [
  [1, "1 month"],
  [2, "2 months"],
  [3, "3 months"],
  [6, "6 months"],
  [12, "1 year"],
] as const;

const lengthOf = (start: string, end: string) =>
  String(LENGTHS.find(([months]) => start && end && sessionEnd(start, months) === end)?.[0] ?? "");

/** Start date and length; the end date fills itself in and can still be changed by hand. */
export function SessionDates({
  start,
  end,
  endRequired,
  onChange,
}: {
  start: string;
  end: string;
  endRequired?: boolean;
  onChange: (start: string, end: string) => void;
}) {
  const [months, setMonths] = useState(() => lengthOf(start, end));
  const endFor = (day: string, length: string) => (day && length ? sessionEnd(day, Number(length)) : end);
  return (
    <>
      <Field label="Start date">
        <input
          required
          type="date"
          className={inputCls}
          value={start}
          onChange={(e) => onChange(e.target.value, endFor(e.target.value, months))}
        />
      </Field>
      <Field label="Length">
        <select
          className={inputCls}
          value={months}
          onChange={(e) => {
            setMonths(e.target.value);
            onChange(start, endFor(start, e.target.value));
          }}
        >
          <option value="">Choose the end date myself</option>
          {LENGTHS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label={endRequired ? "End date" : "End date (optional)"}>
        <input
          type="date"
          required={endRequired}
          min={start}
          className={inputCls}
          value={end}
          onChange={(e) => {
            setMonths(lengthOf(start, e.target.value));
            onChange(start, e.target.value);
          }}
        />
      </Field>
    </>
  );
}
