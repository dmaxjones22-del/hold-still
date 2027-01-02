// Grab the current frame as a PNG for the local gallery.

function canvasPng(source) {
  if (!source) return '';
  try {
    return source.toDataURL('image/png');
  } catch {
    return '';
  }
}

export function makeThumbDataUrl(source, edge = 192) {
  if (!source || typeof document === 'undefined') return '';
  const w = source.width || edge;
  const h = source.height || edge;
  const scale = Math.min(1, edge / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  try {
    return canvas.toDataURL('image/jpeg', 0.62);
  } catch {
    return '';
  }
}

/** Read the WebGL canvas after a frame has been drawn. */
export function grabFrame(renderer) {
  const canvas = renderer?.domElement;
  if (!canvas) return { png: '', thumb: '' };
  return { png: canvasPng(canvas), thumb: makeThumbDataUrl(canvas) };
}
