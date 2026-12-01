/**
 * Синтаксис пунктов ClauseBuddy — точный перенос clause-parser.js из Word-надстройки,
 * чтобы пункт выглядел и разбирался одинаково в вебе и в Word.
 *
 * Строка пункта:
 *   1.  1.1.  1.1.1.   нумерация (уровень = глубина номера); повтор номера подряд — абзац-продолжение
 *   * ** ***           маркеры (уровни 2, 3, 4)
 *   а) б)  a) b)       буквенный список (уровень 2)
 *   і. іі.  i. ii.     римский список (уровень 3)
 *   <b> <i> <u> <sup>  форматирование
 *   [слово]            поле;  [a|b] и [Компанія[ТОВ|ПАТ]] — поле с вариантами;  [ref:...] — перекрёстная ссылка
 *   | a | > | ^ |      строки таблицы: ">" — объединить с левой ячейкой, "^" — с верхней
 *
 * Хранение (Firestore, как пишет Word): titleRu/contentRu — основной язык (в Word он называется
 * «Українська»), titleEn/contentEn — English. titleUk/contentUk Word не читает.
 */

// ----------------------------------------------------------------- строки
export type LinePrefixType = 'number' | 'bullet' | 'alpha' | 'roman' | 'none';

export interface ParsedLine {
  level: number;            // 1..4
  prefixType: LinePrefixType;
  prefixText: string;       // что показать перед текстом ('' — без префикса)
  rawNum: string;           // "1.2." для нумерованных строк
  cleanText: string;        // текст без префикса
  isContinuation: boolean;  // повтор номера предыдущей строки
}

const BULLETS = ['•', '○', '▪', '▫'];

export function parseLine(line: string, lastNum: string, hasActiveTitle = false, isNumbered = true): ParsedLine | null {
  const trimmed = line.replace(/^\s+|\s+$/g, '');
  if (trimmed === '') return null;

  const bulletMatch = trimmed.match(/^(\*{1,5})\s+(.*)$/);
  const numMatch = trimmed.match(/^(\d+(?:\.\d+)*\.)\s+(.*)$/);
  const romanMatch = trimmed.match(/^((?:i{1,3}|iv|v|vi{0,3}|ix|x|і{1,3}|іv|v|vі{0,3}|іx|x)[.)])\s+(.*)$/i);
  const alphaMatch = trimmed.match(/^([a-zа-яіїєґ][.)])\s+(.*)$/i);

  let lvl = 1;
  let prefixType: LinePrefixType = 'none';
  let prefixText = '';
  let cleanText = trimmed;
  let rawNum = '';
  let isContinuation = false;

  if (bulletMatch) {
    const starCount = bulletMatch[1].length;
    lvl = starCount + 1;
    prefixType = 'bullet';
    cleanText = bulletMatch[2];
    prefixText = BULLETS[Math.min(starCount - 1, 3)];
  } else if (romanMatch) {
    lvl = 3;
    prefixType = 'roman';
    prefixText = romanMatch[1];
    cleanText = romanMatch[2];
  } else if (alphaMatch) {
    lvl = 2;
    prefixType = 'alpha';
    prefixText = alphaMatch[1];
    cleanText = alphaMatch[2];
  } else if (numMatch) {
    rawNum = numMatch[1];
    cleanText = numMatch[2];
    lvl = rawNum.split('.').filter((p) => p.length > 0).length;
    prefixType = 'number';
    const displayNum = hasActiveTitle ? '1.' + rawNum : rawNum;
    if (rawNum === lastNum) {
      isContinuation = true;
      prefixText = '';
    } else {
      prefixText = displayNum;
    }
  }

  return {
    level: Math.min(lvl, 4),
    prefixType,
    prefixText: isNumbered ? prefixText : '',
    rawNum,
    cleanText,
    isContinuation,
  };
}

// ----------------------------------------------------------------- поля и ссылки
export type BracketSegment =
  | { type: 'text'; raw: string }
  | { type: 'ph' | 'ref'; raw: string; inner: string };

