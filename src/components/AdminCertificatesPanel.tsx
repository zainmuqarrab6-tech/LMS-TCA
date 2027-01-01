import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Ban, CheckCircle2, Clock, Eye, Pencil } from "lucide-react";
import { CertificateView } from "@/components/CertificateView";
import { Field, ListState, Modal, dangerBtn, inputCls, plainBtn, primaryBtn, save } from "@/components/ui";
import { getCertificatesAdminFn, issueCertificateFn, revokeCertificateFn } from "@/lib/certificate-fns";
import type { CertificateCandidateRow } from "@/lib/types";
import { formatDatePK, todayPK } from "@/lib/utils";

type CertFilter = "all" | "met" | "issued" | "not_issued" | "revoked";

export function AdminCertificatesPanel() {
  const queryClient = useQueryClient();
  const certQuery = useQuery({
    queryKey: ["certificates-admin"],
    queryFn: () => getCertificatesAdminFn(),
  });

  const [filter, setFilter] = useState<CertFilter>("all");
  const [courseFilter, setCourseFilter] = useState("");
  const [search, setSearch] = useState("");
  const [issuing, setIssuing] = useState<CertificateCandidateRow | null>(null);
  const [previewing, setPreviewing] = useState<CertificateCandidateRow | null>(null);

  const all = certQuery.data?.rows ?? [];
  const courses = [...new Map(all.map((r) => [r.classId, r.courseName])).entries()];
  const term = search.trim().toLowerCase();

  const shown = all.filter((r) => {
    if (filter === "met" && !r.criteria.criteriaMet) return false;
    if (filter === "issued" && r.certificate?.status !== "issued") return false;
    if (filter === "not_issued" && r.certificate !== null) return false;
    if (filter === "revoked" && r.certificate?.status !== "revoked") return false;
    if (courseFilter && String(r.classId) !== courseFilter) return false;
    if (!term) return true;
    return [
      r.studentName,
      r.studentEmail,
      r.rollNo,
      r.applicationNo,
      r.courseName,
      r.batchTitle,
      r.certificate?.certificateNo,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(term);
  });

  const tabs: { id: CertFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: all.length },
    { id: "met", label: "Criteria Met", count: all.filter((r) => r.criteria.criteriaMet).length },
    { id: "issued", label: "Issued", count: all.filter((r) => r.certificate?.status === "issued").length },
    { id: "not_issued", label: "Not Issued", count: all.filter((r) => !r.certificate).length },
    { id: "revoked", label: "Revoked", count: all.filter((r) => r.certificate?.status === "revoked").length },
  ];

  async function handleRevoke(row: CertificateCandidateRow) {
    if (!row.certificate) return;
    if (!window.confirm(`Revoke certificate ${row.certificate.certificateNo} for ${row.studentName}? It will be hidden from the student portal.`)) {
      return;
    }
    const ok = await save(
      () => revokeCertificateFn({ data: { certificateId: row.certificate!.id } }),
      "Certificate revoked and hidden from student portal.",
      "Could not revoke certificate.",
    );
    if (ok) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["certificates-admin"] }),
        queryClient.invalidateQueries({ queryKey: ["my-certificates"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
      ]);
    }
  }

  return (
    <div className="lms-card">
      <div className="space-y-3 border-b border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-academy-navy">
              Course Completion Certificates
            </h2>
            <p className="text-xs text-muted-foreground">
              Review completion criteria, assign Certificate Number &amp; Issue Date, and issue certificates to unlock download on the student portal.
            </p>
          </div>
          {certQuery.data?.nextCertNo && (
            <span className="rounded-full bg-blue-50 px-3 py-1 font-mono text-xs font-bold text-academy-royal">
              Next No: {certQuery.data.nextCertNo}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-semibold transition ${
                filter === t.id
                  ? "bg-academy-navy text-white"
                  : "border border-border bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
          <input
            className={inputCls}
            aria-label="Search students or certificate number"
            placeholder="Search student name, email, cert no, batch or app no"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className={inputCls}
            aria-label="Filter by course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
          >
            <option value="">All courses</option>
            {courses.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {shown.length === 0 ? (
        <ListState
          query={certQuery}
          empty={
            term || filter !== "all" || courseFilter
              ? "No matching students found."
              : "No payment-confirmed enrolled students yet."
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((r) => {
            const c = r.criteria;
            const isIssued = r.certificate?.status === "issued";
            const isRevoked = r.certificate?.status === "revoked";
            return (
              <li key={`${r.batchId}-${r.studentId}`} className="space-y-3 px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-sm font-bold text-academy-navy">
                        {r.studentName}
                        {r.rollNo ? ` (${r.rollNo})` : ""}
                      </p>
                      {isIssued && r.certificate ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="size-3.5" /> Issued • {r.certificate.certificateNo}
                        </span>
                      ) : isRevoked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                          <Ban className="size-3.5" /> Revoked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                          <Clock className="size-3.5" /> Not Issued
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-academy-royal">
                      {r.courseName} — {r.batchTitle}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.studentEmail}
                      {r.applicationNo ? ` • App: ${r.applicationNo}` : ""} • Batch:{" "}
                      {formatDatePK(r.startDate)} → {formatDatePK(r.endDate)} ({r.suggestedDuration})
                    </p>
                    {isIssued && r.certificate && (
                      <p className="text-xs font-semibold text-emerald-700">
                        Issued on {formatDatePK(r.certificate.issueDate)} • Period:{" "}
                        {formatDatePK(r.certificate.startDate)} to {formatDatePK(r.certificate.endDate)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isIssued && r.certificate && (
                      <>
                        <button type="button" className={plainBtn} onClick={() => setPreviewing(r)}>
                          <Eye className="size-4" /> View / Download
                        </button>
                        <button type="button" className={dangerBtn} onClick={() => void handleRevoke(r)}>
                          <Ban className="size-4" /> Revoke
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className={isIssued ? plainBtn : primaryBtn}
                      onClick={() => setIssuing(r)}
                    >
                      {isIssued ? (
                        <>
                          <Pencil className="size-4" /> Edit / Re-issue
                        </>
                      ) : (
                        <>
                          <Award className="size-4" /> Issue Certificate
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Criteria pills */}
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                    Fee Confirmed
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 ${
                      c.totalLessons === 0 || c.lecturePercent >= 75
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    Lectures: {c.completedLessons}/{c.totalLessons} ({c.lecturePercent}%)
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 ${
                      c.totalAssignments === 0 || c.submittedAssignments >= Math.ceil(c.totalAssignments * 0.5)
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    Assignments: {c.submittedAssignments}/{c.totalAssignments}
                    {c.gradedAssignments > 0 ? ` (${c.assignmentMarksObtained}/${c.assignmentMaxMarks})` : ""}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 ${
                      c.totalQuizzes === 0 || c.attemptedQuizzes >= Math.ceil(c.totalQuizzes * 0.5)
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    Quizzes: {c.attemptedQuizzes}/{c.totalQuizzes}
                    {c.attemptedQuizzes > 0 ? ` (${c.quizScore}/${c.quizTotalMarks})` : ""}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 ${
                      c.criteriaMet ? "bg-blue-100 text-academy-royal" : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {c.criteriaMet ? "All Criteria Met" : `In Progress • ${c.overallPercent}%`}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {issuing && (
        <IssueCertificateModal
          row={issuing}
          onClose={() => setIssuing(null)}
        />
      )}

      {previewing && previewing.certificate && (
        <Modal
          title={`Certificate — ${previewing.certificate.certificateNo}`}
          onClose={() => setPreviewing(null)}
        >
          <div className="max-h-[80dvh] overflow-y-auto p-1">
            <CertificateView
              studentName={previewing.certificate.studentName}
              courseName={previewing.certificate.courseName}
              instructorName={previewing.certificate.instructorName}
              startDate={previewing.certificate.startDate}
              endDate={previewing.certificate.endDate}
              durationLabel={previewing.certificate.durationLabel}
              certificateNo={previewing.certificate.certificateNo}
              issueDate={previewing.certificate.issueDate}
              showActions
              compact
            />
          </div>
        </Modal>
      )}
    </div>
  );
}

function IssueCertificateModal({
  row,
  onClose,
}: {
  row: CertificateCandidateRow;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const existing = row.certificate;

  const [form, setForm] = useState({
    studentName: existing?.studentName ?? row.studentName,
    courseName: existing?.courseName ?? row.courseName,
    instructorName: existing?.instructorName ?? row.suggestedInstructorName,
    startDate: existing?.startDate ?? row.startDate,
    endDate: existing?.endDate ?? row.endDate,
    durationLabel: existing?.durationLabel ?? row.suggestedDuration,
    certificateNo: existing?.certificateNo ?? row.suggestedCertNo,
    issueDate: existing?.issueDate ?? todayPK(),
    remarks: existing?.remarks ?? "",
  });
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await save(
      () =>
        issueCertificateFn({
          data: {
            enrollmentId: row.enrollmentId,
            studentId: row.studentId,
            batchId: row.batchId,
            studentName: form.studentName,
            courseName: form.courseName,
            instructorName: form.instructorName,
            startDate: form.startDate,
            endDate: form.endDate,
            durationLabel: form.durationLabel,
            certificateNo: form.certificateNo,
            issueDate: form.issueDate,
            remarks: form.remarks,
          },
        }),
      "Certificate issued! The student can now view and download it from their portal.",
      "Could not issue certificate.",
    );
    setBusy(false);
    if (!ok) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["certificates-admin"] }),
      queryClient.invalidateQueries({ queryKey: ["my-certificates"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
    ]);
    onClose();
  }

  return (
    <Modal
      title={existing?.status === "issued" ? `Edit Certificate: ${row.studentName}` : `Issue Certificate: ${row.studentName}`}
      onClose={onClose}
    >
      <form className="max-h-[82dvh] space-y-4 overflow-y-auto pr-1" onSubmit={handleSubmit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Student Name (printed on certificate)">
            <input
              required
              maxLength={120}
              className={inputCls}
              value={form.studentName}
              onChange={(e) => set("studentName", e.target.value)}
            />
          </Field>
          <Field label="Course Name (printed in blue)">
            <input
              required
              maxLength={160}
              className={inputCls}
              value={form.courseName}
              onChange={(e) => set("courseName", e.target.value)}
            />
          </Field>
          <Field label="Instructor Name (Left Signature)" className="sm:col-span-2">
            <input
              required
              maxLength={120}
              placeholder="Zain Muqarrab or Syed Faraz Hassan"
              className={inputCls}
              value={form.instructorName}
              onChange={(e) => set("instructorName", e.target.value)}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Auto-selected: Computer/IT courses → <strong>Zain Muqarrab</strong>, Art courses →{" "}
              <strong>Syed Faraz Hassan</strong>. Right signature is always Principal <strong>Syed Faraz Hassan</strong>.
            </p>
          </Field>
          <Field label="Certificate Number">
            <input
              required
              maxLength={60}
              className={`${inputCls} font-mono uppercase`}
              value={form.certificateNo}
              onChange={(e) => set("certificateNo", e.target.value.toUpperCase())}
            />
          </Field>
          <Field label="Issue Date">
            <input
              required
              type="date"
              className={inputCls}
              value={form.issueDate}
              onChange={(e) => set("issueDate", e.target.value)}
            />
          </Field>
          <Field label="Course Start Date">
            <input
              required
              type="date"
              className={inputCls}
              value={form.startDate}
              onChange={(e) => set("startDate", e.target.value)}
            />
          </Field>
          <Field label="Course End Date">
            <input
              required
              type="date"
              className={inputCls}
              value={form.endDate}
              onChange={(e) => set("endDate", e.target.value)}
            />
          </Field>
          <Field label="Duration Label">
            <input
              required
              maxLength={80}
              placeholder="e.g. 12 weeks"
              className={inputCls}
              value={form.durationLabel}
              onChange={(e) => set("durationLabel", e.target.value)}
            />
          </Field>
          <Field label="Remarks (optional, internal)">
            <input
              maxLength={255}
              className={inputCls}
              value={form.remarks}
              onChange={(e) => set("remarks", e.target.value)}
            />
          </Field>
        </div>

        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
            Live Certificate Preview
          </p>
          <CertificateView
            studentName={form.studentName}
            courseName={form.courseName}
            instructorName={form.instructorName}
            startDate={form.startDate}
            endDate={form.endDate}
            durationLabel={form.durationLabel}
            certificateNo={form.certificateNo}
            issueDate={form.issueDate}
            compact
          />
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" className={plainBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={primaryBtn}>
            <Award className="size-4" />
            {busy ? "Issuing…" : existing?.status === "issued" ? "Save & Re-issue" : "Issue Certificate"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
