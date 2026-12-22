import { extname } from "node:path";
import { jsonResumeToText, looksLikeJsonResume } from "./json-resume";
import { latexToText, looksLikeLatex } from "./latex";

export type CvFormat = "md" | "txt" | "tex" | "pdf" | "docx" | "json";

const BY_EXTENSION: Record<string, CvFormat> = {
  ".md": "md",
  ".markdown": "md",
  ".txt": "txt",
  ".text": "txt",
  ".tex": "tex",
  ".pdf": "pdf",
  ".docx": "docx",
  ".json": "json",
};

export const CV_EXTENSIONS = Object.keys(BY_EXTENSION);

export class CvError extends Error {
  override name = "CvError";
}

export function formatFromPath(path: string): CvFormat {
  const format = BY_EXTENSION[extname(path).toLowerCase()];
  if (!format) throw new CvError(`unsupported CV format; use one of: ${CV_EXTENSIONS.join(", ")}`);
  return format;
}

function tidyText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function pdfToText(data: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(data));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

async function docxToText(data: Uint8Array): Promise<string> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(data) });
  return value;
}

/** Converts a CV file to plain text. */
export async function convertCv(data: Uint8Array, format: CvFormat): Promise<string> {
  switch (format) {
    case "md":
    case "txt":
      return tidyText(Buffer.from(data).toString("utf8"));
    case "tex":
      return tidyText(latexToText(Buffer.from(data).toString("utf8")));
    case "json": {
      let parsed: unknown;
      try {
        parsed = JSON.parse(Buffer.from(data).toString("utf8"));
      } catch {
        throw new CvError("the .json file is not valid JSON");
      }
      if (!looksLikeJsonResume(parsed)) throw new CvError("the .json file is not in JSON Resume format");
      return tidyText(jsonResumeToText(parsed));
    }
    case "pdf":
      return tidyText(await pdfToText(data));
    case "docx":
      return tidyText(await docxToText(data));
  }
}

export interface PreparedCv {
  text: string;
  bytes: number;
}

/** Converts the CV file and checks that it has real text (a scanned PDF has none). */
export async function prepareCv(data: Uint8Array, format: CvFormat): Promise<PreparedCv> {
  const text = await convertCv(data, format);
  if (text.length < 200) {
    throw new CvError("the CV text is very short; a scanned PDF (image only) has no text — use another format");
  }
  return { text, bytes: Buffer.byteLength(text, "utf8") };
}

/** Cleans CV text that came as plain text but holds LaTeX or JSON Resume. */
export function normalizeCvText(raw: string): string {
  let text = raw;
  if (looksLikeLatex(text)) text = latexToText(text);
  else if (text.trimStart().startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (looksLikeJsonResume(parsed)) text = jsonResumeToText(parsed);
    } catch {
      // not JSON: keep as text
    }
  }
  return tidyText(text);
}
