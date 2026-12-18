import test from 'node:test';
import assert from 'node:assert/strict';
import { formatNoteDate, filterNotes } from '../app/helpers.js';

test('formatNoteDate formats a timestamp using en-US short month, numeric day, numeric year by default', () => {
  const timestamp = Date.UTC(2020, 4, 21, 12, 0, 0);
  assert.equal(formatNoteDate(timestamp), 'May 21, 2020');
  assert.equal(formatNoteDate(timestamp, 'en-US'), 'May 21, 2020');
});

test('formatNoteDate returns empty string for invalid timestamps', () => {
  assert.equal(formatNoteDate(undefined), '');
  assert.equal(formatNoteDate(null), '');
  assert.equal(formatNoteDate(Number.NaN), '');
  assert.equal(formatNoteDate('not-a-timestamp'), '');
});

test('filterNotes returns all notes when query is empty or whitespace-only', () => {
  const notes = [
    { id: '1', content: 'Buy groceries', updatedAt: Date.UTC(2020, 4, 21, 12, 0, 0) },
    { id: '2', content: 'Finish report', updatedAt: Date.UTC(2021, 0, 15, 12, 0, 0) },
  ];

  assert.deepEqual(filterNotes(notes, ''), notes);
  assert.deepEqual(filterNotes(notes, '   \t\n '), notes);
  assert.deepEqual(filterNotes(notes, undefined), notes);
});

test('filterNotes matches content or formatted date case-insensitively', () => {
  const notes = [
    { id: '1', content: 'Buy Groceries', updatedAt: Date.UTC(2020, 4, 21, 12, 0, 0) },
    { id: '2', content: 'Schedule dentist', updatedAt: Date.UTC(2021, 0, 15, 12, 0, 0) },
    { id: '3', content: 'Read book', createdAt: Date.UTC(2022, 6, 4, 12, 0, 0) },
  ];

  assert.deepEqual(filterNotes(notes, 'groceries').map((n) => n.id), ['1']);
  assert.deepEqual(filterNotes(notes, 'DENTIST').map((n) => n.id), ['2']);
  assert.deepEqual(filterNotes(notes, 'may 21').map((n) => n.id), ['1']);
  assert.deepEqual(filterNotes(notes, '2021').map((n) => n.id), ['2']);
  assert.deepEqual(filterNotes(notes, 'jul 4, 2022').map((n) => n.id), ['3']);
  assert.deepEqual(filterNotes(notes, 'nonexistent'), []);
});
