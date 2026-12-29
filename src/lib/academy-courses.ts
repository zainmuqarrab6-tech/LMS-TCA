/**
 * Official course catalog synced from The Century Academy website.
 * Safe for both client and server imports.
 */

export interface AcademyCourseDefinition {
  slug: string;
  title: string;
  stream: "Fine Arts" | "Computer & IT" | "Academics" | "Language";
  code: string;
  duration: string;
  summary: string;
  description: string;
  outline: string[];
  certification: string;
}

export const ACADEMY_COURSES: AcademyCourseDefinition[] = [
  {
    slug: "calligraphy-course",
    title: "Calligraphy Course",
    stream: "Fine Arts",
    code: "CAL-101",
    duration: "2 – 3 Months",
    summary:
      "Master the beauty of handwritten art with traditional Arabic (Kufic, Naskh, Thuluth), Urdu Nastaliq, and modern English scripts.",
    description:
      "Our Calligraphy Course at The Century Academy of Science, Commerce & Arts is designed for beginners and aspiring artists who want to master the beauty of handwritten art. Students learn the foundations of letterforms, strokes, spacing, and composition using traditional and modern tools.",
    outline: [
      "Traditional Arabic Scripts (Kufic, Naskh, Thuluth, Ruq'ah)",
      "Urdu Nastaliq letter construction & pen angles (Qalam)",
      "English Copperplate & Modern Brush Calligraphy",
      "Ink preparation, nib techniques, and spacing geometry",
      "Final canvas compositions and decorative art framing",
    ],
    certification: "Certificate in Professional Calligraphy",
  },
  {
    slug: "sketching-course",
    title: "Sketching Course",
    stream: "Fine Arts",
    code: "SKT-101",
    duration: "2 – 3 Months",
    summary:
      "Build strong foundational drawing skills: line drawing, shading, proportions, perspective, and realistic portraiture.",
    description:
      "Our Sketching Course is designed to build strong foundational drawing skills for beginners and aspiring artists. Students learn line drawing, shading, proportions, perspective, and realistic composition using pencils, charcoal, and other mediums.",
    outline: [
      "Pencil grading (2H to 8B), grip techniques, and hatching/cross-hatching",
      "Linear and aerial perspective (1-point, 2-point, 3-point)",
      "Still life drawing, proportion measurement, and light/shadow study",
      "Facial anatomy, features (eyes, nose, lips), and live portraiture",
      "Charcoal sketching, blending stumps, and texture rendering",
    ],
    certification: "Certificate in Classical & Contemporary Sketching",
  },
  {
    slug: "painting-course",
    title: "Painting Course",
    stream: "Fine Arts",
    code: "PNT-101",
    duration: "3 – 4 Months",
    summary:
      "Explore color theory, brush handling, blending, and composition across watercolors, acrylics, and poster colors on canvas.",
    description:
      "Our Painting Course guides students from basic color understanding to creating fully developed artworks across watercolors, acrylics, and poster colors on canvas.",
    outline: [
      "Color theory, the 12-color wheel, and complimentary color harmony",
      "Brush handling, palette knives, and paint consistency",
      "Watercolor fundamentals: washes, wet-on-wet, wet-on-dry, lifting",
      "Acrylic painting on stretched canvas with texture mediums",
      "Landscape, still-life, portrait, and modern abstract compositions",
    ],
    certification: "Certificate in Fine Arts & Canvas Painting",
  },
  {
    slug: "resin-art-course",
    title: "Resin Art Course",
    stream: "Fine Arts",
    code: "RSN-101",
    duration: "1 – 2 Months",
    summary:
      "Modern epoxy resin craft: create luxury trays, coasters, keychains, geode wall art, jewelry, and glossy decorative pieces.",
    description:
      "Our Resin Art Course teaches mixing, pouring, adding pigments, embedding objects, and creating glossy finishes for trays, coasters, keychains, wall art, jewelry, and decorative designs.",
    outline: [
      "Epoxy resin chemistry, safety equipment, and workspace setup",
      "Precise mixing ratios, working time, degassing, and bubble torching",
      "Mica powders, alcohol inks, opaque pastes, and glitter blending",
      "Geode effects with raw crystals, gold foils, and silicone molds",
      "Crafting luxury serving trays, coasters, clocks, and jewelry",
    ],
    certification: "Certificate in Modern Epoxy Resin Art",
  },
  {
    slug: "digital-marketing-course",
    title: "Digital Marketing Course",
    stream: "Computer & IT",
    code: "DGM-101",
    duration: "2 – 3 Months",
    summary:
      "Master Meta Ads (Facebook & Instagram), SEO, Google Ads, Content Strategy, Branding, and Analytics to scale businesses online.",
    description:
      "Our Digital Marketing Course covers SEO, Social Media Marketing, Facebook & Instagram Ads, Google Ads, Content Creation, Email Marketing, Branding, and Analytics with real tools and practical projects.",
    outline: [
      "Meta Business Manager: audience targeting, pixel setup & campaign scaling",
      "Search Engine Optimization (SEO): keyword research, on-page & off-page ranking",
      "Google Ads: Search, Display & YouTube campaign creation",
      "Content creation, copywriting frameworks & social media calendaring",
      "Google Analytics 4, ROI reporting & freelance client acquisition",
    ],
    certification: "Professional Certificate in Digital Marketing & Meta Ads",
  },
  {
    slug: "graphic-design-course",
    title: "Graphic Design Course",
    stream: "Computer & IT",
    code: "GRD-101",
    duration: "2 – 3 Months",
    summary:
      "Design professional visual branding, logos, social media posts, and print marketing with Photoshop, Illustrator, and Canva.",
    description:
      "Our Graphic Design Course covers Adobe Photoshop, Illustrator, Canva, branding, typography, color theory, logo design, social media posts, brochures, and layout design with hands-on portfolio projects.",
    outline: [
      "Adobe Photoshop: photo manipulation, masking, selection & thumbnail creation",
      "Adobe Illustrator: vector graphics, pen tool mastery & typography",
      "Brand identity design: brand guidelines, logo systems & color psychology",
      "Social media ad creative sets, flyers, brochures & banner layouts",
      "Behance/Fiverr portfolio development & freelance client workflow",
    ],
    certification: "Professional Certificate in Graphic Design",
  },
  {
    slug: "wordpress-course",
    title: "WordPress Course",
    stream: "Computer & IT",
    code: "WPR-101",
    duration: "2 – 3 Months",
    summary:
      "Build modern, responsive websites and online stores without coding using Elementor, WooCommerce, SEO, and secure hosting.",
    description:
      "Our WordPress Course teaches theme customization, plugins, menus, Elementor, WooCommerce e-commerce setup, SEO settings, security, and website management through practical projects.",
    outline: [
      "Domain registration, cPanel hosting, WordPress core setup & settings",
      "Elementor & Elementor Pro: header/footer builder, responsive styling",
      "WooCommerce: product catalogs, payment gateways & checkout flow",
      "On-page SEO setup (RankMath/Yoast), speed optimization & caching",
      "Site backup, malware protection & freelancing on Upwork/Fiverr",
    ],
    certification: "Professional Certificate in WordPress Web Development",
  },
  {
    slug: "video-editing-course",
    title: "Video Editing Course",
    stream: "Computer & IT",
    code: "VDE-101",
    duration: "2 – 3 Months",
    summary:
      "Create high-impact videos for YouTube, TikTok, and commercials using Adobe Premiere Pro, CapCut, audio mixing, and motion graphics.",
    description:
      "Our Video Editing Course covers Adobe Premiere Pro, CapCut, Filmora, color correction, transitions, audio editing, motion graphics, green screen editing, storytelling, and export settings.",
    outline: [
      "Premiere Pro UI, timeline cutting, shortcuts & efficient workflow",
      "Viral short-form editing in CapCut & Premiere (captions, pacing, SFX)",
      "Audio engineering: noise reduction, compression, EQ & sound design",
      "Color grading, adjustment layers, LUTs & green screen (Ultra Key)",
      "Client export presets, reels portfolio & video agency freelancing",
    ],
    certification: "Professional Certificate in Video Editing & Motion Content",
  },
  {
    slug: "basic-it-computer-courses",
    title: "Basic IT & Computer Courses",
    stream: "Computer & IT",
    code: "BIT-101",
    duration: "1 – 3 Months",
    summary:
      "Practical digital literacy covering Windows OS, Microsoft Office (Word, Excel, PowerPoint), fast typing, and internet safety.",
    description:
      "Our Computer Courses cover basic IT, MS Office, typing, internet basics, and professional software training for education, jobs, and freelancing.",
    outline: [
      "Computer architecture, Windows operating system, and hardware peripherals",
      "High-speed touch typing techniques with speed and accuracy tests",
      "Microsoft Word: document drafting, formatting, tables, and reports",
      "Microsoft Excel: formulas (SUM, VLOOKUP, IF), charts, and balance sheets",
      "Microsoft PowerPoint: modern slide presentations and animations",
      "Internet search, cloud storage (Google Drive), and email correspondence",
    ],
    certification: "Diploma in Information Technology (DIT) / Office Automation",
  },
  {
    slug: "classes-one-to-intermediate",
    title: "Classes One to Intermediate (1 – 12)",
    stream: "Academics",
    code: "ACD-101",
    duration: "Full Academic Session",
    summary:
      "Comprehensive school coaching for Primary, Middle, Matric, and Intermediate (FSc Pre-Medical, Pre-Engineering, ICS, I.Com, FA).",
    description:
      "Our academic programs for Classes One to Intermediate provide a strong foundation in science, commerce, arts, and computer skills with experienced teachers and board exam preparation.",
    outline: [
      "Primary & Middle (Class 1 – 8): Core conceptual foundation in all subjects",
      "Matric (9th & 10th): Science (Biology/Computer) and Arts groups coaching",
      "FSc Pre-Medical & Pre-Engineering: Physics, Chemistry, Biology, Mathematics",
      "ICS & I.Com: Computer Science, Statistics, Accounting & Commerce",
      "Daily revision, weekly test series, past paper solutions, and board prep",
    ],
    certification: "Academic Progress Card & Board Exam Excellence Certificate",
  },
  {
    slug: "cambridge-o-a-levels",
    title: "Cambridge O & A Levels",
    stream: "Academics",
    code: "CAM-101",
    duration: "Session Based",
    summary:
      "World-class Cambridge Assessment International Education (CAIE) coaching with past paper drills, critical thinking, and exam mastery.",
    description:
      "Our O & A Levels program focuses on academic excellence, critical thinking, and past paper mastery with experienced Cambridge-certified educators.",
    outline: [
      "Cambridge O Level (IGCSE): Sciences, Mathematics, English, Business, Economics",
      "Cambridge A Level: Advanced Sciences, Further Maths, Accounting, Humanities",
      "Topical and yearly past paper drills with strict CAIE marking schemes",
      "Concept-oriented tutoring by experienced Cambridge-certified educators",
      "University entrance advice and international application support",
    ],
    certification: "Cambridge CAIE Exam Preparation Certificate",
  },
  {
    slug: "english-spoken-course",
    title: "English Spoken Course",
    stream: "Language",
    code: "ENG-101",
    duration: "2 Months",
    summary:
      "Achieve fluent English speaking, clear pronunciation, wide vocabulary, and poise in presentations and interviews.",
    description:
      "Our English Spoken Course improves fluency, pronunciation, vocabulary, and confidence through interactive lessons and practical conversation practice.",
    outline: [
      "Daily speaking practice in conversational pairs and group discussions",
      "Pronunciation, phonetic clarity, syllable stress & accent enhancement",
      "Everyday idiomatic expressions, phrasal verbs, and situational vocabulary",
      "Confidence building, extempore speeches, and stage presence",
      "Professional communication, email writing & job interview simulation",
    ],
    certification: "Certificate in Spoken English Fluency & Communication",
  },
];

export function findAcademyCourseByTitle(title: string): AcademyCourseDefinition | undefined {
  const norm = title.trim().toLowerCase();
  return ACADEMY_COURSES.find(
    (c) => c.title.toLowerCase() === norm || c.slug.toLowerCase() === norm,
  );
}
