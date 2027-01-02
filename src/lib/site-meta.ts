export const LMS_SITE = {
  name: "The Century Academy",
  fullName: "The Century Academy of Science, Commerce & Arts",
  lmsName: "The Century Academy LMS",
  tagline: "Online 3 & 6 Months Skill Courses",
  description:
    "The Century Academy LMS — Online 3 & 6 months skill courses with recorded lectures, PDF resources, assignments, timed quizzes, live classes, and verified certificates.",
  origin: "https://lms.thecenturyacademy.com",
  website: "https://thecenturyacademy.com",
  portalUrl: "https://portal.thecenturyacademy.com",
  email: "info@thecenturyacademy.com",
  helpline: "+92 313 8272600",
  telHref: "tel:+923138272600",
  whatsappUrl: "https://wa.me/923138272600",
  address: "P55 Usman Colony, Sargodha Road, Faisalabad",
  sameAs: [
    "https://thecenturyacademy.com",
    "https://portal.thecenturyacademy.com",
    "https://wa.me/923138272600",
  ],
} as const;

export function canonicalUrl(path: string, origin: string = LMS_SITE.origin): string {
  const base = origin.replace(/\/+$/, "");
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}

export function buildLmsJsonLd(origin: string = LMS_SITE.origin): Record<string, unknown> {
  const base = origin.replace(/\/+$/, "");
  const orgId = `${base}/#organization`;
  const websiteId = `${base}/#website`;
  const appId = `${base}/#webapp`;
  const courseId = `${base}/#course-basic-computer`;
  const pageId = `${base}/#webpage`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "EducationalOrganization", "LocalBusiness"],
        "@id": orgId,
        name: LMS_SITE.fullName,
        alternateName: LMS_SITE.name,
        url: LMS_SITE.website,
        logo: `${base}/century-logo.png`,
        image: `${base}/century-logo.png`,
        description: LMS_SITE.description,
        telephone: LMS_SITE.helpline,
        email: LMS_SITE.email,
        address: {
          "@type": "PostalAddress",
          streetAddress: LMS_SITE.address,
          addressLocality: "Faisalabad",
          addressCountry: "PK",
        },
        contactPoint: [
          {
            "@type": "ContactPoint",
            telephone: LMS_SITE.helpline,
            email: LMS_SITE.email,
            contactType: "admissions and support",
            availableLanguage: ["English", "Urdu"],
          },
        ],
        sameAs: [...LMS_SITE.sameAs],
      },
      {
        "@type": "WebSite",
        "@id": websiteId,
        url: `${base}/`,
        name: LMS_SITE.lmsName,
        inLanguage: "en",
        publisher: { "@id": orgId },
      },
      {
        "@type": "WebApplication",
        "@id": appId,
        name: LMS_SITE.lmsName,
        url: `${base}/`,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web, Android, iOS",
        provider: { "@id": orgId },
        description: LMS_SITE.description,
      },
      {
        "@type": "Course",
        "@id": courseId,
        name: "Basic Computer Course",
        description:
          "12-week online Basic Computer Course with recorded lectures, PDF materials, assignments, quizzes, and verified completion certificate.",
        url: `${base}/apply`,
        provider: { "@id": orgId },
      },
      {
        "@type": "WebPage",
        "@id": pageId,
        url: `${base}/login`,
        name: `${LMS_SITE.lmsName} — Sign In`,
        description: LMS_SITE.description,
        isPartOf: { "@id": websiteId },
        about: { "@id": orgId },
        inLanguage: "en",
      },
    ],
  };
}

export function jsonLdScriptContent(origin: string = LMS_SITE.origin): string {
  return JSON.stringify(buildLmsJsonLd(origin))
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
