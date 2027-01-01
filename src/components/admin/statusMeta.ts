import type { CourseLaunchStatus } from "@/lib/types";

export const STATUS_META: Record<
  CourseLaunchStatus,
  { label: string; short: string; badgeCls: string; activeCls: string }
> = {
  open_now: {
    label: "Open Now (Live)",
    short: "Open Now",
    badgeCls: "bg-emerald-100 text-emerald-800 border border-emerald-200",
    activeCls: "border-emerald-600 bg-emerald-600 text-white",
  },
  enrollment_open: {
    label: "Enrollment Open",
    short: "Enrollment Open",
    badgeCls: "bg-blue-100 text-academy-royal border border-blue-200",
    activeCls: "border-academy-royal bg-academy-royal text-white",
  },
  coming_soon: {
    label: "Coming Soon",
    short: "Coming Soon",
    badgeCls: "bg-amber-100 text-amber-800 border border-amber-200",
    activeCls: "border-amber-500 bg-amber-500 text-academy-navy",
  },
};
