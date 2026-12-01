import { AttributeDef, Clause, FolderNode } from '../types';
import { extractClauseVariablesFromText } from '../utils/clauseFields';

export interface XmlParseResult {
  rootName?: string;
  attributeDefs: AttributeDef[];
  folders: FolderNode[];
  clauses: Clause[];
  stats: {
    totalFolders: number;
    totalClauses: number;
    categories: string[];
    hasEnglish: boolean;
    hasUkrainian: boolean;
    favoritesCount: number;
    withDescriptionCount: number;
    withKeywordsCount: number;
    withAttributesCount: number;
  };
}

/**
 * Normalizes short metadata XML text (names, tags, attributes).
 */
function cleanXmlText(text: string): string {
  if (!text) return '';
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
}

/**
 * Preserves clause body/title markup byte-for-byte (only normalizes CRLF -> LF per Section 5).
 */
function preserveMarkupText(text: string): string {
  if (!text) return '';
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
}

/**
 * Escapes special characters for XML text nodes and attributes.
 */
function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Extracts editable bracket fields excluding [ref:...] and [a|b] choice variants
 */
function extractVariablesFromText(text: string): string[] {
  return extractClauseVariablesFromText(text);
}

/**
 * Extracts multiline text content from an element, preserving paragraphs (<p>, <paragraph>, <line>, <item>)
 */
function extractElementTextWithParagraphs(
  element: Element | null | undefined,
  preserveExact = false
): string {
  if (!element) return '';

  const paragraphs = element.querySelectorAll(':scope > p, :scope > paragraph, :scope > line, :scope > item');
  if (paragraphs && paragraphs.length > 0) {
    const lines: string[] = [];
    paragraphs.forEach((p) => {
      const text = preserveExact
        ? preserveMarkupText(p.textContent || '')
        : cleanXmlText(p.textContent || '');
      if (text) lines.push(text);
    });
    if (lines.length > 0) {
      return lines.join('\n\n');
    }
  }

  return preserveExact
    ? preserveMarkupText(element.textContent || '')
    : cleanXmlText(element.textContent || '');
}

/**
 * Finds the first direct child matching any of the given tag names (case-insensitive).
 */
function findDirectChild(parent: Element, tagNames: string[]): Element | null {
  const targets = new Set(tagNames.map((t) => t.toLowerCase()));
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (targets.has(child.tagName.toLowerCase())) {
      return child;
    }
  }
  return null;
}

/**
 * Comprehensive condition and rule extraction from XML clause element.
 * Supports <condition>, Clause9 expressions, boolean combinators (<and>, <or>, <not>),
 * comparison attributes (<compare var="x" op="==" val="y"/>), and multiple condition tags.
 */
