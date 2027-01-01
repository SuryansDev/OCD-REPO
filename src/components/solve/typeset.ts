import katex from 'katex';
import type { JudgePlatform } from '@/lib/judge';
import { plainFormula, splitFormulas } from './formulas';

/** Formulas are never typeset in here: these hold program input, output and code. */
const VERBATIM = 'pre, code, .katex';
const SAMPLE_HEADING = /^(?:Sample (?:Input|Output)|入力例|出力例)/i;

function renderFormula(tex: string, display: boolean): HTMLElement {
  const el = document.createElement('span');
  try {
    // The limits keep a hostile formula from growing over the page or never ending
    katex.render(tex, el, { displayMode: display, throwOnError: true, trust: false, strict: 'ignore', maxSize: 30, maxExpand: 500 });
  } catch {
    el.className = 'formula-source';
    el.textContent = tex;
  }
  return el;
}

function typesetText(root: ParentNode & Node, platform: JudgePlatform) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!node.parentElement?.closest(VERBATIM)) texts.push(node);
  }
  for (const node of texts) {
    const parts = splitFormulas(node.data, platform);
    if (!parts.some((part) => part.kind === 'formula')) continue;
    node.replaceWith(...parts.map((part) => (part.kind === 'text' ? part.text : renderFormula(part.tex, part.display))));
  }
}

/** AtCoder marks its formulas with <var>, also inside the <pre> that shows the input format. */
function typesetVars(root: ParentNode) {
  root.querySelectorAll('var').forEach((el) => {
    // Some old ones are written in HTML, and as plain text 10<sup>5</sup> would read 105
    if (el.querySelector('sub, sup')) return;
    const tex = (el.textContent || '').trim();
    if (!el.closest(VERBATIM)) {
      el.replaceWith(renderFormula(tex, false));
      return;
    }
    el.replaceChildren(
      ...plainFormula(tex).map(({ text, sub }) => {
        if (!sub) return text;
        const low = document.createElement('sub');
        low.textContent = text;
        return low;
      })
    );
  });
}

/** Both translations are in the page. English when there is one. */
function keepOneLanguage(root: ParentNode) {
  if (root.querySelector('.lang-en')) root.querySelectorAll('.lang-ja').forEach((el) => el.remove());
}

/** The text of a sample. Newer Codeforces problems wrap each line in a <div>. */
export function sampleText(pre: Element): string {
  const lines = Array.from(pre.querySelectorAll('.test-example-line'), (line) => line.textContent || '');
  if (lines.length) return `${lines.join('\n')}\n`;
  const copy = pre.cloneNode(true) as Element;
  copy.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  return `${(copy.textContent || '').replace(/\u00a0/g, ' ').replace(/^\n/, '').trimEnd()}\n`;
}

/** Puts a copy button in the heading of every sample. Statement.tsx listens for its clicks. */
function addCopyButtons(root: ParentNode) {
  const add = (heading: Element | null | undefined, pre: Element) => {
    if (!heading) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-sample';
    button.textContent = 'Copy';
    button.setAttribute('aria-label', `Copy ${(heading.textContent || 'sample').trim().toLowerCase()}`);
    heading.classList.add('sample-heading');
    pre.classList.add('sample');
    heading.append(button);
  };
  root.querySelectorAll('.sample-test :is(.input, .output) pre').forEach((pre) => {
    const before = pre.previousElementSibling;
    if (before?.matches('.title')) add(before, pre);
  });
  root.querySelectorAll('h3').forEach((h3) => {
    if (!SAMPLE_HEADING.test((h3.textContent || '').trim())) return;
    const next = h3.nextElementSibling;
    const pre = next?.matches('section') ? next.querySelector('pre') : next;
    if (pre?.matches('pre')) add(h3, pre);
  });
}

/** Turns the source of the formulas into formulas. `root` must be clean already. */
export function typeset(root: DocumentFragment, platform: JudgePlatform): void {
  root.normalize();
  if (platform === 'AtCoder') {
    keepOneLanguage(root);
    typesetVars(root);
  }
  typesetText(root, platform);
  addCopyButtons(root);
}
