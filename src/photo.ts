// Single uploads and series use the same browser decoder, orientation,
// white backing and downsampling before any subject-specific processing.
export function checkPhoto(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('Choose a JPG, PNG or WebP photo.');
}
export function readPixels(img: HTMLImageElement) {
  const W = img.naturalWidth,
    H = img.naturalHeight;
  const c = document.createElement('canvas');
  const scale = Math.min(1, 2048 / Math.max(W, H));
  c.width = Math.round(W * scale);
  c.height = Math.round(H * scale);
  try {
    if (Math.min(W, H) < 12) throw Error('Choose a larger photo.');
    if (Math.min(c.width, c.height) < 12)
      throw Error('Please crop this very narrow image before importing it.');
    const ctx = c.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!ctx) throw Error('Canvas unavailable');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { pixels: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  } finally {
    c.width = c.height = 1;
  }
}

export async function readOnce(file: File, signal: AbortSignal) {
  signal.throwIfAborted();
  checkPhoto(file);
  const img = new Image(),
    url = URL.createObjectURL(file);
  const release = () => img.removeAttribute('src');
  signal.addEventListener('abort', release, { once: true });
  try {
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw Error('Could not decode the photo.');
    }
    signal.throwIfAborted();
    return readPixels(img);
  } finally {
    signal.removeEventListener('abort', release);
    release();
    URL.revokeObjectURL(url);
  }
}
