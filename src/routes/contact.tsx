import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Globe, Mail, MapPin, Phone } from "lucide-react";
import { LMS_SITE, canonicalUrl } from "@/lib/site-meta";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: `Contact — ${LMS_SITE.lmsName}` },
      {
        name: "description",
        content: `Contact details, admissions helpline, WhatsApp, email, and campus address for ${LMS_SITE.lmsName}.`,
      },
    ],
    links: [{ rel: "canonical", href: canonicalUrl("/contact") }],
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-academy-royal">
            Admissions &amp; Support
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-academy-navy sm:text-3xl">
            Contact {LMS_SITE.lmsName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Reach our admissions team for course enrollment, fee verification, or login help.
          </p>
        </div>

        <div className="space-y-3 text-sm">
          <a
            href={LMS_SITE.telHref}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-academy-navy"
          >
            <Phone className="h-5 w-5 shrink-0 text-academy-navy" />
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500">Helpline / WhatsApp</p>
              <p className="font-bold text-academy-navy">{LMS_SITE.helpline}</p>
            </div>
          </a>

          <a
            href={`mailto:${LMS_SITE.email}`}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-academy-navy"
          >
            <Mail className="h-5 w-5 shrink-0 text-academy-navy" />
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500">Email</p>
              <p className="break-all font-bold text-academy-navy">{LMS_SITE.email}</p>
            </div>
          </a>

          <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-academy-navy" />
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500">Campus Address</p>
              <p className="font-semibold text-slate-800">{LMS_SITE.address}</p>
            </div>
          </div>

          <a
            href={LMS_SITE.website}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-academy-navy"
          >
            <Globe className="h-5 w-5 shrink-0 text-academy-navy" />
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500">Official Website</p>
              <p className="font-bold text-academy-navy">thecenturyacademy.com</p>
            </div>
          </a>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs font-semibold">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-academy-navy hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to LMS Sign In
          </Link>
          <div className="flex items-center gap-4 text-slate-500">
            <Link to="/about" className="hover:text-academy-navy hover:underline">
              About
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