/** Текст -> обычный текст, поля [..] и ссылки [ref:..] с учётом вложенных скобок. */
export function scanBrackets(text: string): BracketSegment[] {
  const segs: BracketSegment[] = [];
  const n = text.length;
  let i = 0;
  let start = 0;
  while (i < n) {
    if (text.charAt(i) === '[') {
      let depth = 0;
      let j = i;
      for (; j < n; j++) {
        const ch = text.charAt(j);
        if (ch === '[') depth++;
        else if (ch === ']') {
          depth--;
          if (depth === 0) break;
        }
      }
      if (j < n && j > i + 1) {
        if (i > start) segs.push({ type: 'text', raw: text.substring(start, i) });
        const inner = text.substring(i + 1, j);
        segs.push({ type: /^ref:/i.test(inner) ? 'ref' : 'ph', raw: text.substring(i, j + 1), inner });
        i = j + 1;
        start = i;
        continue;
      }
    }
    i++;
  }
  if (start < n) segs.push({ type: 'text', raw: text.substring(start) });
  return segs;
}

export interface FieldOption {
  label: string;
  children?: FieldOption[];
}

/** Варианты поля: "Mr.|Mrs.|Компанія[ТОВ|ПАТ]". Пустой массив — обычное поле. */
export function parseOptions(inner: string): FieldOption[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    const ch = inner.charAt(i);
    if (ch === '[') depth++;
    if (ch === ']') depth--;
    if (ch === '|' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  const hasSub = parts.some((p) => /\[.*\]\s*$/.test(p));
  if (parts.length < 2 && !hasSub) return [];
  const opts: FieldOption[] = [];
  for (const part of parts) {
    const p = part.replace(/^\s+|\s+$/g, '');
    const b = p.indexOf('[');
    if (b > 0 && p.charAt(p.length - 1) === ']') {
      const subs = parseOptions(p.substring(b + 1, p.length - 1) + '|');
      opts.push({ label: p.substring(0, b).replace(/\s+$/, ''), children: subs });
    } else if (p !== '') {
      opts.push({ label: p });
    }
  }
  return opts;
}

/** Подпись поля для показа: варианты через " / ". */
export function placeholderLabel(inner: string): string {
  const opts = parseOptions(inner);
  if (!opts.length) return inner;
  return opts.map((o) => o.label).join(' / ');
}

export function isChoiceField(inner: string): boolean {
  return parseOptions(inner).length > 0;
}

/** Все поля текста в порядке появления (без повторов); ссылки [ref:..] и [#..] не входят. */
export function fieldsOf(text: string, includeChoices = true): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of String(text || '').split('\n')) {
    const cells = isTableLine(line) ? splitCells(line) : [line];
    for (const cell of cells) {
      for (const s of scanBrackets(cell)) {
        if (s.type !== 'ph') continue;
        const w = s.inner.trim();
        if (!w || w.startsWith('#')) continue;
        if (!includeChoices && isChoiceField(w)) continue;
        if (!seen.has(w)) {
          seen.add(w);
          out.push(w);
        }
      }
    }
  }
  return out;
}

/** Убирает теги <b> <i> <u> <sup> (для чистого текста). */
export function stripTags(text: string): string {
  return String(text || '').replace(/<\/?(?:b|i|u|sup)>/gi, '');
}

// ----------------------------------------------------------------- таблицы
export interface TableCell {
  text: string;
  colspan: number;
  rowspan: number;
  covered: boolean;
  mark: '' | '>' | '^';
  owner?: { r: number; c: number };
}

export interface ParsedTable {
  rows: number;
  cols: number;
  cells: TableCell[][];
}

export function isTableLine(line: string): boolean {
  return /^\s*\|/.test(line || '') && !/^\s*\|{3,}\s*$/.test(line || '');
}

