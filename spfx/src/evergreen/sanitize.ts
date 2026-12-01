// Message Center bodies are HTML from Microsoft, stored in a file anyone with site write
// access could edit - treat them as untrusted. DOMPurify strips scripts, event handlers,
// javascript: URLs etc.; links are forced to open in a new tab without an opener.

import DOMPurify from 'dompurify';

let hooked = false;

function ensureHook(): void {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node: Element) => {
    if (node.tagName === 'A' && node.getAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

export function sanitizeBody(html: string): string {
  ensureHook();
  return DOMPurify.sanitize(String(html || ''), {
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['style']
  });
}
