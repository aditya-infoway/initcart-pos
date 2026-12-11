// src/utils/sanitizeRichText.ts
// Rich text (terms & conditions) ko safe HTML me convert karta hai.
// Sirf: b, strong, i, em, u, p, div, ul, ol, li, span, br — koi attribute nahi.

const ALLOWED_TAGS = new Set(["B", "STRONG", "I", "EM", "U", "P", "DIV", "UL", "OL", "LI", "SPAN"]);

const escapeText = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const sanitizeRichText = (html?: string | null): string => {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");

  const walk = (node: Node): string => {
    let out = "";
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        out += escapeText(child.textContent || "");
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;

      const el = child as Element;
      const tag = el.tagName;
      if (tag === "SCRIPT" || tag === "STYLE") return;
      if (tag === "BR") {
        out += "<br/>";
        return;
      }
      const inner = walk(el);
      if (ALLOWED_TAGS.has(tag)) {
        const t = tag.toLowerCase();
        out += `<${t}>${inner}</${t}>`;
      } else {
        out += inner; // unknown tag: tag hata do, andar ka text rakho
      }
    });
    return out;
  };

  return walk(doc.body).trim();
};

export const hasRichTextContent = (html?: string | null): boolean => {
  if (!html) return false;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  return (doc.body.textContent || "").trim().length > 0;
};