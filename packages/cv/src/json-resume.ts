/**
 * JSON Resume (https://jsonresume.org/schema) → plain text.
 */

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

function dates(o: Obj): string {
  const start = str(o.startDate);
  const end = str(o.endDate) || (start ? "present" : "");
  return start ? ` (${start} – ${end})` : "";
}

function section(title: string, lines: string[]): string {
  return lines.length ? `## ${title}\n${lines.join("\n")}` : "";
}

export function looksLikeJsonResume(value: unknown): value is Obj {
  return isObj(value) && (isObj(value.basics) || Array.isArray(value.work) || Array.isArray(value.skills));
}

export function jsonResumeToText(resume: Obj): string {
  const basics = isObj(resume.basics) ? resume.basics : {};
  const location = isObj(basics.location) ? basics.location : {};
  const head = [
    str(basics.name),
    str(basics.label),
    str(basics.email),
    str(basics.phone),
    str(basics.url),
    [str(location.address), str(location.city), str(location.region), str(location.countryCode)].filter(Boolean).join(", "),
    str(basics.summary),
    ...list(basics.profiles).map((p) => [str(p.network), str(p.url) || str(p.username)].filter(Boolean).join(": ")),
  ].filter(Boolean);

  const entries = (items: Obj[], title: (o: Obj) => string) =>
    items.flatMap((o) => [
      `### ${title(o)}${dates(o)}`,
      ...[str(o.summary) || str(o.description)].filter(Boolean),
      ...strings(o.highlights).map((h) => `- ${h}`),
      ...(strings(o.keywords).length ? [`Keywords: ${strings(o.keywords).join(", ")}`] : []),
    ]);

  const parts = [
    head.join("\n"),
    section("Work", entries(list(resume.work), (o) => [str(o.position), str(o.name)].filter(Boolean).join(" — "))),
    section(
      "Projects",
      entries(list(resume.projects), (o) => [str(o.name), str(o.entity)].filter(Boolean).join(" — ")),
    ),
    section(
      "Volunteer",
      entries(list(resume.volunteer), (o) => [str(o.position), str(o.organization)].filter(Boolean).join(" — ")),
    ),
    section(
      "Education",
      list(resume.education).map(
        (o) => `- ${[str(o.studyType), str(o.area), str(o.institution)].filter(Boolean).join(", ")}${dates(o)}`,
      ),
    ),
    section(
      "Skills",
      list(resume.skills).map((o) => `- ${str(o.name)}${strings(o.keywords).length ? `: ${strings(o.keywords).join(", ")}` : ""}`),
    ),
    section(
      "Languages",
      list(resume.languages).map((o) => `- ${[str(o.language), str(o.fluency)].filter(Boolean).join(" (")}${str(o.fluency) ? ")" : ""}`),
    ),
    section("Awards", list(resume.awards).map((o) => `- ${[str(o.title), str(o.awarder), str(o.date)].filter(Boolean).join(", ")}`)),
    section(
      "Certificates",
      list(resume.certificates).map((o) => `- ${[str(o.name), str(o.issuer), str(o.date)].filter(Boolean).join(", ")}`),
    ),
    section(
      "Publications",
      list(resume.publications).map((o) => `- ${[str(o.name), str(o.publisher), str(o.releaseDate)].filter(Boolean).join(", ")}`),
    ),
  ];
  return parts.filter(Boolean).join("\n\n");
}
