/**
 * LaTeX → plain text, good enough for a CV. It is not a TeX engine:
 * it keeps the text of commands and drops layout and styling.
 */

/** Commands whose arguments are layout or setup: drop them with their arguments. */
const DROP = new Set([
  "documentclass", "usepackage", "RequirePackage", "setlength", "addtolength", "setcounter", "vspace", "vspace*",
  "hspace", "hspace*", "newcommand", "renewcommand", "providecommand", "newenvironment", "renewenvironment",
  "definecolor", "colorlet", "color", "pagecolor", "geometry", "pagestyle", "thispagestyle", "pagenumbering",
  "label", "ref", "includegraphics", "fontsize", "setmainfont", "setsansfont", "setmonofont", "usetikzlibrary",
  "hypersetup", "titleformat", "titlespacing", "titlespacing*", "setlist", "input", "include", "bibliographystyle",
  "bibliography", "moderncvstyle", "moderncvcolor", "photo", "def", "let", "newlength", "settowidth", "rule",
  "raisebox", "faIcon", "fa",
]);

/** Commands without arguments that only change layout or style. */
const NOARG_SPACE = new Set([
  "hfill", "noindent", "centering", "raggedright", "raggedleft", "small", "footnotesize", "scriptsize", "tiny",
  "normalsize", "large", "Large", "LARGE", "huge", "Huge", "bfseries", "itshape", "mdseries", "upshape",
  "normalfont", "rmfamily", "sffamily", "ttfamily", "newpage", "clearpage", "maketitle", "makecvtitle", "par",
  "medskip", "smallskip", "bigskip", "linebreak", "pagebreak", "quad", "qquad", "vfill", "sloppy", "selectfont",
  "today", "newline", "break", "cr", "hline", "toprule", "midrule", "bottomrule", "centerline", "indent",
]);

const SECTION = new Set([
  "part", "chapter", "section", "section*", "subsection", "subsection*", "subsubsection", "subsubsection*",
  "paragraph", "cvsection", "cvsubsection", "resumesection",
]);

const NAMED = new Map([
  ["LaTeX", "LaTeX"],
  ["TeX", "TeX"],
  ["ldots", "…"],
  ["dots", "…"],
  ["textbullet", "•"],
  ["textendash", "–"],
  ["textemdash", "—"],
  ["euro", "€"],
  ["texteuro", "€"],
  ["textbar", "|"],
  ["cdot", "·"],
]);

function stripComments(src: string): string {
  return src.replace(/(^|[^\\])%.*$/gm, "$1");
}

/** Reads a balanced group starting at src[i] === open. Returns [content, index after the group]. */
function readGroup(src: string, i: number, open: string, close: string): [string, number] {
  let depth = 0;
  let j = i;
  for (; j < src.length; j++) {
    const ch = src[j];
    if (ch === "\\") {
      j++;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return [src.slice(i + 1, j), j + 1];
    }
  }
  return [src.slice(i + 1), src.length];
}

function convert(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const ch = src[i]!;

    if (ch === "\\") {
      const next = src[i + 1];
      if (next === undefined) break;
      if (!/[A-Za-z@]/.test(next)) {
        // Escaped symbol or control space.
        if (next === "\\") out += "\n";
        else if ("&%$#_{}".includes(next)) out += next;
        else if (",; ".includes(next)) out += " ";
        i += 2;
        // A line break can have a space argument: \\[4pt] or \\*
        if (next === "\\") {
          if (src[i] === "*") i++;
          if (src[i] === "[") i = readGroup(src, i, "[", "]")[1];
        }
        continue;
      }
      let j = i + 1;
      while (j < src.length && /[A-Za-z@]/.test(src[j]!)) j++;
      if (src[j] === "*") j++;
      const name = src.slice(i + 1, j);

      // Optional [..] arguments are dropped; {..} arguments are collected.
      const args: string[] = [];
      let k = j;
      for (;;) {
        let m = k;
        while (src[m] === " " || src[m] === "\t") m++;
        if (src[m] === "[") {
          k = readGroup(src, m, "[", "]")[1];
          continue;
        }
        if (src[m] === "{") {
          const [content, end] = readGroup(src, m, "{", "}");
          args.push(content);
          k = end;
          continue;
        }
        break;
      }
      i = args.length > 0 || src[k - 1] === "]" ? k : j;

      if (name === "begin" || name === "end") {
        out += "\n";
      } else if (name === "item") {
        out += "\n- ";
      } else if (name === "href") {
        out += convert(args[1] ?? args[0] ?? "");
      } else if (name === "url") {
        out += args[0] ?? "";
      } else if (DROP.has(name)) {
        // nothing
      } else if (SECTION.has(name)) {
        out += `\n\n${convert(args.join(" ")).trim()}\n`;
      } else if (NAMED.has(name)) {
        out += NAMED.get(name);
      } else if (args.length === 0) {
        if (NOARG_SPACE.has(name)) out += " ";
      } else {
        const parts = args.map((a) => convert(a).trim()).filter(Boolean);
        out += parts.join(" · ");
      }
      continue;
    }

    if (ch === "{" || ch === "}") {
      i++;
      continue;
    }
    if (ch === "~") out += " ";
    else if (ch === "&") out += " · ";
    else out += ch;
    i++;
  }
  return out;
}

export function latexToText(source: string): string {
  let src = stripComments(source.replace(/\r\n?/g, "\n"));
  const begin = src.indexOf("\\begin{document}");
  if (begin >= 0) src = src.slice(begin + "\\begin{document}".length);
  const end = src.indexOf("\\end{document}");
  if (end >= 0) src = src.slice(0, end);

  return convert(src)
    .replace(/---/g, "—")
    .replace(/--/g, "–")
    .replace(/``|''/g, '"')
    .replace(/\$([^$]*)\$/g, "$1")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").replace(/^ ?· /, "").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** True when the text looks like LaTeX source rather than plain text. */
export function looksLikeLatex(text: string): boolean {
  return /\\(documentclass|begin\{document\}|section\*?\{|textbf\{|item\b|usepackage)/.test(text);
}
