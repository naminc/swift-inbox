import DOMPurify from "dompurify";

export type SanitizedEmailHtml = {
  html: string;
  blockedImageCount: number;
};

const REMOTE_URL_PATTERN = /^(https?:)?\/\//i;
const CSS_URL_PATTERN = /url\s*\(\s*(['"]?)\s*(?:https?:)?\/\//i;

function scrubCssUrls(css: string) {
  return css.replace(/url\s*\([^)]*\)/gi, (match) =>
    CSS_URL_PATTERN.test(match) ? "none" : match,
  );
}

/**
 * Sanitizes raw email HTML for rendering inside a sandboxed iframe.
 * Scripts/forms are stripped, links are forced to open in a new tab, and
 * remote images (img/srcset/CSS backgrounds) are blocked until the caller
 * opts in via `showImages`.
 */
export function sanitizeEmailHtml(rawHtml: string, showImages: boolean): SanitizedEmailHtml {
  // RETURN_DOM always yields the sanitized <body> element, but the DOMPurify
  // typings only promise a Node for this overload.
  const root = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["form", "input", "button", "select", "textarea", "iframe"],
    RETURN_DOM: true,
  }) as HTMLElement;

  let blockedImageCount = 0;

  root.querySelectorAll("a").forEach((anchor) => {
    anchor.setAttribute("target", "_blank");
    anchor.setAttribute("rel", "noopener noreferrer");
  });

  if (!showImages) {
    root.querySelectorAll("img").forEach((img) => {
      const src = img.getAttribute("src") ?? "";
      const srcset = img.getAttribute("srcset") ?? "";

      if (REMOTE_URL_PATTERN.test(src) || srcset) {
        img.removeAttribute("src");
        img.removeAttribute("srcset");
        blockedImageCount += 1;
      }
    });

    root.querySelectorAll("[background]").forEach((element) => {
      const background = element.getAttribute("background") ?? "";

      if (REMOTE_URL_PATTERN.test(background)) {
        element.removeAttribute("background");
        blockedImageCount += 1;
      }
    });

    root.querySelectorAll<HTMLElement>("[style]").forEach((element) => {
      const style = element.getAttribute("style") ?? "";

      if (CSS_URL_PATTERN.test(style)) {
        element.setAttribute("style", scrubCssUrls(style));
        blockedImageCount += 1;
      }
    });

    root.querySelectorAll("style").forEach((styleTag) => {
      const css = styleTag.textContent ?? "";

      if (CSS_URL_PATTERN.test(css)) {
        styleTag.textContent = scrubCssUrls(css);
        blockedImageCount += 1;
      }
    });
  }

  return {
    html: root.innerHTML,
    blockedImageCount,
  };
}

export function buildEmailFrameSrcDoc(bodyHtml: string) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  body {
    margin: 16px;
    font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 14px;
    line-height: 1.6;
    color: #1f2937;
    background: #ffffff;
    word-break: break-word;
  }
  img { max-width: 100%; height: auto; }
  table { max-width: 100%; }
  a { color: #2563eb; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}
