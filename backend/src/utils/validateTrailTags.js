export function validateTrailTags(values) {
  if (!Array.isArray(values) || values.length > 10) {
    return { error: 'Enter up to 10 tags per trail.' };
  }

  const tags = new Map();
  for (const value of values) {
    const tag = typeof value === 'string' ? value.trim() : '';
    if (!tag || Array.from(tag).length > 30 || /[,\0\r\n]/.test(tag)) {
      return { error: 'Each tag must be 1 to 30 characters and cannot contain commas or line breaks.' };
    }
    const key = tag.toLowerCase();
    if (!tags.has(key)) tags.set(key, tag);
  }
  return { tags: [...tags.values()] };
}

export function parseUploadTrailTags(value) {
  if (value === undefined) return { tags: [] };
  if (typeof value !== 'string') return { error: 'Send tags as a list.' };

  try {
    return validateTrailTags(JSON.parse(value));
  } catch {
    return { error: 'Send tags as a list.' };
  }
}
