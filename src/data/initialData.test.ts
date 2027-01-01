import { describe, it, expect } from 'vitest';
import { INITIAL_CLAUSES, INITIAL_FOLDERS, SAMPLE_TEMPLATES } from './initialData';
import { stemsMatch } from '../utils/variableResolver';

const fieldsOf = (text: string) => [...text.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);

describe('sample data for an empty database', () => {
  it('has no Russian text', () => {
    expect(JSON.stringify([INITIAL_CLAUSES, INITIAL_FOLDERS, SAMPLE_TEMPLATES])).not.toMatch(/[ыэъё]/i);
  });

  it('links to folders and clauses that exist', () => {
    const folders = new Set(INITIAL_FOLDERS.map((f) => f.id));
    const clauses = new Set(INITIAL_CLAUSES.map((c) => c.id));
    INITIAL_CLAUSES.forEach((c) => expect(folders.has(c.folderId!), c.name).toBe(true));
    SAMPLE_TEMPLATES.forEach((t) => t.clauseIds.forEach((id) => expect(clauses.has(id), `${t.name}: ${id}`).toBe(true)));
  });

  it.each(SAMPLE_TEMPLATES.map((t) => [t.name, t] as const))('%s: every question and value fills a field of the text', (_, tpl) => {
    const fields = INITIAL_CLAUSES.filter((c) => tpl.clauseIds.includes(c.id)).flatMap((c) => fieldsOf(c.contentRu));
    const names = [...(tpl.questionnaire || []).map((q) => q.affectsVariable), ...Object.keys(tpl.customVariables || {})];
    for (const name of names) {
      if (name) expect(fields.some((f) => f === name || stemsMatch(f, name)), name).toBe(true);
    }
  });
});
