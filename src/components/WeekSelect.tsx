import { useQuery } from "@tanstack/react-query";
import { Field, inputCls } from "@/components/ui";
import { getOutlineFn } from "@/lib/lms-fns";

/** The weeks of the chosen subject, for a new assignment or quiz. */
export function WeekSelect({
  subjectId,
  value,
  onChange,
}: {
  subjectId: number;
  value: string;
  onChange: (weekId: string) => void;
}) {
  const outline = useQuery({
    queryKey: ["outline", subjectId],
    queryFn: () => getOutlineFn({ data: { subjectId } }),
    enabled: subjectId > 0,
  });
  return (
    <Field label="Week">
      <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">No week, open from the start</option>
        {outline.data
          ?.filter((w) => w.id !== null)
          .map((w) => (
            <option key={w.id} value={w.id!}>
              Week {w.weekNo}: {w.title}
            </option>
          ))}
      </select>
    </Field>
  );
}
