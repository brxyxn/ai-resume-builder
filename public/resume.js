export const blank = () => ({
  name: "Untitled resume",
  template: "Classic",
  full: "",
  title: "",
  email: "",
  phone: "",
  location: "",
  website: "",
  summary: "",
  experience: [],
  education: [],
  skills: "",
  posting: "",
});
export const example = {
  ...blank(),
  name: "Product Designer Resume",
  full: "Alex Morgan",
  title: "Senior Product Designer",
  email: "alex.morgan@example.com",
  phone: "(415) 555-0138",
  location: "San Francisco, CA",
  website: "alexmorgan.design",
  summary:
    "Product designer with 7+ years of experience creating intuitive digital experiences for SaaS and fintech products. I turn complex workflows into simple, accessible interfaces that help people get things done.",
  experience: [
    {
      role: "Senior Product Designer",
      company: "Linear",
      location: "San Francisco, CA",
      dates: "Jan 2023 – Present",
      description:
        "Led the redesign of the onboarding flow, increasing activation by 28% across 40,000 new accounts.\nBuilt a design system with 80+ reusable components, reducing design-to-development time by 35%.\nPartnered with engineering and research to launch a new workspace navigation used by over 250,000 people.",
    },
    {
      role: "Product Designer",
      company: "Stripe",
      location: "Seattle, WA",
      dates: "Jun 2020 – Dec 2022",
      description:
        "Redesigned the payments dashboard to help merchants resolve disputes 22% faster.\nConducted 30 usability studies and translated findings into improvements to checkout and reporting.",
    },
    {
      role: "UX Designer",
      company: "Studio North",
      location: "Portland, OR",
      dates: "Jul 2018 – May 2020",
      description:
        "Created prototypes and mobile experiences for six early-stage companies.",
    },
  ],
  education: [
    {
      degree: "BFA in Interaction Design",
      school: "California College of the Arts",
      dates: "2014 – 2018",
    },
  ],
  skills:
    "Product design, User research, Prototyping, Design systems, Accessibility, Figma, HTML, CSS",
};
export function professional(r) {
  const { title, summary, experience, education, skills } = r;
  return { title, summary, experience, education, skills };
}
export function checks(r) {
  const bullets = r.experience
    .flatMap((x) => x.description.split("\n"))
    .filter((s) => s.trim());
  return [
    [
      "Contact details",
      !!(
        r.full.trim() &&
        /\S+@\S+\.\S+/.test(r.email) &&
        r.phone.replace(/\D/g, "").length >= 7
      ),
      "Enter a name, email and phone number.",
      "personal",
    ],
    [
      "Professional title",
      !!r.title.trim(),
      "Use a clear title that accurately describes your role.",
      "personal",
    ],
    [
      "Focused summary",
      r.summary.trim().length > 0 && r.summary.trim().split(/\s+/).length <= 80,
      "Write a brief summary of up to 80 words.",
      "summary",
    ],
    [
      "Work history",
      r.experience.length > 0 &&
        r.experience.every((x) =>
          [x.company, x.role, x.dates, x.description].every((v) => v.trim()),
        ),
      "Include the employer, role, dates and achievements for each job.",
      "experience",
    ],
    [
      "Concise bullets",
      bullets.length > 0 &&
        bullets.every((b) => b.trim().split(/\s+/).length <= 35),
      "Keep each achievement on its own line, ideally under 35 words.",
      "experience",
    ],
    [
      "Evidence of impact",
      bullets.some((b) => /\d/.test(b)),
      "Where accurate, add a number showing scale or impact.",
      "experience",
    ],
    [
      "Skills",
      !!r.skills.trim(),
      "List relevant skills and tools in plain text.",
      "skills",
    ],
    [
      "Readable layout",
      true,
      "All templates use a single column with selectable text.",
      "personal",
    ],
  ];
}
const stop = new Set(
  "the and for this that with you your are our will all have can from into their has who work working role team teams company about position experience years year must able looking candidate strong skills using including required ability requirements qualifications responsibilities such what how join more well new great job any other across also should may like need build based ideal preferred knowledge understanding help make part through good plus proven minimum excellent within".split(
    " ",
  ),
);
const tokens = (s) =>
  s.toLowerCase().match(/[a-z0-9]+(?:[.-][a-z0-9]+)*(?:\+\+|#)?/g) || [];
export function compare(r) {
  const counts = new Map();
  for (const t of tokens(r.posting)) {
    if (
      (t.length < 3 &&
        ![
          "go",
          "ai",
          "ux",
          "ui",
          "qa",
          "bi",
          "ml",
          "js",
          "c",
          "c#",
          "r",
        ].includes(t)) ||
      stop.has(t) ||
      /^\d+$/.test(t)
    )
      continue;
    counts.set(t, (counts.get(t) || 0) + 1);
  }
  const terms = [...counts.keys()]
    .sort((a, b) => counts.get(b) - counts.get(a))
    .slice(0, 25);
  const words = new Set(
    tokens(
      [
        r.title,
        r.summary,
        r.skills,
        ...[...r.experience, ...r.education].flatMap(Object.values),
      ].join(" "),
    ),
  );
  return {
    found: terms.filter((t) => words.has(t)),
    missing: terms.filter((t) => !words.has(t)),
  };
}

// The layout check describes Folio's templates, not the uploaded document.
export function scores(resume, posting = resume.posting ?? "") {
  const items = checks(resume).filter(([label]) => label !== "Readable layout");
  const { found, missing } = compare({ ...resume, posting });
  const total = found.length + missing.length;
  return {
    items,
    ats: Math.round(
      (100 * items.filter(([, pass]) => pass).length) / items.length,
    ),
    match: total ? Math.round((100 * found.length) / total) : null,
    found,
    missing,
  };
}
