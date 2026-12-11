export interface AdfNode {
  type: string;
  text?: string;
  content?: AdfNode[];
}

export interface AdfDocument {
  version: 1;
  type: 'doc';
  content: AdfNode[];
}

const BULLET_LINE = /^- (\S.*)$/;

const text = (value: string): AdfNode => ({ type: 'text', text: value });
const paragraph = (content: AdfNode[]): AdfNode => ({ type: 'paragraph', content });

function paragraphFromLines(lines: string[]): AdfNode {
  return paragraph(
    lines.flatMap((line, index) =>
      index === 0 ? [text(line)] : [{ type: 'hardBreak' }, text(line)],
    ),
  );
}

// Jira Cloud API v3 requires Atlassian Document Format for rich text (specification FR-2.2).
// Blank lines separate paragraphs, a line starting with "- " is a bullet, and everything else
// (including HTML or Markdown symbols) stays literal text.
export function plainTextToAdf(input: string | undefined): AdfDocument | undefined {
  if (input === undefined) return undefined;

  const blocks = input
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
    )
    .filter((lines) => lines.length > 0);

  const content: AdfNode[] = [];
  for (const lines of blocks) {
    let paragraphLines: string[] = [];
    let items: AdfNode[] = [];

    const flushParagraph = () => {
      if (paragraphLines.length > 0) content.push(paragraphFromLines(paragraphLines));
      paragraphLines = [];
    };
    const flushList = () => {
      if (items.length > 0) content.push({ type: 'bulletList', content: items });
      items = [];
    };

    for (const line of lines) {
      const bullet = BULLET_LINE.exec(line);
      if (bullet?.[1] !== undefined) {
        flushParagraph();
        items.push({ type: 'listItem', content: [paragraph([text(bullet[1].trim())])] });
      } else {
        flushList();
        paragraphLines.push(line);
      }
    }
    flushParagraph();
    flushList();
  }

  return content.length === 0 ? undefined : { version: 1, type: 'doc', content };
}
