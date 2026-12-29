function formatBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(num) / Math.log(1024)), units.length - 1);
  const value = num / Math.pow(1024, i);
  return `${value >= 10 || i === 0 ? value.toFixed(i === 0 ? 0 : 1) : value.toFixed(2)} ${units[i]}`;
}

function sanitizeFilename(name) {
  if (!name || typeof name !== 'string') return 'unnamed';
  // Remove directory traversal and control characters while keeping readable filename
  const base = name.split(/[/\\]/).pop() || 'unnamed';
  return base.replace(/[\x00-\x1f\x7f<>:"|?*]/g, '_').trim().slice(0, 240) || 'unnamed';
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

module.exports = {
  formatBytes,
  sanitizeFilename,
  slugify,
};