export function splitCells(line: string): string[] {
  let t = String(line).replace(/^\s+|\s+$/g, '');
  const cells: string[] = [];
  let cur = '';
  let depth = 0;
  if (t.charAt(0) === '|') t = t.substring(1);
  for (let i = 0; i < t.length; i++) {
    const ch = t.charAt(i);
    if (ch === '[') depth++;
    else if (ch === ']' && depth > 0) depth--;
    if (ch === '|' && depth === 0) {
      cells.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur.replace(/\s+/g, '') !== '' || !cells.length) cells.push(cur); // хвостовой "|" не создаёт ячейку
  return cells.map((c) => c.replace(/^\s+|\s+$/g, ''));
}

/** Строки таблицы -> сетка с объединениями (как в Word-надстройке). */
export function parseTable(lines: string[]): ParsedTable {
  const grid = lines.map(splitCells);
  const cols = Math.max(1, ...grid.map((r) => r.length));
  const cells: TableCell[][] = grid.map((row) =>
    Array.from({ length: cols }, (_, c) => {
      const t = c < row.length ? row[c] : '';
      return { text: t, colspan: 1, rowspan: 1, covered: false, mark: (t === '>' || t === '^' ? t : '') as TableCell['mark'] };
    })
  );
  const owned: (false | { r: number; c: number })[][] = cells.map((row) => row.map(() => false as const));
  for (let r = 0; r < cells.length; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = cells[r][c];
      const own = owned[r][c];
      if (own) {
        cell.covered = true;
        cell.owner = own;
        continue;
      }
      if (cell.mark) cell.text = ''; // ">"/"^" без владельца — пустая ячейка
      let k = c + 1;
      while (k < cols && cells[r][k].mark === '>' && !owned[r][k]) {
        cell.colspan++;
        k++;
      }
      let m = r + 1;
      while (m < cells.length && cells[m][c].mark === '^' && !owned[m][c]) {
        let ok = true;
        for (k = 1; k < cell.colspan; k++) if (cells[m][c + k].mark !== '>' || owned[m][c + k]) ok = false;
        if (!ok) break;
        cell.rowspan++;
        m++;
      }
      for (m = r; m < r + cell.rowspan; m++)
        for (k = c; k < c + cell.colspan; k++) if (m !== r || k !== c) owned[m][k] = { r, c };
    }
  }
  return { rows: cells.length, cols, cells };
}

export type BodyBlock =
  | { type: 'line'; line: string; index: number }
  | { type: 'table'; lines: string[]; table: ParsedTable; index: number };

/** Текст пункта -> строки и таблицы. */
export function blocks(text: string): BodyBlock[] {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const out: BodyBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    if (isTableLine(lines[i])) {
      const start = i;
      const tl: string[] = [];
      while (i < lines.length && isTableLine(lines[i])) tl.push(lines[i++]);
      out.push({ type: 'table', lines: tl, table: parseTable(tl), index: start });
    } else {
      out.push({ type: 'line', line: lines[i], index: i });
      i++;
    }
  }
  return out;
}

/** Есть ли в тексте строки с явной нумерацией/маркерами ClauseBuddy ("1.", "1.1.", "*", "а)", "і."). */
export function hasClauseBuddyPrefixes(text: string): boolean {
  return blocks(text).some((b) => {
    if (b.type !== 'line') return false;
    const p = parseLine(b.line, '');
    return !!p && p.prefixType !== 'none';
  });
}

/**
 * Номер строки в договоре: номер пункта + номер строки ("3" + "1.2." -> "3.1.2.").
 * Без номера пункта — как в карточке ("1.2.").
 */
export function composeNumber(clauseNum: string | undefined, rawNum: string): string {
  if (!clauseNum) return rawNum;
  const base = clauseNum.replace(/\.$/, '');
  return base + '.' + rawNum;
}

// ----------------------------------------------------------------- поиск (как в библиотеке Word)
/** Сравнение без регистра, ё = е (как cbFold в Word). */
export function fold(s: string): string {
  return String(s || '').toLowerCase().replace(/ё/g, 'е');
}

/** Где искать — как список «везде / в названиях / в тексте» в Word. */
export type SearchScope = 'all' | 'name' | 'text';

export function clauseHaystack(
  c: { name?: string; titleRu?: string; titleEn?: string; contentRu?: string; contentEn?: string; keywords?: string[] | string; description?: string },
  scope: SearchScope = 'all'
): string {
  const kw = Array.isArray(c.keywords) ? c.keywords.join(', ') : c.keywords || '';
  if (scope === 'name') return [c.name, c.titleRu, c.titleEn, kw].join(' \n ');
  if (scope === 'text') return [c.contentRu, c.contentEn].join(' \n ');
  return [c.name, c.titleRu, c.titleEn, c.contentRu, c.contentEn, kw, c.description].join(' \n ');
}

