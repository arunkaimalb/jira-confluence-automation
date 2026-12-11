import { describe, expect, it } from 'vitest';
import { plainTextToAdf } from '../../src/services/adf.js';

const doc = (...content: unknown[]) => ({ version: 1, type: 'doc', content });
const para = (...lines: string[]) => ({
  type: 'paragraph',
  content: lines.flatMap((line, i) =>
    i === 0
      ? [{ type: 'text', text: line }]
      : [{ type: 'hardBreak' }, { type: 'text', text: line }],
  ),
});
const bullets = (...items: string[]) => ({
  type: 'bulletList',
  content: items.map((item) => ({
    type: 'listItem',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: item }] }],
  })),
});

describe('plainTextToAdf', () => {
  it('returns undefined for missing, empty or whitespace-only input', () => {
    expect(plainTextToAdf(undefined)).toBeUndefined();
    expect(plainTextToAdf('')).toBeUndefined();
    expect(plainTextToAdf('  \n \n\t\n')).toBeUndefined();
  });

  it('turns a single line into one paragraph', () => {
    expect(plainTextToAdf('Hello world')).toEqual(doc(para('Hello world')));
  });

  it('splits paragraphs on blank lines and ignores extra blank lines', () => {
    expect(plainTextToAdf('One\n\n\n\nTwo')).toEqual(doc(para('One'), para('Two')));
  });

  it('keeps line breaks inside a paragraph as hard breaks', () => {
    expect(plainTextToAdf('line 1\nline 2')).toEqual(doc(para('line 1', 'line 2')));
  });

  it('turns lines starting with "- " into one bullet list', () => {
    expect(plainTextToAdf('- first\n- second')).toEqual(doc(bullets('first', 'second')));
  });

  it('handles text followed by bullets in one block', () => {
    expect(plainTextToAdf('Steps:\n- open\n- click')).toEqual(
      doc(para('Steps:'), bullets('open', 'click')),
    );
  });

  it('does not treat a dash without a following space, or a lone dash, as a bullet', () => {
    expect(plainTextToAdf('-not a bullet')).toEqual(doc(para('-not a bullet')));
    expect(plainTextToAdf('- ')).toEqual(doc(para('-')));
  });

  it('keeps HTML and Markdown symbols literal', () => {
    const result = plainTextToAdf('<script>alert(1)</script> **bold** `code`');
    expect(result).toEqual(doc(para('<script>alert(1)</script> **bold** `code`')));
  });

  it('normalizes Windows line endings', () => {
    expect(plainTextToAdf('a\r\n\r\nb')).toEqual(doc(para('a'), para('b')));
  });

  it('never produces an empty text node', () => {
    const json = JSON.stringify(plainTextToAdf('a\n\n \n\n- \n- b'));
    expect(json).not.toContain('"text":""');
  });

  it('handles the maximum description length', () => {
    const result = plainTextToAdf('x'.repeat(32_000));
    expect(result?.content).toHaveLength(1);
  });
});
