import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Award, CheckCircle2, Clock, Lock } from "lucide-react";
import { AdminCertificatesPanel } from "@/components/AdminCertificatesPanel";
import { CertificateView } from "@/components/CertificateView";
import { ListState, PageTitle, primaryBtn } from "@/components/ui";
import { getMyCertificatesFn } from "@/lib/certificate-fns";
import { formatDatePK } from "@/lib/utils";

export const Route = createFileRoute("/_app/certificates")({
  beforeLoad: ({ context }) => {
    if (context.user.role === "teacher") {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: CertificatesPage,
});

function CertificatesPage() {
  const { user } = Route.useRouteContext();
  if (user.role === "admin") {
    return (
      <div className="space-y-6">
        <PageTitle
          title="Certificates"
          note="Verify completion criteria and issue official Course Completion Certificates with signatures."
        />
        <AdminCertificatesPanel />
      </div>
    );
  }
  return <StudentCertificatesView />;
}

function StudentCertificatesView() {
  const query = useQuery({
    queryKey: ["my-certificates"],
    queryFn: () => getMyCertificatesFn(),
  });

  const rows = query.data ?? [];

  return (
    <div className="space-y-6">
      <PageTitle
        title="My Certificates"
        note="Track your course completion criteria. Once issued by the Academy Admin, your certificate unlocks here for download."
      />

      {rows.length === 0 ? (
        <div className="lms-card space-y-4 p-6 text-center">
          <ListState
            query={query}
            empty="You do not have any payment-confirmed courses yet. Enroll in a course and complete fee verification to track your certificate progress."
          />
          {!query.isLoading && (
            <Link to="/apply" className={primaryBtn}>
              Browse Open Courses
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {rows.map((row) => {
            const c = row.criteria;
            const issued = row.certificate;
            return (
              <section key={`${row.batchId}-${row.studentId}`} className="lms-card space-y-5 p-4 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-academy-royal">
                      {row.batchTitle}
                    </p>
                    <h2 className="font-display text-xl font-bold text-academy-navy">
                      {row.courseName}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Course Period: {formatDatePK(row.startDate)} to {formatDatePK(row.endDate)} ({row.suggestedDuration})
                    </p>
                  </div>
                  {issued ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                      <Award className="size-4" /> Certificate Issued
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                      <Lock className="size-3.5" /> Pending Admin Issuance
                    </span>
                  )}
                </div>

                {/* Criteria Checklist */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="text-academy-navy">Course Completion Criteria</span>
                    <span className="text-academy-royal">{c.overallPercent}% overall progress</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        c.criteriaMet ? "bg-emerald-500" : "bg-academy-royal"
                      }`}
                      style={{ width: `${Math.min(100, c.overallPercent)}%` }}
                    />
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    <CriteriaItem
                      done={c.paymentConfirmed}
                      title="Fee Payment Confirmed"
                      detail="Enrollment approved by office"
                    />
                    <CriteriaItem
                      done={c.totalLessons === 0 || c.lecturePercent >= 75}
                      title={`Lectures Watched (${c.lecturePercent}%)`}
                      detail={
                        c.totalLessons > 0
                          ? `${c.completedLessons} of ${c.totalLessons} completed (min 75%)`
                          : "No lectures uploaded yet"
                      }
                    />
                    <CriteriaItem
                      done={c.totalAssignments === 0 || c.submittedAssignments >= Math.ceil(c.totalAssignments * 0.5)}
                      title="Assignments Submitted"
                      detail={
                        c.totalAssignments > 0
                          ? `${c.submittedAssignments} of ${c.totalAssignments} submitted${
                              c.gradedAssignments > 0
                                ? ` • ${c.assignmentMarksObtained}/${c.assignmentMaxMarks} marks`
                                : ""
                            }`
                          : "No assignments posted yet"
                      }
                    />
                    <CriteriaItem
                      done={c.totalQuizzes === 0 || c.attemptedQuizzes >= Math.ceil(c.totalQuizzes * 0.5)}
                      title="Quizzes Attempted"
                      detail={
                        c.totalQuizzes > 0
                          ? `${c.attemptedQuizzes} of ${c.totalQuizzes} attempted${
                              c.attemptedQuizzes > 0 ? ` • ${c.quizScore}/${c.quizTotalMarks} marks` : ""
                            }`
                          : "No quizzes published yet"
                      }
                    />
                    <CriteriaItem
                      done={c.batchCompleted}
                      title="Course Duration"
                      detail={`${formatDatePK(row.startDate)} → ${formatDatePK(row.endDate)}`}
                    />
                  </div>
                </div>

                {/* Certificate Preview or Locked Notice */}
                {issued ? (
                  <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-900">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <CheckCircle2 className="size-4 text-emerald-600" />
                        Certificate Issued by Admin • No: <span className="font-mono">{issued.certificateNo}</span>
                      </span>
                      <span>Issue Date: {formatDatePK(issued.issueDate)}</span>
                    </div>
                    <CertificateView
                      studentName={issued.studentName}
                      courseName={issued.courseName}
                      instructorName={issued.instructorName}
                      startDate={issued.startDate}
                      endDate={issued.endDate}
                      durationLabel={issued.durationLabel}
                      certificateNo={issued.certificateNo}
                      issueDate={issued.issueDate}
                      showActions
                    />
                  </div>
                ) : (
                  <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-900">
                    <Lock className="mt-0.5 size-5 shrink-0 text-amber-700" />
                    <div>
                      <p className="font-bold">Pending Admin Issuance</p>
                      <p className="mt-0.5">
                        Once the Academy announces completion and issues your certificate from the Admin Dashboard,
                        it will automatically unlock right here for high-resolution PNG and A4 PDF download.
                      </p>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CriteriaItem({
  done,
  title,
  detail,
}: {
  done: boolean;
  title: string;
  detail: string;
}) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
        done
          ? "border-emerald-200 bg-emerald-50/60 text-emerald-950"
          : "border-border bg-slate-50/70 text-slate-700"
      }`}
    >
      {done ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
      ) : (
        <Clock className="mt-0.5 size-4 shrink-0 text-amber-600" />
      )}
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        <p className="text-[11px] opacity-80">{detail}</p>
      </div>
    </div>
  );
}
