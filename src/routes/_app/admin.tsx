import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Users } from "lucide-react";
import { adminCreateUserFn } from "@/lib/auth-fns";
import { createClassFn, createSubjectFn, getClassesFn } from "@/lib/lms-fns";
import { getDirectoryUsersFn } from "@/lib/portal-fns";
import type { AcademicStream, UserRole } from "@/lib/types";

export const Route = createFileRoute("/_app/admin")({
  component: AdminSetupPage,
});

function AdminSetupPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  const [className, setClassName] = useState("");
  const [stream, setStream] = useState<AcademicStream>("Science");
  const [sessionYear, setSessionYear] = useState("2026-2027");

  const [subClassId, setSubClassId] = useState("");
  const [subCode, setSubCode] = useState("");
  const [subName, setSubName] = useState("");
  const [subTeacherId, setSubTeacherId] = useState("");

  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPassword, setUPassword] = useState("");
  const [uRole, setURole] = useState<UserRole>("student");
  const [uClassId, setUClassId] = useState("");
  const [uRollNo, setURollNo] = useState("");
  const [uLinkedStudentId, setULinkedStudentId] = useState("");

  const { data: classes = [] } = useQuery({
    queryKey: ["classes"],
    queryFn: () => getClassesFn(),
    enabled: user.role === "admin",
  });

  const { data: users = [] } = useQuery({
    queryKey: ["directory-users"],
    queryFn: () => getDirectoryUsersFn(),
    enabled: user.role === "admin",
  });

  if (user.role !== "admin") {
    return (
      <div className="lms-card p-8 text-center text-sm text-rose-600">
        Only Admin / Principal accounts can access Admin Setup.
      </div>
    );
  }

  const teachers = users.filter((u) => u.role === "teacher");
  const students = users.filter((u) => u.role === "student");

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createClassFn({ data: { name: className, stream, sessionYear } });
      toast.success("Class created!");
      setClassName("");
      await queryClient.invalidateQueries({ queryKey: ["classes"] });
    } catch {
      toast.error("Could not create class.");
    }
  }

  async function handleCreateSubject(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createSubjectFn({
        data: {
          classId: Number(subClassId || classes[0]?.id),
          code: subCode,
          name: subName,
          teacherId: subTeacherId ? Number(subTeacherId) : null,
        },
      });
      toast.success("Subject created!");
      setSubCode("");
      setSubName("");
      await queryClient.invalidateQueries({ queryKey: ["subjects"] });
    } catch {
      toast.error("Could not create subject.");
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminCreateUserFn({
        data: {
          name: uName,
          email: uEmail,
          password: uPassword,
          role: uRole,
          rollNo: uRole === "student" ? uRollNo : undefined,
          classId: uRole === "student" && uClassId ? Number(uClassId) : null,
          linkedStudentId: uRole === "parent" && uLinkedStudentId ? Number(uLinkedStudentId) : null,
        },
      });
      toast.success("User account created!");
      setUName("");
      setUEmail("");
      setUPassword("");
      setURollNo("");
      await queryClient.invalidateQueries({ queryKey: ["directory-users"] });
    } catch {
      toast.error("Could not create user (email may already exist).");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-academy-navy">
          Admin Setup
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage Science, Commerce &amp; Arts classes, assign subjects, and create accounts.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Create Class */}
        <form onSubmit={handleCreateClass} className="lms-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-academy-navy">Create Class</h2>
          <input
            required
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="e.g. FSc Pre-Engineering (Part II)"
            className="w-full h-10 rounded-xl border border-input px-3 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={stream}
              onChange={(e) => setStream(e.target.value as AcademicStream)}
              className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
            >
              <option value="Science">Science</option>
              <option value="Commerce">Commerce</option>
              <option value="Arts">Arts</option>
            </select>
            <input
              required
              value={sessionYear}
              onChange={(e) => setSessionYear(e.target.value)}
              placeholder="2026-2027"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
          </div>
          <button type="submit" className="h-10 rounded-xl bg-academy-navy text-white px-5 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Add Class
          </button>
        </form>

        {/* Create Subject */}
        <form onSubmit={handleCreateSubject} className="lms-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-academy-navy">Create Subject</h2>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={subClassId || String(classes[0]?.id ?? "")}
              onChange={(e) => setSubClassId(e.target.value)}
              className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              required
              value={subCode}
              onChange={(e) => setSubCode(e.target.value)}
              placeholder="Code (e.g. CHM-101)"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <input
              required
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="Subject Name"
              className="h-10 rounded-xl border border-input px-3 text-sm"
            />
            <select
              value={subTeacherId}
              onChange={(e) => setSubTeacherId(e.target.value)}
              className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
            >
              <option value="">Assign Teacher (optional)</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="h-10 rounded-xl bg-academy-navy text-white px-5 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Add Subject
          </button>
        </form>
      </div>

      {/* Create User */}
      <form onSubmit={handleCreateUser} className="lms-card p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-academy-navy flex items-center gap-2">
          <Users className="w-5 h-5 text-academy-gold" />
          Add User (Admin / Teacher / Student / Parent)
        </h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <input required value={uName} onChange={(e) => setUName(e.target.value)} placeholder="Full Name" className="h-10 rounded-xl border border-input px-3 text-sm" />
          <input required type="email" value={uEmail} onChange={(e) => setUEmail(e.target.value)} placeholder="Email Address" className="h-10 rounded-xl border border-input px-3 text-sm" />
          <input required type="password" value={uPassword} onChange={(e) => setUPassword(e.target.value)} placeholder="Password" className="h-10 rounded-xl border border-input px-3 text-sm" />
          <select value={uRole} onChange={(e) => setURole(e.target.value as UserRole)} className="h-10 rounded-xl border border-input bg-white px-3 text-sm">
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
            <option value="parent">Parent (Read-Only)</option>
            <option value="admin">Admin</option>
          </select>
          {uRole === "student" && (
            <>
              <input value={uRollNo} onChange={(e) => setURollNo(e.target.value)} placeholder="Roll No (e.g. TCA-2026-102)" className="h-10 rounded-xl border border-input px-3 text-sm" />
              <select value={uClassId} onChange={(e) => setUClassId(e.target.value)} className="h-10 rounded-xl border border-input bg-white px-3 text-sm">
                <option value="">Select Class</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </>
          )}
          {uRole === "parent" && (
            <select value={uLinkedStudentId} onChange={(e) => setULinkedStudentId(e.target.value)} className="h-10 rounded-xl border border-input bg-white px-3 text-sm sm:col-span-2">
              <option value="">Link to Student</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.rollNo || s.email})</option>
              ))}
            </select>
          )}
        </div>
        <button type="submit" className="h-10 rounded-xl bg-academy-navy text-white px-5 text-sm font-semibold cursor-pointer">
          Create Account
        </button>
      </form>

      {/* Directory Table */}
      <div className="lms-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-border text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Class / Roll</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-5 py-3 font-medium text-academy-navy">{u.name}</td>
                  <td className="px-5 py-3 text-muted-foreground">{u.email}</td>
                  <td className="px-5 py-3 capitalize font-semibold">{u.role}</td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">
                    {u.className || "—"} {u.rollNo ? `(${u.rollNo})` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
