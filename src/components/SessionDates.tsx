import { useEffect, useState } from "react";
import { Field, inputCls } from "@/components/ui";
import { sessionEnd } from "@/lib/utils";

const LENGTHS = [
  [3, "3 Months"],
  [6, "6 Months"],
] as const;

const lengthOf = (start: string, end: string) =>
  String(LENGTHS.find(([months]) => start && end && sessionEnd(start, months) === end)?.[0] ?? "3");

/** Start date and strict course duration (3 Months or 6 Months only). End date auto-calculates. */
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

  useEffect(() => {
    if (!start) return;
    const expected = sessionEnd(start, Number(months));
    if (end !== expected) {
      onChange(start, expected);
    }
    // Only normalize on mount / start / months mismatch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, months]);

  return (
    <>
      <Field label="Start date">
        <input
          required
          type="date"
          className={inputCls}
          value={start}
          onChange={(e) => {
            const nextStart = e.target.value;
            onChange(nextStart, nextStart ? sessionEnd(nextStart, Number(months)) : "");
          }}
        />
      </Field>
      <Field label="Course Duration">
        <select
          required
          className={inputCls}
          value={months}
          onChange={(e) => {
            const nextMonths = e.target.value;
            setMonths(nextMonths);
            onChange(start, start ? sessionEnd(start, Number(nextMonths)) : "");
          }}
        >
          {LENGTHS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="End date (auto-calculated)">
        <input
          type="date"
          required={endRequired}
          readOnly
          className={`${inputCls} bg-slate-50 text-slate-600`}
          value={start ? sessionEnd(start, Number(months)) : end}
        />
      </Field>
    </>
  );
}
