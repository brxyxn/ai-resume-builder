// Page numbers follow the composite samples at https://capd.mit.edu/resources/sample-resumes/
export const labels = {
  summary: "Professional summary",
  experience: "Work experience",
  education: "Education",
  skills: "Skills",
  leadership: "Leadership",
  activities: "Activities & awards",
  projects: "Projects",
  research: "Research experience",
  awards: "Honors & awards",
  certifications: "Certifications",
  service: "Professional service",
  publications: "Publications",
  teaching: "Teaching experience",
  interests: "Interests",
  languages: "Languages",
  presentations: "Presentations",
  grants: "Grants",
  references: "References",
  custom: "Custom section",
};
const core = ["summary", "experience", "education", "skills"];
export const extras = Object.keys(labels).filter((k) => !core.includes(k));
function layout(id, page, name, stage, description, style, order) {
  return { id, page, name, stage, description, style, order: order.split(" ") };
}
export const layouts = [
  layout(
    "folio",
    0,
    "Folio",
    "All stages",
    "A spacious, experience-first résumé with a prominent name.",
    "",
    core.join(" "),
  ),
  layout(
    "first1",
    2,
    "First year I",
    "First-year student",
    "Highlight campus leadership and early work in a labeled margin.",
    "rail simple",
    "education leadership experience activities skills",
  ),
  layout(
    "first2",
    4,
    "First year II",
    "First-year student",
    "Lead with coursework and clubs under a split contact header.",
    "split ruled dashes",
    "education leadership experience skills interests",
  ),
  layout(
    "under1",
    6,
    "Undergraduate I",
    "Undergraduate",
    "Pair an internship history with leadership and awards.",
    "split rail caps",
    "education experience leadership awards interests",
  ),
  layout(
    "under2",
    8,
    "Undergraduate II",
    "Undergraduate",
    "Group experience and leadership under fine rules.",
    "split ruled bullets",
    "education experience leadership skills languages",
  ),
  layout(
    "masters1",
    10,
    "Master’s I",
    "Master’s student",
    "Give engineering projects and certifications room alongside work.",
    "split narrow ruled",
    "education experience projects certifications skills",
  ),
  layout(
    "masters2",
    12,
    "Master’s II",
    "Master’s student",
    "Show technical experience under a bold name and light headings.",
    "light ruled",
    "education experience skills interests",
  ),
  layout(
    "masters3",
    14,
    "Master’s III",
    "Master’s student",
    "Put relevant skills and projects ahead of employment.",
    "split ruled diamonds",
    "education skills projects experience leadership interests awards",
  ),
  layout(
    "phd1",
    16,
    "PhD I",
    "Doctoral candidate",
    "Connect research and policy work to service and publications.",
    "smallcaps ruled",
    "education experience research awards service publications",
  ),
  layout(
    "phd2",
    18,
    "PhD II",
    "Doctoral candidate",
    "Start with a research summary and technical skills.",
    "ruled technical",
    "summary education skills research experience awards publications activities",
  ),
  layout(
    "phd3",
    21,
    "PhD III",
    "Doctoral candidate",
    "Emphasize consulting experience and leadership with margin labels.",
    "rail caps consulting",
    "education experience leadership awards activities",
  ),
  layout(
    "post1",
    23,
    "Postdoc I",
    "Postdoctoral researcher",
    "A long-form CV with a ruled header and academic side labels.",
    "split rail scholar",
    "education research interests awards teaching service experience publications presentations grants skills references",
  ),
  layout(
    "post2",
    28,
    "Postdoc II",
    "Postdoctoral researcher",
    "A centered academic CV with underlined section headings and a running footer.",
    "journal",
    "education research teaching grants publications presentations awards service skills references",
  ),
  layout(
    "global",
    33,
    "International",
    "International applicant",
    "Feature study abroad, languages and service in a clean sans serif.",
    "simple ruled global",
    "education experience skills languages leadership service",
  ),
  layout(
    "alumni",
    35,
    "Professional",
    "Alumni & professionals",
    "Open with a summary, then show career progression and education.",
    "centered caps",
    "summary experience education skills languages interests",
  ),
];
export const current = (r) =>
  layouts.find((x) => x.id === r.layout) || layouts[0];
// Template fields are virtual until edited. Switching templates therefore
// keeps user content without accumulating unrelated empty fields.
export function templateFields(r) {
  const layout = current(r);
  const hidden = r.hiddenFields?.[layout.id] || [];
  return layout.order.filter(
    (key) => extras.includes(key) && !hidden.includes(key),
  );
}
export const hints = {
  leadership: "Club president | 2024–2025\n- Coordinated monthly meetings",
  activities: "Volunteer tutor | 2025\n- Led weekly study sessions",
  projects: "Project name | 2025\n- Describe what you built and its impact",
  research:
    "Research assistant, lab name | 2024–2025\n- Designed a usability study",
  awards: "Award name, issuing organization | 2025",
  certifications: "Certification, issuing organization | 2025",
  service: "Committee member, organization | 2025",
  publications: "Authors, article title, journal, volume, year and DOI",
  teaching: "Teaching assistant, course | Fall 2025\n- Led weekly labs",
  interests: "Research topics or personal interests",
  languages: "Spanish (fluent), French (conversational)",
  presentations: "Talk title, conference | 2025",
  grants: "Grant name, funding organization | 2025",
  references: "Name, role, organization and preferred contact",
  custom: "Entry title | Date\n- Add details",
};
export function orderFor(r) {
  const layout = current(r);
  const available = [
    ...core,
    ...templateFields(r),
    ...Object.keys(r.sections || {}).filter((k) => extras.includes(k)),
  ];
  return [
    ...new Set([
      ...(r.orders?.[layout.id] || []),
      ...layout.order,
      ...available,
    ]),
  ].filter((k) => available.includes(k));
}
export function heading(r, key) {
  const custom = r.sections?.[key]?.title?.trim();
  if (custom) return custom;
  if (!current(r).page) return labels[key];
  if (key === "experience")
    return ["first1", "first2"].includes(r.layout)
      ? "Work experience"
      : "Experience";
  if (key === "summary") return "Summary";
  if (key === "skills")
    return (
      { masters3: "Relevant skills", alumni: "Additional information" }[
        r.layout
      ] || "Skills"
    );
  return labels[key];
}