function extractConditionsAndRules(element: Element): {
  conditionRule?: string;
  enabledCondition?: string;
  dependsOnClauseId?: string;
  repeatClauseField?: string;
} {
  const conditionRules: string[] = [];
  const enabledConditions: string[] = [];
  let dependsOnClauseId: string | undefined = undefined;
  let repeatClauseField: string | undefined = undefined;

  // 1. Direct attributes on clause element
  const attrCondition =
    element.getAttribute('condition') ||
    element.getAttribute('condition-rule') ||
    element.getAttribute('conditionRule');
  if (attrCondition) {
    const cleaned = cleanXmlText(attrCondition);
    if (cleaned) conditionRules.push(cleaned);
  }

  const attrEnabled =
    element.getAttribute('enabled') ||
    element.getAttribute('enabled-condition') ||
    element.getAttribute('enabledCondition');
  if (attrEnabled) {
    const cleaned = cleanXmlText(attrEnabled);
    if (cleaned.startsWith('@assigned') || cleaned.startsWith('@enabled')) {
      enabledConditions.push(cleaned);
    } else if (cleaned) {
      conditionRules.push(cleaned);
    }
  }

  const attrIf =
    element.getAttribute('if') ||
    element.getAttribute('when') ||
    element.getAttribute('rule') ||
    element.getAttribute('filter') ||
    element.getAttribute('show-if') ||
    element.getAttribute('showIf') ||
    element.getAttribute('visible-if') ||
    element.getAttribute('visibleIf');
  if (attrIf) {
    const cleaned = cleanXmlText(attrIf);
    if (cleaned) conditionRules.push(cleaned);
  }

  const attrDepends =
    element.getAttribute('depends-on') ||
    element.getAttribute('dependson') ||
    element.getAttribute('dependsOn') ||
    element.getAttribute('depends') ||
    element.getAttribute('parent-clause') ||
    element.getAttribute('parentClause') ||
    element.getAttribute('master-clause') ||
    element.getAttribute('masterClause');
  if (attrDepends) {
    dependsOnClauseId = cleanXmlText(attrDepends);
  }

  const attrRepeat =
    element.getAttribute('repeat') ||
    element.getAttribute('repeat-clause') ||
    element.getAttribute('repeating-list') ||
    element.getAttribute('repeatField') ||
    element.getAttribute('repeat-field');
  if (attrRepeat) {
    repeatClauseField = cleanXmlText(attrRepeat);
  }

  // 2. Recursive parser for structured condition tags
  function parseConditionNode(node: Element): string {
    const tagName = node.tagName.toLowerCase();

    if (tagName === 'and' || tagName === 'all') {
      const subExprs: string[] = [];
      for (let i = 0; i < node.children.length; i++) {
        const sub = parseConditionNode(node.children[i]);
        if (sub) subExprs.push(sub);
      }
      if (subExprs.length > 0) {
        return subExprs.length === 1 ? subExprs[0] : `(${subExprs.join(' && ')})`;
      }
    }

    if (tagName === 'or' || tagName === 'any') {
      const subExprs: string[] = [];
      for (let i = 0; i < node.children.length; i++) {
        const sub = parseConditionNode(node.children[i]);
        if (sub) subExprs.push(sub);
      }
      if (subExprs.length > 0) {
        return subExprs.length === 1 ? subExprs[0] : `(${subExprs.join(' || ')})`;
      }
    }

    if (tagName === 'not') {
      const subExprs: string[] = [];
      for (let i = 0; i < node.children.length; i++) {
        const sub = parseConditionNode(node.children[i]);
        if (sub) subExprs.push(sub);
      }
      if (subExprs.length > 0) {
        return `!(${subExprs.join(' && ')})`;
      }
    }

    const exprAttr =
      node.getAttribute('expr') ||
      node.getAttribute('expression') ||
      node.getAttribute('rule') ||
      node.getAttribute('value') ||
      node.getAttribute('test');
    if (exprAttr) {
      return cleanXmlText(exprAttr);
    }

    const varAttr = node.getAttribute('var') || node.getAttribute('variable') || node.getAttribute('name');
    const opAttr = node.getAttribute('op') || node.getAttribute('operator') || '==';
    const valAttr = node.getAttribute('val') || node.getAttribute('value');
    if (varAttr && valAttr !== null) {
      const formattedVar = varAttr.startsWith('[') ? varAttr : `[${varAttr}]`;
      return `${formattedVar} ${opAttr} '${valAttr}'`;
    }

    return cleanXmlText(node.textContent || '');
  }

  // 3. Scan all relevant child tags
  const conditionTagNames = new Set([
    'condition', 'condition-rule', 'conditionrule', 'conditions',
    'enabled', 'enabled-condition', 'enabledcondition',
    'if', 'when', 'rule', 'rules', 'predicate', 'expression',
    'visibility', 'show-if', 'visible-if', 'filter'
  ]);

  const directChildren = element.children;
  for (let i = 0; i < directChildren.length; i++) {
    const child = directChildren[i];
    const tagName = child.tagName.toLowerCase();

    if (conditionTagNames.has(tagName)) {
      const parsedText = parseConditionNode(child);
      if (parsedText) {
        if (tagName.startsWith('enabled') || parsedText.startsWith('@assigned') || parsedText.startsWith('@enabled')) {
          if (!enabledConditions.includes(parsedText)) {
            enabledConditions.push(parsedText);
          }
        } else {
          if (!conditionRules.includes(parsedText)) {
            conditionRules.push(parsedText);
          }
        }
      }
    } else if (tagName === 'property' || tagName === 'param' || tagName === 'meta') {
      const propName = (child.getAttribute('name') || child.getAttribute('key') || '').toLowerCase();
      if (propName === 'condition' || propName === 'rule' || propName === 'if' || propName === 'when') {
        const val = cleanXmlText(child.textContent || child.getAttribute('value') || '');
        if (val && !conditionRules.includes(val)) {
          conditionRules.push(val);
        }
      } else if (propName === 'enabled' || propName === 'enabledcondition' || propName === 'enabled-condition') {
        const val = cleanXmlText(child.textContent || child.getAttribute('value') || '');
        if (val && !enabledConditions.includes(val)) {
          enabledConditions.push(val);
        }
      } else if (propName === 'dependson' || propName === 'depends-on' || propName === 'parent') {
        dependsOnClauseId = cleanXmlText(child.textContent || child.getAttribute('value') || '');
      } else if (propName === 'repeat' || propName === 'repeatinglist' || propName === 'repeat-field') {
        repeatClauseField = cleanXmlText(child.textContent || child.getAttribute('value') || '');
      }
    } else if (['depends-on', 'dependson', 'parent-clause', 'master-clause'].includes(tagName)) {
      const val = cleanXmlText(child.textContent || child.getAttribute('id') || child.getAttribute('value') || '');
      if (val) dependsOnClauseId = val;
    } else if (['repeat', 'repeating-list', 'repeat-field'].includes(tagName)) {
      const val = cleanXmlText(child.textContent || child.getAttribute('field') || child.getAttribute('name') || '');
      if (val) repeatClauseField = val;
    }
  }

  return {
    conditionRule: conditionRules.length > 0 ? conditionRules.join(' && ') : undefined,
    enabledCondition: enabledConditions.length > 0 ? enabledConditions.join(' && ') : undefined,
    dependsOnClauseId,
    repeatClauseField,
  };
}

