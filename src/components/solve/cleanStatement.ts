import createDOMPurify, { type Config, type DOMPurify } from 'dompurify';

/** The classes of the judges that statement.css styles. All others go, so none can pick up styles of this app. */
const CLASSES = new Set([
  'input-specification', 'output-specification', 'sample-tests', 'sample-test', 'section-title', 'title', 'input', 'output', 'note',
  'test-example-line', 'test-example-line-odd', 'test-example-line-even',
  'tex-span', 'tex-formula', 'tex-graphics', 'tex-tabular', 'bordertable',
  'tex-font-style-bf', 'tex-font-style-it', 'tex-font-style-tt', 'tex-font-style-sl', 'tex-font-style-sc',
  'tex-font-style-underline', 'tex-font-style-striked',
  'lang-ja', 'lang-en', 'part', 'io-style',
]);

const RULES: Config & { RETURN_DOM_FRAGMENT: true } = {
  ALLOWED_TAGS: [
    'div', 'section', 'span', 'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'center', 'blockquote', 'details', 'summary',
    'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'ins', 'sub', 'sup', 'small', 'tt', 'code', 'kbd', 'samp', 'var', 'pre',
    'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'a', 'img', 'figure', 'figcaption',
  ],
  // No style, id or name: nothing may cover the page or take the place of a part of the app
  ALLOWED_ATTR: ['class', 'href', 'src', 'alt', 'title', 'width', 'height', 'colspan', 'rowspan', 'align', 'start'],
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  ALLOWED_URI_REGEXP: /^https?:\/\//i,
  // These hold no address, so the rule above is not for them
  ADD_URI_SAFE_ATTR: ['width', 'height', 'colspan', 'rowspan', 'align', 'start'],
  RETURN_DOM_FRAGMENT: true,
};

let purifier: DOMPurify | null = null;

function getPurifier(): DOMPurify {
  if (purifier) return purifier;
  // An instance of its own, so these hooks touch nothing else
  purifier = createDOMPurify(window);
  purifier.addHook('uponSanitizeAttribute', (_node, attr) => {
    if (attr.attrName !== 'class') return;
    attr.attrValue = attr.attrValue.split(/\s+/).filter((name) => CLASSES.has(name)).join(' ');
    attr.keepAttr = attr.attrValue !== '';
  });
  purifier.addHook('afterSanitizeAttributes', (node) => {
    if (node.localName === 'a' && node.hasAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
    if (node.localName === 'img') {
      // Old statements still name http addresses, which this page may not load
      const src = (node.getAttribute('src') || '').replace(/^http:\/\//i, 'https://');
      if (/^https:\/\//i.test(src)) node.setAttribute('src', src);
      else node.remove();
      node.setAttribute('referrerpolicy', 'no-referrer');
      node.setAttribute('loading', 'lazy');
    }
  });
  return purifier;
}

/** A judge's statement without anything that could run, load from this site or change the page around it. */
export function cleanStatement(html: string): DocumentFragment {
  return getPurifier().sanitize(html, RULES) ?? document.createDocumentFragment();
}
