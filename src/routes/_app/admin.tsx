import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AdminCertificatesPanel } from "@/components/AdminCertificatesPanel";
import { BatchesTab } from "@/components/admin/BatchesTab";
import { ContentHubTab } from "@/components/admin/ContentHubTab";
import { CoursesTab } from "@/components/admin/CoursesTab";
import { PaymentSettingsTab } from "@/components/admin/PaymentSettingsTab";
import { SubjectsTab } from "@/components/admin/SubjectsTab";
import { UsersTab } from "@/components/admin/UsersTab";
import { PageTitle, plainBtn, primaryBtn } from "@/components/ui";
import { getDashboardSummaryFn } from "@/lib/auth-fns";
import { getBatchEnrollmentsAdminFn } from "@/lib/batch-fns";
import { getClassesFn } from "@/lib/lms-fns";
import { Requests as EnrollmentsRequests } from "@/routes/_app/batches";

type AdminTab =
  | "courses"
  | "batches"
  | "enrollments"
  | "payments"
  | "content"
  | "certificates"
  | "users"
  | "subjects";

const ADMIN_TABS: AdminTab[] = [
  "courses",
  "batches",
  "enrollments",
  "payments",
  "content",
  "certificates",
  "users",
  "subjects",
];

export const Route = createFileRoute("/_app/admin")({
  validateSearch: (search: Record<string, unknown>): { tab?: AdminTab } => {
    const t = String(search["tab"] ?? "");
    return ADMIN_TABS.includes(t as AdminTab) ? { tab: t as AdminTab } : {};
  },
  beforeLoad: ({ context }) => {
    if (context.user.role !== "admin") throw redirect({ to: "/dashboard" });
  },
  component: AdminPage,
});

function AdminPage() {
  const { tab: searchTab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab: AdminTab = searchTab ?? "courses";
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClassesFn() });
  const enrollments = useQuery({
    queryKey: ["batch-enrollments-admin"],
    queryFn: () => getBatchEnrollmentsAdminFn(),
  });
  const summary = useQuery({ queryKey: ["dashboard-summary"], queryFn: () => getDashboardSummaryFn() });

  const allClasses = classes.data ?? [];
  const openNowCount = allClasses.filter((c) => c.courseStatus === "open_now").length;
  const enrollOpenCount = allClasses.filter((c) => c.courseStatus === "enrollment_open").length;
  const comingSoonCount = allClasses.filter((c) => (c.courseStatus ?? "coming_soon") === "coming_soon").length;
  const pendingPayments = (enrollments.data ?? []).filter((r) => r.status === "pending").length;
  const totalStudents = allClasses.reduce((s, c) => s + (c.studentCount ?? 0), 0);
  const issuedCertificates = summary.data?.adminStats?.issuedCertificates ?? 0;

  function setTab(next: AdminTab) {
    void navigate({ search: { tab: next }, replace: true });
  }

  return (
    <div className="space-y-6">
      <PageTitle
        title="Admin Control Center"
        note="Manage the entire LMS from one place: Open Now / Enrollment Open / Coming Soon controls, batches, fee approvals, payment accounts, content, certificates & accounts."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => setTab("courses")}
          className="cursor-pointer rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-left transition hover:bg-emerald-50"
        >
          <p className="text-[11px] font-bold text-emerald-800">Open Now (Live)</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-900">{openNowCount}</p>
        </button>
        <button
          type="button"
          onClick={() => setTab("courses")}
          className="cursor-pointer rounded-2xl border border-blue-200 bg-blue-50/80 p-3.5 text-left transition hover:bg-blue-50"
        >
          <p className="text-[11px] font-bold text-academy-royal">Enrollment Open</p>
          <p className="mt-1 font-display text-2xl font-bold text-academy-navy">{enrollOpenCount}</p>
        </button>
        <button
          type="button"
          onClick={() => setTab("courses")}
          className="cursor-pointer rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-left transition hover:bg-amber-50"
        >
          <p className="text-[11px] font-bold text-amber-800">Coming Soon</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-900">{comingSoonCount}</p>
        </button>
        <button
          type="button"
          onClick={() => setTab("enrollments")}
          className="cursor-pointer rounded-2xl border border-rose-200 bg-rose-50/80 p-3.5 text-left transition hover:bg-rose-50"
        >
          <p className="text-[11px] font-bold text-rose-800">Pending Payments</p>
          <p className="mt-1 font-display text-2xl font-bold text-rose-900">{pendingPayments}</p>
        </button>
        <Link
          to="/students"
          className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition hover:bg-slate-50"
        >
          <p className="text-[11px] font-bold text-slate-600">Confirmed Students</p>
          <p className="mt-1 font-display text-2xl font-bold text-academy-navy">{totalStudents}</p>
        </Link>
        <button
          type="button"
          onClick={() => setTab("certificates")}
          className="cursor-pointer rounded-2xl border border-purple-200 bg-purple-50/80 p-3.5 text-left transition hover:bg-purple-50"
        >
          <p className="text-[11px] font-bold text-purple-800">Certificates</p>
          <p className="mt-1 font-display text-2xl font-bold text-purple-900">{issuedCertificates}</p>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["courses", "Courses & Control"],
            ["batches", "Batches, Dates & Fees"],
            ["enrollments", pendingPayments > 0 ? `Enrollments (${pendingPayments})` : "Enrollments & Receipts"],
            ["payments", "Payment Accounts"],
            ["content", "Content Hub"],
            ["certificates", "Certificates"],
            ["users", "Accounts"],
            ["subjects", "Subjects"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
            className={tab === value ? primaryBtn : plainBtn}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "courses" ? (
        <CoursesTab />
      ) : tab === "batches" ? (
        <BatchesTab />
      ) : tab === "enrollments" ? (
        <EnrollmentsRequests />
      ) : tab === "payments" ? (
        <PaymentSettingsTab />
      ) : tab === "content" ? (
        <ContentHubTab />
      ) : tab === "certificates" ? (
        <AdminCertificatesPanel />
      ) : tab === "users" ? (
        <UsersTab />
      ) : (
        <SubjectsTab />
      )}
    </div>
  );
}