/**
 * Extracts <attributes><attr name="..." value="..."/></attributes> into a Record<string, string>.
 */
function extractCustomAttributes(clauseElement: Element): Record<string, string> | undefined {
  const attrsContainer = findDirectChild(clauseElement, ['attributes']);
  if (!attrsContainer) return undefined;

  const result: Record<string, string> = {};
  let count = 0;

  for (let i = 0; i < attrsContainer.children.length; i++) {
    const attrEl = attrsContainer.children[i];
    if (attrEl.tagName.toLowerCase() !== 'attr') continue;
    const name = cleanXmlText(attrEl.getAttribute('name') || '');
    const value = cleanXmlText(attrEl.getAttribute('value') ?? attrEl.textContent ?? '');
    if (name) {
      result[name] = value;
      count++;
    }
  }

  return count > 0 ? result : undefined;
}

/**
 * Parses comma/semicolon-separated list tags (<tag>, <keywords>) cleanly.
 */
function parseDelimitedList(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;]+/)
    .map((item) => cleanXmlText(item))
    .filter(Boolean);
}

/**
 * Parses XML string containing <clauses>, <attribute-defs>, <folder-1>/<folder-2>/<folder-3>, and <clause>
 * matching the exact schema of clauses.xml.
 */
export function parseClausesXml(xmlContent: string): XmlParseResult {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlContent, 'application/xml');

  const parseError = xmlDoc.getElementsByTagName('parsererror');
  if (parseError && parseError.length > 0) {
    throw new Error(`Ошибка разбора XML: ${parseError[0].textContent || 'Некорректный синтаксис XML'}`);
  }

  const folders: FolderNode[] = [];
  const clauses: Clause[] = [];
  const attributeDefs: AttributeDef[] = [];
  const folderIdMap = new Map<string, string>();
  const clauseIdSet = new Set<string>();

  let folderCounter = 1;
  let clauseCounter = 1;

  function getDirectChildText(element: Element, tagNames: string[], preserveExact = false): string {
    const child = findDirectChild(element, tagNames);
    if (!child) return '';
    return extractElementTextWithParagraphs(child, preserveExact);
  }

  /**
   * Старый формат ClauseBuddy: несколько <content level="N"> подряд. Как в Word (CloudSync.ContentText):
   * абзацы превращаются в строки с номерами "1.", "1.1.", "2." по уровням. null — формат не старый.
   */
  function legacyLevelContent(element: Element, tag: string): string | null {
    const nodes: Element[] = [];
    for (let i = 0; i < element.children.length; i++) {
      const ch = element.children[i];
      if (ch.tagName.toLowerCase() === tag) nodes.push(ch);
    }
    if (!nodes.length) return null;
    if (nodes.length === 1 && !nodes[0].hasAttribute('level')) return null;
    const counters: number[] = [];
    return nodes
      .map((n) => {
        const lvl = Math.max(1, parseInt(n.getAttribute('level') || '1', 10) || 1);
        while (counters.length < lvl) counters.push(0);
        counters.length = lvl;
        counters[lvl - 1] += 1;
        for (let k = 0; k < lvl - 1; k++) if (!counters[k]) counters[k] = 1;
        return counters.join('.') + '. ' + (n.textContent || '').trim();
      })
      .join('\n');
  }

  function getDirectChildren(parent: Element): Element[] {
    const result: Element[] = [];
    for (let i = 0; i < parent.children.length; i++) {
      result.push(parent.children[i]);
    }
    return result;
  }

  function isFolderTag(tagName: string): boolean {
    const lower = tagName.toLowerCase();
    return lower.startsWith('folder') || lower === 'category' || lower === 'group' || lower === 'section';
  }

  function isClauseTag(tagName: string): boolean {
    const lower = tagName.toLowerCase();
    return lower === 'clause' || lower === 'item' || lower === 'article' || lower === 'point' || lower === 'rule';
  }

  function extractFolderLevel(tagName: string, fallbackDepth: number): number {
    const match = tagName.toLowerCase().match(/^folder-(\d+)$/);
    if (match) return parseInt(match[1], 10);
    return fallbackDepth;
  }

  const folderSiblingOrder = new Map<string, number>();
  const clauseSiblingOrder = new Map<string, number>();

  function traverseNode(
    node: Element,
    parentFolderId: string,
    currentCategoryName: string,
    depth: number
  ) {
    const children = getDirectChildren(node);

    for (const child of children) {
      const tagName = child.tagName;
      const lowerTag = tagName.toLowerCase();

      if (lowerTag === 'attribute-defs') {
        const defs = getDirectChildren(child);
        for (const defEl of defs) {
          if (defEl.tagName.toLowerCase() === 'attr-def') {
            const name = cleanXmlText(defEl.getAttribute('name') || '');
            const type = cleanXmlText(defEl.getAttribute('type') || 'tag');
            if (name) {
              attributeDefs.push({ name, type });
            }
          }
        }
        continue;
      }

      if (isFolderTag(tagName)) {
        const rawAttrId = child.getAttribute('id') || `folder_${folderCounter++}`;
        const rawId = rawAttrId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || `folder_${folderCounter++}`;
        const folderName =
          child.getAttribute('name') ||
          child.getAttribute('title') ||
          child.getAttribute('label') ||
          `Папка ${folderCounter}`;
        const level = extractFolderLevel(tagName, depth);

        const uniqueFolderId = (folderIdMap.has(rawId) ? `${rawId}_${folderCounter++}` : rawId).slice(0, 128);
        folderIdMap.set(rawId, uniqueFolderId);

        const nextFolderIdx = (folderSiblingOrder.get(parentFolderId) || 0) + 1;
        folderSiblingOrder.set(parentFolderId, nextFolderIdx);

        folders.push({
          id: uniqueFolderId,
          name: cleanXmlText(folderName),
          parentId: parentFolderId,
          order: nextFolderIdx * 1000,
          level,
          rev: 1,
          deleted: false,
          deletedAt: null,
        });

        traverseNode(child, uniqueFolderId, cleanXmlText(folderName), depth + 1);
      } else if (isClauseTag(tagName)) {
        const rawAttrId = child.getAttribute('id') || `clause_${Date.now()}_${clauseCounter++}`;
        let rawId = rawAttrId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || `clause_${Date.now()}_${clauseCounter++}`;
        if (clauseIdSet.has(rawId)) {
          rawId = `${rawId}_${clauseCounter++}`.slice(0, 128);
        }
        clauseIdSet.add(rawId);

        const hasNameAttr = child.hasAttribute('name');
        const clauseName = hasNameAttr
          ? cleanXmlText(child.getAttribute('name') || '')
          : cleanXmlText(child.getAttribute('title') || `Пункт ${clauseCounter++}`);

        // Parse <title>, <title-eng>, <title-uk> preserving exact characters
        const titleRu = getDirectChildText(child, ['title', 'title-ru', 'titleRu', 'titleru'], true);
        const titleEn = getDirectChildText(child, ['title-eng', 'title-en', 'titleEn', 'titleEng'], true);
        const titleUk = getDirectChildText(child, ['title-uk', 'title-ua', 'titleUk'], true);

        // Parse <content>, <content-eng>, <content-uk> byte-for-byte (only \r\n -> \n)
        const contentRu = legacyLevelContent(child, 'content') ?? getDirectChildText(child, ['content', 'content-ru', 'contentRu', 'text', 'body'], true);
        const contentEn = legacyLevelContent(child, 'content-eng') ?? getDirectChildText(child, ['content-eng', 'content-en', 'contentEn', 'text-en'], true);
        const contentUk = getDirectChildText(child, ['content-uk', 'content-ua', 'contentUk', 'text-uk'], true);

        // Parse <favorite>1</favorite> child element OR favorite="..." attribute
        const favoriteChildText = getDirectChildText(child, ['favorite', 'is-favorite', 'isFavorite']).toLowerCase();
        const favoriteAttr = (child.getAttribute('favorite') || '').toLowerCase();
        const favoriteRaw = favoriteChildText || favoriteAttr;
        const isFavorite = favoriteRaw === '1' || favoriteRaw === 'true' || favoriteRaw === 'yes';

        // Parse <rate>, <description>, <comments>
        const rate = getDirectChildText(child, ['rate']) || cleanXmlText(child.getAttribute('rate') || '') || undefined;
        const description = getDirectChildText(child, ['description', 'desc'], true);
        const comments = getDirectChildText(child, ['comments', 'comment', 'notes', 'guidance'], true);

        // Parse <tag> and <keywords>
        const rawTags = getDirectChildText(child, ['tag', 'tags']) || child.getAttribute('tags') || '';
        const tags = parseDelimitedList(rawTags);

        const rawKeywords = getDirectChildText(child, ['keywords', 'keyword']) || child.getAttribute('keywords') || '';
        const keywords = parseDelimitedList(rawKeywords);

        // Parse <attributes><attr name="..." value="..."/></attributes>
        const attributes = extractCustomAttributes(child) || {};

        // Extract <condition> and advanced rules
        const {
          conditionRule,
          enabledCondition,
          dependsOnClauseId,
          repeatClauseField,
        } = extractConditionsAndRules(child);

        // Additional optional attributes
        const rawPos = child.getAttribute('position');
        const position = rawPos === 'very_beginning' || rawPos === 'towards_beginning' ? rawPos : 'default';
        const hideNumber = child.getAttribute('hide-number') === 'true' || child.getAttribute('unnumbered') === 'true';
        const noAutoSubnumbers =
          child.getAttribute('no-auto-subnumbers') === 'true' || child.getAttribute('no-subnumbers') === 'true';

        const allText = `${titleRu} ${contentRu} ${titleEn} ${contentEn} ${titleUk} ${contentUk}`;
        const variables = extractVariablesFromText(allText);

        const nextClauseIdx = (clauseSiblingOrder.get(parentFolderId) || 0) + 1;
        clauseSiblingOrder.set(parentFolderId, nextClauseIdx);

        clauses.push({
          id: rawId,
          name: clauseName,
          category: currentCategoryName || 'Общие положения',
          folderId: parentFolderId,
          order: nextClauseIdx * 1000,
          titleRu,
          titleEn,
          titleUk: titleUk || undefined,
          contentRu,
          contentEn,
          contentUk: contentUk || undefined,
          isFavorite,
          rate,
          description,
          conditionRule,
          enabledCondition,
          dependsOnClauseId,
          repeatClauseField,
          position,
          hideNumber: hideNumber ? true : undefined,
          noAutoSubnumbers: noAutoSubnumbers ? true : undefined,
          variables,
          tags,
          keywords,
          comments,
          attributes,
          showTitle: Boolean(titleRu || titleEn || titleUk),
          level: 1,
          rev: 1,
          deleted: false,
          deletedAt: null,
        });
      } else {
        traverseNode(child, parentFolderId, currentCategoryName, depth);
      }
    }
  }

  const rootElement = xmlDoc.documentElement;
  const rootName = rootElement?.getAttribute('name') || undefined;
  if (rootElement) {
    traverseNode(rootElement, '', 'Общие положения', 1);
  }

  const categoriesSet = new Set<string>();
  let hasEnglish = false;
  let hasUkrainian = false;
  let favoritesCount = 0;
  let withDescriptionCount = 0;
  let withKeywordsCount = 0;
  let withAttributesCount = 0;

  for (const c of clauses) {
    if (c.category) categoriesSet.add(c.category);
    if (c.contentEn || c.titleEn) hasEnglish = true;
    if (c.contentUk || c.titleUk) hasUkrainian = true;
    if (c.isFavorite) favoritesCount++;
    if (c.description) withDescriptionCount++;
    if (c.keywords && c.keywords.length > 0) withKeywordsCount++;
    if (c.attributes && Object.keys(c.attributes).length > 0) withAttributesCount++;
  }

  return {
    rootName,
    attributeDefs,
    folders,
    clauses,
    stats: {
      totalFolders: folders.length,
      totalClauses: clauses.length,
      categories: Array.from(categoriesSet),
      hasEnglish,
      hasUkrainian,
      favoritesCount,
      withDescriptionCount,
      withKeywordsCount,
      withAttributesCount,
    },
  };
}

