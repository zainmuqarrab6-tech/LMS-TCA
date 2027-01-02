import { LMS_SITE } from "./site-meta.ts";

type ModelContextTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (input?: Record<string, unknown>) => Promise<unknown> | unknown;
};

type ModelContextLike = {
  registerTool?: (tool: ModelContextTool) => void;
};

type WebMcpWindow = Window & {
  __tcaLmsWebMcpRegistered?: boolean;
};

const NAV_TARGETS: Record<string, string> = {
  login: "/login",
  apply: "/apply",
  about: "/about",
  contact: "/contact",
  terms: "/terms",
};

export function registerLmsWebMcpTools(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const win = window as WebMcpWindow;
  if (win.__tcaLmsWebMcpRegistered) return true;
  const mc = (navigator as Navigator & { modelContext?: ModelContextLike }).modelContext;
  if (!mc || typeof mc.registerTool !== "function") return false;

  const origin = window.location.origin || LMS_SITE.origin;
  const pages = [
    { path: "/login", title: "Sign In", description: "LMS sign in for Admin, Teacher, Student, and Parent." },
    { path: "/apply", title: "Apply & Enroll", description: "Apply for open 3 & 6 months skill course batches." },
    { path: "/about", title: "About", description: "Overview of The Century Academy LMS and programs." },
    { path: "/contact", title: "Contact", description: "Admissions helpline, email, WhatsApp, and campus address." },
    { path: "/terms", title: "Terms & Privacy", description: "Enrollment policy, privacy, and terms of use." },
  ].map((p) => ({ ...p, url: `${origin}${p.path}` }));

  const tools: ModelContextTool[] = [
    {
      name: "get_lms_info",
      description:
        "Returns public information about The Century Academy LMS, contact details, featured courses, and public URLs.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        ...LMS_SITE,
        origin,
        featuredCourse: "Basic Computer Course (3 Months / 12 Weeks)",
        pages,
      }),
    },
    {
      name: "list_lms_pages",
      description: "Lists publicly accessible pages on The Century Academy LMS.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ pages }),
    },
    {
      name: "navigate_to_lms_page",
      description: "Navigates the browser to a public LMS page.",
      inputSchema: {
        type: "object",
        properties: {
          destination: {
            type: "string",
            enum: Object.keys(NAV_TARGETS),
            description: "Target public LMS page.",
          },
        },
        required: ["destination"],
        additionalProperties: false,
      },
      execute: (input) => {
        const key = String(input?.["destination"] || "login");
        const target = NAV_TARGETS[key] || "/login";
        window.location.assign(target);
        return { navigatedTo: target };
      },
    },
  ];

  for (const tool of tools) {
    mc.registerTool(tool);
  }
  win.__tcaLmsWebMcpRegistered = true;
  return true;
}

export function webMcpInlineScript(): string {
  return `(function(){try{var mc=navigator&&navigator.modelContext;if(!mc||typeof mc.registerTool!=="function"||window.__tcaLmsWebMcpRegistered)return;var o=location.origin||${JSON.stringify(LMS_SITE.origin)};var pages=[{path:"/login",title:"Sign In",url:o+"/login"},{path:"/apply",title:"Apply & Enroll",url:o+"/apply"},{path:"/about",title:"About",url:o+"/about"},{path:"/contact",title:"Contact",url:o+"/contact"},{path:"/terms",title:"Terms & Privacy",url:o+"/terms"}];mc.registerTool({name:"get_lms_info",description:"Returns public information about The Century Academy LMS and contact details.",inputSchema:{type:"object",properties:{},additionalProperties:false},execute:function(){return{name:${JSON.stringify(LMS_SITE.name)},fullName:${JSON.stringify(LMS_SITE.fullName)},lmsName:${JSON.stringify(LMS_SITE.lmsName)},email:${JSON.stringify(LMS_SITE.email)},helpline:${JSON.stringify(LMS_SITE.helpline)},address:${JSON.stringify(LMS_SITE.address)},website:${JSON.stringify(LMS_SITE.website)},origin:o,pages:pages};}});mc.registerTool({name:"list_lms_pages",description:"Lists publicly accessible pages on The Century Academy LMS.",inputSchema:{type:"object",properties:{},additionalProperties:false},execute:function(){return{pages:pages};}});mc.registerTool({name:"navigate_to_lms_page",description:"Navigates to a public LMS page.",inputSchema:{type:"object",properties:{destination:{type:"string",enum:["login","apply","about","contact","terms"]}},required:["destination"],additionalProperties:false},execute:function(i){var m={login:"/login",apply:"/apply",about:"/about",contact:"/contact",terms:"/terms"};var t=m[(i&&i.destination)||"login"]||"/login";location.assign(t);return{navigatedTo:t};}});window.__tcaLmsWebMcpRegistered=true;}catch(_){}})();`;
}
