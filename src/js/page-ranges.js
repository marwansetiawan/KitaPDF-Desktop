export function parsePageRanges(value, pageCount) {
  const ranges = String(value || '').split(',').map(part => part.trim());
  if (!ranges.length || ranges.some(part => !part)) {
    throw new Error('Invalid page range.');
  }

  const indices = [];
  for (const range of ranges) {
    const match = range.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) throw new Error('Invalid page range.');

    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end < start || end > pageCount) {
      throw new Error('Page range is outside the document.');
    }

    for (let page = start; page <= end; page++) {
      indices.push(page - 1);
    }
  }

  return indices;
}
