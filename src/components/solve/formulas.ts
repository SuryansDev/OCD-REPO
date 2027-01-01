import type { JudgePlatform } from '@/lib/judge';

export type Part = { kind: 'text'; text: string } | { kind: 'formula'; tex: string; display: boolean };

/** Each pattern has the display form first and the inline one second. */
const FORMULA: Record<JudgePlatform, RegExp> = {
  Codeforces: /\${6}([\s\S]+?)\${6}|\${3}([\s\S]+?)\${3}/g,
  AtCoder: /\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g,
};

/** Cuts text into plain parts and formulas. A mark without its other half stays text. */
export function splitFormulas(text: string, platform: JudgePlatform): Part[] {
  const parts: Part[] = [];
  let at = 0;
  for (const m of Array.from(text.matchAll(FORMULA[platform]))) {
    if (m.index > at) parts.push({ kind: 'text', text: text.slice(at, m.index) });
    parts.push({ kind: 'formula', tex: (m[1] ?? m[2]).trim(), display: m[1] !== undefined });
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push({ kind: 'text', text: text.slice(at) });
  return parts;
}

const SYMBOLS: Record<string, string> = {
  ldots: '…', dots: '…', cdots: '…', hdots: '…', vdots: '⋮', ddots: '⋱',
  times: '×', cdot: '·', le: '≤', leq: '≤', ge: '≥', geq: '≥', lt: '<', gt: '>', ne: '≠', neq: '≠',
  quad: ' ', qquad: '  ',
};

/**
 * A simple formula as plain text and subscripts: `\rm{Query}_1 \ldots` gives "Query", "1" lowered, " …".
 * For AtCoder's input formats, which are <pre> blocks where a typeset formula would break the lines.
 */
export function plainFormula(tex: string): Array<{ text: string; sub: boolean }> {
  const plain = tex
    .replace(/\\(?:rm|mathrm|text|textrm|texttt|mathtt|mathit|mathbf|bf|it|tt|operatorname)\b\s*/g, '')
    .replace(/\\[hv]space\s*\{[^{}]*\}/g, ' ')
    .replace(/\\([a-zA-Z]+)/g, (whole, name) => SYMBOLS[name] ?? whole)
    .replace(/\\[,:; ]/g, ' ');

  const parts: Array<{ text: string; sub: boolean }> = [];
  const push = (raw: string, sub: boolean) => {
    // \{ is a brace to show, { only groups
    const text = raw.replace(/\\([{}_])|[{}]/g, '$1');
    if (text) parts.push({ text, sub });
  };
  let at = 0;
  for (const m of Array.from(plain.matchAll(/(?<!\\)_\s*(?:\{([^{}]*)\}|([^\s{}\\]))/g))) {
    push(plain.slice(at, m.index), false);
    push(m[1] ?? m[2], true);
    at = m.index + m[0].length;
  }
  push(plain.slice(at), false);
  return parts;
}
