import { useMemo } from "react";

import { buildEmailFrameSrcDoc } from "@/lib/email-html";

interface Props {
  html: string;
}

export function EmailHtmlView({ html }: Props) {
  const srcDoc = useMemo(() => buildEmailFrameSrcDoc(html), [html]);

  return (
    <iframe
      title="Email content"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={srcDoc}
      className="min-h-[420px] w-full flex-1 border-0 bg-white md:min-h-0"
    />
  );
}
