/**
 * Formats a epoch millisecond timestamp as a readable short date (e.g. "May 21, 2020").
 * @param {number} timestamp
 * @param {string} [locale='en-US']
 * @returns {string}
 */
export function formatNoteDate(timestamp, locale = 'en-US') {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) {
    return '';
  }

  return new Date(timestamp).toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Filters notes by case-insensitive match against content or formatted date.
 * Returns all notes when query is empty or whitespace-only.
 * @param {Array<object>} notes
 * @param {string} [query]
 * @returns {Array<object>}
 */
export function filterNotes(notes, query) {
  if (!Array.isArray(notes)) {
    return [];
  }

  const normalizedQuery = typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (normalizedQuery.length === 0) {
    return [...notes];
  }

  return notes.filter((note) => {
    const content = typeof note?.content === 'string' ? note.content.toLowerCase() : '';
    if (content.includes(normalizedQuery)) {
      return true;
    }

    const formattedDate = formatNoteDate(note?.updatedAt ?? note?.createdAt).toLowerCase();
    return formattedDate.includes(normalizedQuery);
  });
}
