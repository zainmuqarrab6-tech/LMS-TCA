import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Award, BookOpen, GraduationCap, MessageSquare } from "lucide-react";
import { LMS_SITE, canonicalUrl } from "@/lib/site-meta";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: `About — ${LMS_SITE.lmsName}` },
      {
        name: "description",
        content: `About ${LMS_SITE.lmsName}: structured 3-month and 6-month online skill courses with recorded lectures, PDF resources, quizzes, and verified certificates.`,
      },
    ],
    links: [{ rel: "canonical", href: canonicalUrl("/about") }],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div className="flex items-center gap-4">
          <img
            src="/century-logo.png"
            alt={LMS_SITE.name}
            className="h-14 w-14 rounded-xl border border-slate-200 bg-white p-1.5 object-contain"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-academy-royal">
              {LMS_SITE.fullName}
            </p>
            <h1 className="font-display text-2xl font-bold text-academy-navy sm:text-3xl">
              About {LMS_SITE.lmsName}
            </h1>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-600">
          {LMS_SITE.lmsName} is a dedicated online learning platform built exclusively for practical{" "}
          <strong>3-month and 6-month skill courses</strong>. Each batch combines structured weekly
          video lectures, downloadable PDF notes and slides, hands-on assignments, timed MCQ
          quizzes, live sessions, and Q&amp;A discussion threads under every lecture.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { icon: BookOpen, title: "Weekly Curriculum", body: "Step-by-step video lessons and downloadable PDF resources." },
            { icon: MessageSquare, title: "Q&A Discussions", body: "Ask questions under any lecture; teachers and peers reply." },
            { icon: GraduationCap, title: "Quizzes & Assignments", body: "Auto-graded timed MCQ quizzes and teacher-reviewed tasks." },
            { icon: Award, title: "Verified Certificate", body: "Official completion certificate issued after course requirements." },
          ].map((item) => (
            <div key={item.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <item.icon className="mb-2 h-5 w-5 text-academy-navy" />
              <h2 className="text-sm font-bold text-academy-navy">{item.title}</h2>
              <p className="mt-1 text-xs text-slate-600">{item.body}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs font-semibold">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-academy-navy hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to LMS Sign In
          </Link>
          <div className="flex flex-wrap items-center gap-4 text-slate-500">
            <Link to="/apply" className="hover:text-academy-navy hover:underline">
              Apply &amp; Enroll
            </Link>
            <Link to="/contact" className="hover:text-academy-navy hover:underline">
              Contact
            </Link>
            <Link to="/terms" className="hover:text-academy-navy hover:underline">
              Terms &amp; Privacy
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
