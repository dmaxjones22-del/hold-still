// The only files visitors may fetch. Used by the local static server and by the build that fills dist/.
export const PUBLIC_FILES = ['index.html', 'favicon.svg', 'og.jpg', 'site-config.js'];
export const PUBLIC_DIRS = ['play', 'src', 'ui', 'css', 'vendor', 'media', 'assets'];

/** Turns a decoded URL path into a repo-relative public path, or null if it isn't public. */
export function publicPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.some((part) => part.startsWith('.') || /[\\\0]/.test(part))) return null;
  if (parts.length === 1) return PUBLIC_FILES.includes(parts[0]) ? parts[0] : null;
  return PUBLIC_DIRS.includes(parts[0]) ? parts.join('/') : null;
}
