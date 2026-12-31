/** Lazy-load cannon-es so the first page load does not pay for physics. */

let pending = null;

export function loadCannon() {
  if (!pending) pending = import('../../vendor/cannon-es.js');
  return pending;
}
