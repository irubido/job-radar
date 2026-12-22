import { describe, expect, it } from "vitest";
import { Document, Packer, Paragraph, TextRun } from "docx";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { convertCv, CvError, formatFromPath, jsonResumeToText, latexToText, normalizeCvText, prepareCv } from "./index";

const LONG = " Built SDKs, developer tools and React apps in TypeScript for many clients over several years.".repeat(3);

describe("latexToText", () => {
  it("keeps the text and drops preamble, layout and comments", () => {
    const tex = String.raw`
\documentclass[11pt]{article}
\usepackage{hyperref}
\newcommand{\role}[2]{\textbf{#1} \hfill #2}
\begin{document}
\name{Jane}{Doe}
\phone[mobile]{+1 555 123 4567}
\email{jane@example.com}
\section{Work experience} % comment that must go
\cventry{2019--2021}{Frontend Engineer}{Acme \& Co}{Remote}{}{Built the \emph{whole} UI}
\begin{itemize}
  \item Led \textbf{TypeScript} SDK work\\[4pt]
  \item See \href{https://example.org}{the project}~page
\end{itemize}
\vspace{2mm}
Costs 50\% less --- really.
\end{document}`;
    const text = latexToText(tex);
    expect(text).toContain("Jane · Doe");
    expect(text).toContain("+1 555 123 4567");
    expect(text).toContain("jane@example.com");
    expect(text).toContain("Work experience");
    expect(text).toContain("2019–2021 · Frontend Engineer · Acme & Co · Remote · Built the whole UI");
    expect(text).toContain("- Led TypeScript SDK work");
    expect(text).toContain("- See the project page");
    expect(text).toContain("Costs 50% less — really.");
    expect(text).not.toMatch(/\\|hyperref|2mm|4pt|comment that must go/);
  });
});

describe("jsonResumeToText", () => {
  it("writes all sections", () => {
    const text = jsonResumeToText({
      basics: {
        name: "Jane Doe",
        label: "Senior Engineer",
        email: "jane@example.com",
        location: { city: "Lisbon", countryCode: "PT" },
        profiles: [{ network: "GitHub", url: "https://github.com/jane" }],
      },
      work: [{ name: "Acme", position: "Engineer", startDate: "2020-01", highlights: ["Shipped the wallet"] }],
      skills: [{ name: "Frontend", keywords: ["React", "TypeScript"] }],
      languages: [{ language: "English", fluency: "Fluent" }],
    });
    expect(text).toContain("jane@example.com");
    expect(text).toContain("Lisbon, PT");
    expect(text).toContain("GitHub: https://github.com/jane");
    expect(text).toContain("### Engineer — Acme (2020-01 – present)");
    expect(text).toContain("- Shipped the wallet");
    expect(text).toContain("- Frontend: React, TypeScript");
    expect(text).toContain("- English (Fluent)");
  });
});

describe("formatFromPath", () => {
  it("knows the supported formats", () => {
    expect(formatFromPath("CV.TEX")).toBe("tex");
    expect(formatFromPath("/a/resume.markdown")).toBe("md");
    expect(() => formatFromPath("cv.odt")).toThrowError(CvError);
  });
});

describe("convertCv for binary formats", () => {
  it("reads text from a PDF", async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText("Jane Doe - Senior TypeScript Engineer", { x: 50, y: 700, font, size: 14 });
    expect(await convertCv(await pdf.save(), "pdf")).toContain("Senior TypeScript Engineer");
  });

  it("reads text from a Word file", async () => {
    const doc = new Document({
      sections: [{ children: [new Paragraph({ children: [new TextRun("Jane Doe, React and Rust developer")] })] }],
    });
    expect(await convertCv(await Packer.toBuffer(doc), "docx")).toContain("React and Rust developer");
  });

  it("rejects JSON that is not JSON Resume", async () => {
    await expect(convertCv(Buffer.from('{"a":1}'), "json")).rejects.toThrowError(/JSON Resume/);
  });
});

describe("prepareCv", () => {
  it("keeps the whole text and counts bytes", async () => {
    const md = `# Jane Doe\njane@example.com | +1 555 123 4567\n${LONG}`;
    const result = await prepareCv(Buffer.from(md), "md");
    expect(result.text).toBe(md.trim());
    expect(result.bytes).toBe(Buffer.byteLength(result.text));
  });

  it("rejects an almost empty CV (for example a scanned PDF)", async () => {
    await expect(prepareCv(Buffer.from("Jane"), "txt")).rejects.toThrowError(/very short/);
  });
});

describe("normalizeCvText", () => {
  it("converts LaTeX pasted by hand", () => {
    const text = normalizeCvText(String.raw`\section{Skills} TypeScript \& Rust`);
    expect(text).toContain("Skills");
    expect(text).toContain("TypeScript & Rust");
  });

  it("leaves plain text as is", () => {
    expect(normalizeCvText("Plain CV text")).toBe("Plain CV text");
  });
});
