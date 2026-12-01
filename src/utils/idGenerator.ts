import { Clause } from '../types';

const LOWER_ALNUM = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Generates a cryptographically random lowercase [a-z0-9] ID of 12–20 chars (default 16),
 * complying with ClauseBuddy <-> Firestore spec Section 2.
 */
export function generateRandomDocId(
  length = 16,
  existingIds?: string[] | Set<string>
): string {
  const existingSet = existingIds instanceof Set
    ? existingIds
    : (existingIds ? new Set(existingIds) : null);

  const safeLen = Math.min(20, Math.max(12, length));
  let newId = '';

  do {
    const bytes = new Uint8Array(safeLen);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < safeLen; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    let id = '';
    for (let i = 0; i < safeLen; i++) {
      id += LOWER_ALNUM[bytes[i] % LOWER_ALNUM.length];
    }
    newId = id;
  } while (existingSet && existingSet.has(newId));

  return newId;
}

/**
 * Generates a unique clause ID.
 * - Library clauses ('c'): random 16-char [a-z0-9] string per Section 2.
 * - Ad-hoc document-only clauses ('adhoc'): 'adhoc-<random>' so local document code detects ad-hoc state.
 */
export function generateUniqueClauseId(
  prefix: 'c' | 'adhoc' = 'c',
  existingIds?: string[] | Set<string>
): string {
  if (prefix === 'adhoc') {
    const rand = generateRandomDocId(12);
    return `adhoc-${rand}`;
  }
  return generateRandomDocId(16, existingIds);
}

/**
 * Ensures all clauses in a collection have distinct, guaranteed unique IDs.
 * If a clause is missing an ID or has a duplicate, it gets assigned a fresh unique ID.
 */
export function ensureUniqueClauseIds(
  clauses: Clause[],
  existingPool?: Set<string>
): Clause[] {
  const seenIds = new Set<string>(existingPool || []);

  return clauses.map(clause => {
    let currentId = clause.id;
    if (!currentId || seenIds.has(currentId)) {
      currentId = generateUniqueClauseId(clause.isAdHoc ? 'adhoc' : 'c', seenIds);
    }
    seenIds.add(currentId);

    return {
      ...clause,
      id: currentId
    };
  });
}
