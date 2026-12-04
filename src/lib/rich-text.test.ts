import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RichText } from "@/components/rich-text";

const html = (text: string) => renderToStaticMarkup(createElement(RichText, { children: text }));

describe("code blocks in a reply", () => {
  it("are shown as written, without the fence marks", () => {
    const out = html("Try this:\n\n```python\nfor i in range(3):\n    - print(i)\n# not a heading\n```\n\nDone.");
    expect(out).toContain("<pre");
    expect(out).toContain("for i in range(3):\n    - print(i)\n# not a heading");
    expect(out).not.toContain("`");
    expect(out).not.toContain("<li");
    expect(out).toContain("Done.");
  });
  it("hold together while the reply is still arriving", () => {
    const out = html("```\nline one\nline two");
    expect(out).toContain("<code>line one\nline two</code>");
  });
  it("keep formula marks inside them untouched, and formulas outside still work", () => {
    const out = html("```\n\\[\n a + b\n\\]\n```\n\n\\[\n x^2\n\\]");
    expect(out).toContain("\\[\n a + b\n\\]");
    expect(out).toContain("katex");
  });
  it("leave ordinary lists and inline code as before", () => {
    const out = html("- one `x`\n- two");
    expect(out.match(/<li/g)).toHaveLength(2);
    expect(out).toContain("<code");
    expect(out).not.toContain("<pre");
  });
});