/**
 * Serializes the current folders and clauses library back into the exact XML structure of clauses.xml:
 * <clauses name="...">
 *   <attribute-defs>...</attribute-defs>
 *   <folder-1 id="..." name="...">
 *     <folder-2 id="..." name="...">
 *       <folder-3 id="..." name="...">
 *         <clause id="..." name="...">
 *           <title/><title-eng/><content/><content-eng/><condition/><rate/><description/><favorite/><tag/><keywords/><comments/><attributes/>
 *         </clause>
 *       </folder-3>
 *     </folder-2>
 *   </folder-1>
 * </clauses>
 */
export function exportClausesToXml(
  folders: FolderNode[],
  clauses: Clause[],
  options?: { rootName?: string; attributeDefs?: AttributeDef[] }
): string {
  const rootName = options?.rootName || 'Boiler Plate';

  // Build attribute definitions list (explicit + auto-discovered from clause.attributes)
  const attrDefMap = new Map<string, string>();
  if (options?.attributeDefs) {
    for (const def of options.attributeDefs) {
      if (def.name) attrDefMap.set(def.name, def.type || 'text');
    }
  }
  for (const clause of clauses) {
    if (!clause.attributes) continue;
    for (const [key, val] of Object.entries(clause.attributes)) {
      if (!attrDefMap.has(key)) {
        const isStarRating = /^[1-5]$/.test(String(val).trim());
        attrDefMap.set(key, isStarRating ? 'stars' : 'text');
      }
    }
  }

  const renderTextTag = (tag: string, value?: string | null): string => {
    if (!value) return `<${tag}/>`;
    return `<${tag}>${escapeXml(value)}</${tag}>`;
  };

  const renderClauseXml = (clause: Clause, indent: string): string => {
    const parts: string[] = [];
    parts.push(`<clause id="${escapeXml(clause.id)}" name="${escapeXml(clause.name ?? '')}">`);
    parts.push(renderTextTag('title', clause.titleRu));
    parts.push(renderTextTag('title-eng', clause.titleEn));
    parts.push(renderTextTag('content', clause.contentRu));
    if (clause.contentEn) {
      parts.push(renderTextTag('content-eng', clause.contentEn));
    }
    parts.push(renderTextTag('condition', clause.conditionRule));
    parts.push(renderTextTag('rate', clause.rate));
    parts.push(renderTextTag('description', clause.description));
    parts.push(`<favorite>${clause.isFavorite ? '1' : '0'}</favorite>`);
    parts.push(renderTextTag('tag', clause.tags && clause.tags.length > 0 ? clause.tags.join(', ') : ''));
    if (clause.keywords && clause.keywords.length > 0) {
      parts.push(renderTextTag('keywords', clause.keywords.join(', ')));
    }
    if (clause.comments) {
      parts.push(renderTextTag('comments', clause.comments));
    }
    if (clause.attributes && Object.keys(clause.attributes).length > 0) {
      const attrsXml = Object.entries(clause.attributes)
        .map(([k, v]) => `<attr name="${escapeXml(k)}" value="${escapeXml(v)}"/>`)
        .join('');
      parts.push(`<attributes>${attrsXml}</attributes>`);
    }
    parts.push('</clause>');
    return `${indent}${parts.join('')}`;
  };

  // Exclude soft-deleted items and sort by order asc, then name asc
  const activeFolders = folders
    .filter((f) => !f.deleted)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.name || '').localeCompare(b.name || '', 'uk'));
  const activeClauses = clauses
    .filter((c) => !c.deleted)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.name || '').localeCompare(b.name || '', 'uk'));

  // Index folders and clauses by parentId / folderId
  const folderById = new Map<string, FolderNode>();
  for (const f of activeFolders) {
    folderById.set(f.id, f);
  }

  const childrenByParent = new Map<string, FolderNode[]>();
  for (const f of activeFolders) {
    const parentKey = f.parentId && folderById.has(f.parentId) ? f.parentId : '';
    const list = childrenByParent.get(parentKey) || [];
    list.push(f);
    childrenByParent.set(parentKey, list);
  }

  const clausesByFolder = new Map<string, Clause[]>();
  for (const c of activeClauses) {
    const fKey = c.folderId && folderById.has(c.folderId) ? c.folderId : '';
    const list = clausesByFolder.get(fKey) || [];
    list.push(c);
    clausesByFolder.set(fKey, list);
  }

  const visitedFolders = new Set<string>();

  const renderFolderXml = (folder: FolderNode, depth: number): string => {
    if (visitedFolders.has(folder.id)) return '';
    visitedFolders.add(folder.id);

    const level = folder.level && folder.level >= 1 ? folder.level : depth;
    const tag = `folder-${level}`;
    const indent = '\t'.repeat(depth);
    const childIndent = '\t'.repeat(depth + 1);

    const childFolders = childrenByParent.get(folder.id) || [];
    const folderClauses = clausesByFolder.get(folder.id) || [];

    const innerLines: string[] = [];
    for (const cf of childFolders) {
      const rendered = renderFolderXml(cf, depth + 1);
      if (rendered) innerLines.push(rendered);
    }
    for (const cl of folderClauses) {
      innerLines.push(renderClauseXml(cl, childIndent));
    }

    if (innerLines.length === 0) {
      return `${indent}<${tag} id="${escapeXml(folder.id)}" name="${escapeXml(folder.name)}"/>`;
    }

    return `${indent}<${tag} id="${escapeXml(folder.id)}" name="${escapeXml(folder.name)}">\n${innerLines.join('\n')}\n${indent}</${tag}>`;
  };

  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(`<clauses name="${escapeXml(rootName)}">`);

  if (attrDefMap.size > 0) {
    const defsXml = Array.from(attrDefMap.entries())
      .map(([name, type]) => `<attr-def name="${escapeXml(name)}" type="${escapeXml(type)}"/>`)
      .join('');
    lines.push(`\t<attribute-defs>${defsXml}</attribute-defs>`);
  }

  const rootFolders = childrenByParent.get('') || [];
  for (const rf of rootFolders) {
    const rendered = renderFolderXml(rf, 1);
    if (rendered) lines.push(rendered);
  }

  // Export any orphan clauses not assigned to an existing folder
  const orphanClauses = clausesByFolder.get('') || [];
  if (orphanClauses.length > 0) {
    lines.push('\t<folder-1 id="unassigned" name="Без папки">');
    for (const cl of orphanClauses) {
      lines.push(renderClauseXml(cl, '\t\t'));
    }
    lines.push('\t</folder-1>');
  }

  lines.push('</clauses>');
  return lines.join('\n');
}