export interface SearchQuery {
  words: string[];
  phrases: string[];
  excludes: string[];
}

/** "слово "точная фраза" -исключить" */
export function parseQuery(q: string): SearchQuery {
  const res: SearchQuery = { words: [], phrases: [], excludes: [] };
  const s = fold(q).replace(/"([^"]+)"/g, (_m, p: string) => {
    if (p.trim()) res.phrases.push(p.trim());
    return ' ';
  });
  for (const part of s.split(/\s+/)) {
    const w = part.replace(/"/g, '');
    if (!w) continue;
    if (w.charAt(0) === '-' && w.length > 1) res.excludes.push(w.substring(1));
    else res.words.push(w);
  }
  return res;
}

export function queryIsEmpty(q: SearchQuery): boolean {
  return !q.words.length && !q.phrases.length;
}

export function matchesQuery(haystack: string, q: SearchQuery): boolean {
  const h = fold(haystack);
  for (const w of q.words) if (h.indexOf(w) < 0) return false;
  for (const p of q.phrases) if (h.indexOf(p) < 0) return false;
  for (const x of q.excludes) if (h.indexOf(x) >= 0) return false;
  return true;
}

/** Регулярное выражение для подсветки найденного. */
export function highlightRegex(q: SearchQuery): RegExp | null {
  const parts = [...q.words, ...q.phrases]
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/е/g, '[её]').replace(/\s+/g, '\\s+'));
  if (!parts.length) return null;
  return new RegExp('(' + parts.join('|') + ')', 'gi');
}

/**
 * Номер строки "1.", "1.1." пункта в договоре — как при вставке в Word:
 *  - у пункта есть заголовок (он получает номер N): "1." -> "N.1.", "1.1." -> "N.1.1.";
 *  - без заголовка строки сами становятся пунктами уровня пункта: "1." -> "N.", "2." -> "N+1.", "1.1." -> "N.1.".
 * Без номера пункта — как в карточке (rawNum).
 */
export function contractLineNumber(rawNum: string, clauseNum: string | undefined, hasTitle: boolean): string {
  if (!clauseNum) return rawNum;
  const base = clauseNum.replace(/\.$/, '');
  if (hasTitle) return `${base}.${rawNum}`;
  const parts = rawNum.split('.').filter(Boolean).map((x) => parseInt(x, 10) || 1);
  const baseParts = base.split('.').map((x) => parseInt(x, 10) || 0);
  const last = baseParts.pop() || 0;
  return [...baseParts, last + parts[0] - 1, ...parts.slice(1)].join('.') + '.';
}

/** Нумерованные строки текста ("1.", "1.1."): глубина и признак продолжения — для счётчиков нумерации договора. */
export function numberedLines(text: string): { depth: number; first: number; continuation: boolean }[] {
  const out: { depth: number; first: number; continuation: boolean }[] = [];
  let lastNum = '';
  for (const b of blocks(text)) {
    if (b.type !== 'line') continue;
    const p = parseLine(b.line, lastNum);
    if (!p || p.prefixType !== 'number') continue;
    if (!p.isContinuation) lastNum = p.rawNum;
    const parts = p.rawNum.split('.').filter(Boolean);
    out.push({ depth: parts.length, first: parseInt(parts[0], 10) || 1, continuation: p.isContinuation });
  }
  return out;
}

/** Текст -> куски: теги <b>/<i>/<u>/<sup>/<strong>/<em>, поля [..] (с вложенными скобками) и обычный текст. */
export function splitInline(text: string): string[] {
  const out: string[] = [];
  for (const sg of scanBrackets(text || '')) {
    if (sg.type === 'text') {
      for (const p of sg.raw.split(/(<\/?(?:b|strong|i|em|u|sup)>)/gi)) if (p) out.push(p);
    } else out.push(sg.raw);
  }
  return out;
}
