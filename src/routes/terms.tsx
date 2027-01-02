import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { LMS_SITE, canonicalUrl } from "@/lib/site-meta";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: `Terms & Privacy — ${LMS_SITE.lmsName}` },
      {
        name: "description",
        content: `Terms of Use, enrollment verification policy, and privacy protections for ${LMS_SITE.lmsName}.`,
      },
    ],
    links: [{ rel: "canonical", href: canonicalUrl("/terms") }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-academy-royal">
            Legal &amp; Privacy
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-academy-navy sm:text-3xl">
            Terms &amp; Privacy Policy
          </h1>
          <p className="mt-1 text-xs text-slate-500">Applies to {LMS_SITE.lmsName}.</p>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-slate-600">
          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="font-bold text-academy-navy">1. Enrollment &amp; Fee Confirmation</h2>
            <p className="mt-1 text-xs">
              Students may apply online for available batches. Batch lectures, downloadable
              resources, and quizzes unlock once fee payment (JazzCash, Easypaisa, or Bank
              Transfer) is verified and approved by administration.
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="font-bold text-academy-navy">2. Student Privacy &amp; Records</h2>
            <p className="mt-1 text-xs">
              Names, email addresses, phone numbers, assignments, quiz attempts, attendance, and
              payment proofs are stored solely to operate courses and issue verified completion
              certificates. Student records are never sold to third parties.
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="font-bold text-academy-navy">3. Course Content &amp; Automated Access</h2>
            <p className="mt-1 text-xs">
              All recorded lectures, slides, and quizzes are licensed exclusively to enrolled
              students. Public pages may be read by search engines and AI agents under the
              Content-Signal policy in <code>/robots.txt</code>.
            </p>
          </section>
        </div>

        <p className="text-xs text-slate-500">
          Questions? Contact{" "}
          <a href={`mailto:${LMS_SITE.email}`} className="font-semibold text-academy-navy hover:underline">
            {LMS_SITE.email}
          </a>
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs font-semibold">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-academy-navy hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to LMS Sign In
          </Link>
          <div className="flex items-center gap-4 text-slate-500">
            <Link to="/about" className="hover:text-academy-navy hover:underline">
              About
            </Link>
            <Link to="/contact" className="hover:text-academy-navy hover:underline">
              Contact
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
