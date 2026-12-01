import { ContractDocument } from '../types';
import { resolveDocumentText, getExpandedRenderedClauses, resolveVariableValue, evaluateInlineConditions, formatListsWithAndOr } from '../utils/variableResolver';
import { getHierarchicalNumber, getClauseTitle, formatContentWithSubnumbers, isClauseTitleVisible } from '../utils/numbering';
import { isPipeTableLine, buildTableMatrix } from '../utils/clauseTables';
import JSZip from 'jszip';
import {
  Document,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  ShadingType,
  VerticalMergeType,
  Packer,
  XmlComponent,
  type ParagraphChild
} from 'docx';

export interface DocxExportOptions {
  exportAsContentControls?: boolean;
  includeQuestionnairePage?: boolean;
  includeDisabled?: boolean;
}

/**
 * Strips XML 1.0 illegal control characters (e.g. vertical tab \x0B from Word Shift+Enter)
 * and inline bookmark anchors ({#...}) so Word never rejects or truncates exported paragraphs.
 */
function sanitizeXmlText(str: string): string {
  if (!str) return '';
  return str
    .replace(/\{#[a-zA-Z0-9_\-]+\}/g, '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

/**
 * Ensures an array of TableCell children ends with a Paragraph (required by OOXML when a cell contains a nested Table).
 */
function ensureCellEndsWithParagraph(blocks: (Paragraph | Table)[], fallbackSize: number = 22): (Paragraph | Table)[] {
  if (blocks.length === 0) {
    return [new Paragraph({ children: [new TextRun({ text: '', size: fallbackSize, font: 'Times New Roman' })] })];
  }
  const last = blocks[blocks.length - 1];
  if (last instanceof Table) {
    return [
      ...blocks,
      new Paragraph({ spacing: { before: 0, after: 0 }, children: [new TextRun({ text: '', size: 2, font: 'Times New Roman' })] }),
    ];
  }
  return blocks;
}

export const CUSTOM_XML_STORE_ITEM_ID = '{E5652514-A287-434F-8408-726488734299}';
export const CUSTOM_XML_NS_URI = 'http://schemas.clause9.com/variables';

/**
 * Custom Word OpenXML Structured Document Tag (Content Control / SDT) element
 * with Custom XML 2-way data binding (w:dataBinding), so all Content Controls
 * referencing the same variable key update simultaneously in Microsoft Word.
 */
export class SdtRun extends XmlComponent {
  constructor(
    alias: string,
    tag: string,
    text: string,
    isBold: boolean = false,
    isItalic: boolean = false,
    isUnderline: boolean = false,
    defaultSize: number = 24
  ) {
    super('w:sdt');

    const rPrChildren: XmlComponent[] = [
      new (class extends XmlComponent {
        constructor() {
          super('w:rFonts');
          this.root.push({
            _attr: {
              'w:ascii': 'Times New Roman',
              'w:hAnsi': 'Times New Roman',
              'w:cs': 'Times New Roman'
            }
          });
        }
      })(),
      new (class extends XmlComponent {
        constructor() {
          super('w:sz');
          this.root.push({ _attr: { 'w:val': defaultSize } });
        }
      })(),
      new (class extends XmlComponent {
        constructor() {
          super('w:szCs');
          this.root.push({ _attr: { 'w:val': defaultSize } });
        }
      })(),
      new (class extends XmlComponent {
        constructor() {
          super('w:highlight');
          this.root.push({ _attr: { 'w:val': 'yellow' } });
        }
      })()
    ];

    if (isBold) {
      rPrChildren.push(new (class extends XmlComponent { constructor() { super('w:b'); } })());
    }
    if (isItalic) {
      rPrChildren.push(new (class extends XmlComponent { constructor() { super('w:i'); } })());
    }
    if (isUnderline) {
      rPrChildren.push(new (class extends XmlComponent { constructor() { super('w:u'); this.root.push({ _attr: { 'w:val': 'single' } }); } })());
    }

    const sdtPr = new (class extends XmlComponent {
      constructor() {
        super('w:sdtPr');
        this.root.push(
          new (class extends XmlComponent {
            constructor() {
              super('w:alias');
              this.root.push({ _attr: { 'w:val': alias || tag } });
            }
          })(),
          new (class extends XmlComponent {
            constructor() {
              super('w:tag');
              this.root.push({ _attr: { 'w:val': tag } });
            }
          })(),
          new (class extends XmlComponent {
            constructor() {
              super('w:id');
              this.root.push({ _attr: { 'w:val': Math.floor(Math.random() * 1000000000) } });
            }
          })(),
          new (class extends XmlComponent {
            constructor() {
              super('w:dataBinding');
              const safeTag = (tag || '').replace(/'/g, '');
              this.root.push({
                _attr: {
                  'w:prefixMappings': `xmlns:ns0='${CUSTOM_XML_NS_URI}'`,
                  'w:xpath': `/ns0:variables[1]/ns0:variable[@name='${safeTag}'][1]`,
                  'w:storeItemID': CUSTOM_XML_STORE_ITEM_ID
                }
              });
            }
          })(),
          new (class extends XmlComponent {
            constructor() {
              super('w:text');
            }
          })()
        );
      }
    })();

    const sdtContent = new (class extends XmlComponent {
      constructor() {
        super('w:sdtContent');
        const run = new (class extends XmlComponent {
          constructor() {
            super('w:r');
            const rPr = new (class extends XmlComponent {
              constructor() {
                super('w:rPr');
                this.root.push(...rPrChildren);
              }
            })();
            const t = new (class extends XmlComponent {
              constructor() {
                super('w:t');
                this.root.push({ _attr: { 'xml:space': 'preserve' } });
                this.root.push(text);
              }
            })();
            this.root.push(rPr, t);
          }
        })();
        this.root.push(run);
      }
    })();

    this.root.push(sdtPr, sdtContent);
  }
}

export function exportDocumentToJson(doc: ContractDocument) {
  const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
    JSON.stringify(doc, null, 2)
  )}`;
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', jsonString);
  downloadAnchor.setAttribute('download', `${doc.title.replace(/\s+/g, '_')}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

/**
 * SdtRun is a custom XmlComponent that docx serializes correctly at runtime,
 * but it is not part of docx's ParagraphChild union. Cast it in one place.
 */
function sdtAsParagraphChild(run: SdtRun): ParagraphChild {
  return run as unknown as ParagraphChild;
}

function parseHtmlFormattedLineToTextRuns(
  line: string,
  defaultSize: number = 24,
  asContentControls: boolean = false,
  doc?: ContractDocument
): ParagraphChild[] {
  const safeLine = sanitizeXmlText(line);
  const tagRegex = /(<\/?(?:b|strong|i|em|u|sup)>)/gi;
  const parts = safeLine.split(tagRegex);
  const runs: ParagraphChild[] = [];
  let isBold = false;
  let isItalic = false;
  let isUnderline = false;
  let isSup = false;

  for (const part of parts) {
    if (!part) continue;
    const lower = part.toLowerCase();
    if (lower === '<b>' || lower === '<strong>') {
      isBold = true;
    } else if (lower === '</b>' || lower === '</strong>') {
      isBold = false;
    } else if (lower === '<i>' || lower === '<em>') {
      isItalic = true;
    } else if (lower === '</i>' || lower === '</em>') {
      isItalic = false;
    } else if (lower === '<u>') {
      isUnderline = true;
    } else if (lower === '</u>') {
      isUnderline = false;
    } else if (lower === '<sup>') {
      isSup = true;
    } else if (lower === '</sup>') {
      isSup = false;
    } else {
      if (asContentControls && doc && /\[([^\]]+)\]/.test(part)) {
        const tokenRegex = /(\[([^\]]+)\])/g;
        let lastIdx = 0;
        let match: RegExpExecArray | null;

        while ((match = tokenRegex.exec(part)) !== null) {
          if (match.index > lastIdx) {
            const textBefore = part.substring(lastIdx, match.index);
            if (textBefore) {
              runs.push(
                new TextRun({
                  text: textBefore,
                  bold: isBold,
                  italics: isItalic,
                  underline: isUnderline ? {} : undefined,
                  superScript: isSup || undefined,
                  size: defaultSize,
                  font: 'Times New Roman'
                })
              );
            }
          }

          const rawVarToken = match[1]; // e.g. "[Сумма]"
          const varKey = match[2].trim(); // e.g. "Сумма"

          // Check if this variable has a resolved value
          const resolvedVal = resolveVariableValue(varKey, doc.customVariables, doc);
          const displayVal = sanitizeXmlText((resolvedVal !== undefined && resolvedVal !== '') ? resolvedVal : rawVarToken);

          runs.push(
            sdtAsParagraphChild(
              new SdtRun(
                sanitizeXmlText(varKey),
                sanitizeXmlText(varKey),
                displayVal,
                isBold,
                isItalic,
                isUnderline,
                defaultSize
              )
            )
          );

          lastIdx = tokenRegex.lastIndex;
        }

        if (lastIdx < part.length) {
          const tail = part.substring(lastIdx);
          if (tail) {
            runs.push(
              new TextRun({
                text: tail,
                bold: isBold,
                italics: isItalic,
                underline: isUnderline ? {} : undefined,
                superScript: isSup || undefined,
                size: defaultSize,
                font: 'Times New Roman'
              })
            );
          }
        }
      } else {
        runs.push(
          new TextRun({
            text: part,
            bold: isBold,
            italics: isItalic,
            underline: isUnderline ? {} : undefined,
            superScript: isSup || undefined,
            size: defaultSize,
            font: 'Times New Roman'
          })
        );
      }
    }
  }

  if (runs.length === 0) {
    runs.push(new TextRun({ text: '', size: defaultSize, font: 'Times New Roman' }));
  }

  return runs;
}

export async function exportDocumentToDocx(
  doc: ContractDocument,
  options: DocxExportOptions = {}
): Promise<void> {
  const asContentControls = Boolean(options.exportAsContentControls);
  const includeQuestionnaire = Boolean(options.includeQuestionnairePage);
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const noBorders = {
    top: noBorder,
    bottom: noBorder,
    left: noBorder,
    right: noBorder,
    insideHorizontal: noBorder,
    insideVertical: noBorder,
  };

  const tableBorder = { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB' };
  const standardTableBorders = {
    top: tableBorder,
    bottom: tableBorder,
    left: tableBorder,
    right: tableBorder,
    insideHorizontal: tableBorder,
    insideVertical: tableBorder,
  };

  /**
   * Converts consecutive ClauseBuddy pipe-table rows into a real Word Table
   * with borders, colSpan (>), verticalMerge (^), and subtle header shading on row 0.
   */
  const buildDocxPipeTable = (tableLines: string[], fontSize: number): Table => {
    const matrix = buildTableMatrix(tableLines);
    const colCount = Math.max(1, matrix[0]?.length || 1);

    const rows = matrix.map((row, rIdx) => {
      const cells: TableCell[] = [];
      row.forEach((cell) => {
        if (cell.isHorizontalMergeSkip) return;

        const widthPercent = Math.round((cell.colSpan / colCount) * 100);
        const verticalMerge = cell.isVerticalMergeContinuation
          ? VerticalMergeType.CONTINUE
          : cell.rowSpan > 1
            ? VerticalMergeType.RESTART
            : undefined;

        const cellRuns = cell.isVerticalMergeContinuation
          ? [new TextRun({ text: '', size: fontSize, font: 'Times New Roman' })]
          : parseHtmlFormattedLineToTextRuns(
              cell.text,
              fontSize,
              asContentControls,
              doc
            );

        cells.push(
          new TableCell({
            width: { size: widthPercent, type: WidthType.PERCENTAGE },
            columnSpan: cell.colSpan > 1 ? cell.colSpan : undefined,
            verticalMerge,
            borders: standardTableBorders,
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 20, after: 20, line: 240 },
                children: cellRuns,
              }),
            ],
          })
        );
      });

      return new TableRow({
        children: cells,
      });
    });

    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: standardTableBorders,
      rows,
    });
  };

  const childrenElements: (Paragraph | Table)[] = [];

  // 0. OPTIONAL QUESTIONNAIRE / PARAMETERS PAGE (VARIANT 1)
  if (includeQuestionnaire) {
    // Collect all variables to show in the questionnaire table
    const questionnaireVariables = new Map<string, string>();

    // Add existing customVariables
    if (doc.customVariables) {
      Object.entries(doc.customVariables).forEach(([k, v]) => {
        questionnaireVariables.set(k, String(v ?? ''));
      });
    }

    // Scan clauses for any template variables
    const varPattern = /\[([^\]]+)\]/g;
    doc.clauses.forEach(cl => {
      const matchRu = cl.contentRu?.matchAll(varPattern);
      if (matchRu) {
        for (const m of matchRu) {
          const varKey = m[1].trim();
          if (!questionnaireVariables.has(varKey)) {
            const resolved = resolveVariableValue(varKey, doc.customVariables, doc);
            questionnaireVariables.set(varKey, resolved !== undefined ? resolved : m[0]);
          }
        }
      }
      const matchEn = cl.contentEn?.matchAll(varPattern);
      if (matchEn) {
        for (const m of matchEn) {
          const varKey = m[1].trim();
          if (!questionnaireVariables.has(varKey)) {
            const resolved = resolveVariableValue(varKey, doc.customVariables, doc);
            questionnaireVariables.set(varKey, resolved !== undefined ? resolved : m[0]);
          }
        }
      }
    });

    childrenElements.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 120 },
        children: [
          new TextRun({
            text: 'ОПРОСНИК / ПАРАМЕТРЫ ДОГОВОРА',
            bold: true,
            size: 26, // 13pt
            font: 'Times New Roman'
          })
        ]
      }),
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 40, after: 140 },
        children: [
          new TextRun({
            text: 'Инструкция: Заполните или измените значения в правой колонке таблицы ниже. Благодаря встроенной привязке (XML DataBinding) все измененные данные автоматически обновятся в соответствующих пунктах договора на следующих страницах.',
            italics: true,
            size: 20, // 10pt
            font: 'Times New Roman',
            color: '4B5563'
          })
        ]
      })
    );

    const questionTableRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        children: [
          new TableCell({
            width: { size: 40, type: WidthType.PERCENTAGE },
            borders: standardTableBorders,
            shading: { fill: 'F3F4F6' },
            children: [
              new Paragraph({
                spacing: { before: 80, after: 80 },
                children: [
                  new TextRun({
                    text: 'Параметр / Переменная',
                    bold: true,
                    size: 20,
                    font: 'Times New Roman'
                  })
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: 60, type: WidthType.PERCENTAGE },
            borders: standardTableBorders,
            shading: { fill: 'F3F4F6' },
            children: [
              new Paragraph({
                spacing: { before: 80, after: 80 },
                children: [
                  new TextRun({
                    text: 'Значение (поле ввода Content Control)',
                    bold: true,
                    size: 20,
                    font: 'Times New Roman'
                  })
                ]
              })
            ]
          })
        ]
      })
    ];

    if (questionnaireVariables.size === 0) {
      questionTableRows.push(
        new TableRow({
          children: [
            new TableCell({
              width: { size: 40, type: WidthType.PERCENTAGE },
              borders: standardTableBorders,
              children: [
                new Paragraph({
                  spacing: { before: 60, after: 60 },
                  children: [new TextRun({ text: 'Переменные не обнаружены', size: 20, font: 'Times New Roman' })]
                })
              ]
            }),
            new TableCell({
              width: { size: 60, type: WidthType.PERCENTAGE },
              borders: standardTableBorders,
              children: [
                new Paragraph({
                  spacing: { before: 60, after: 60 },
                  children: [new TextRun({ text: '—', size: 20, font: 'Times New Roman' })]
                })
              ]
            })
          ]
        })
      );
    } else {
      questionnaireVariables.forEach((val, key) => {
        const displayVal = val !== '' ? val : `[${key}]`;
        const valueCellChild = asContentControls
          ? sdtAsParagraphChild(new SdtRun(key, key, displayVal, false, false, false, 20))
          : new TextRun({ text: displayVal, size: 20, font: 'Times New Roman' });

        questionTableRows.push(
          new TableRow({
            children: [
              new TableCell({
                width: { size: 40, type: WidthType.PERCENTAGE },
                borders: standardTableBorders,
                children: [
                  new Paragraph({
                    spacing: { before: 60, after: 60 },
                    children: [
                      new TextRun({
                        text: key,
                        bold: true,
                        size: 20,
                        font: 'Times New Roman'
                      })
                    ]
                  })
                ]
              }),
              new TableCell({
                width: { size: 60, type: WidthType.PERCENTAGE },
                borders: standardTableBorders,
                children: [
                  new Paragraph({
                    spacing: { before: 60, after: 60 },
                    children: [valueCellChild]
                  })
                ]
              })
            ]
          })
        );
      });
    }

    childrenElements.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: standardTableBorders,
        rows: questionTableRows
      })
    );

    // Add page break after the questionnaire page before the contract starts
    childrenElements.push(
      new Paragraph({
        pageBreakBefore: true,
        children: []
      })
    );
  }

  // 1. DOCUMENT HEADER & TITLE
  if (doc.printTitle !== false) {
    childrenElements.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 100, after: 160 },
        children: [
          new TextRun({
            text: (doc.title || 'ДОГОВОР').toUpperCase(),
            bold: true,
            size: 28, // 14pt
            font: 'Times New Roman'
          })
        ]
      })
    );

    // City and Date row (left/right aligned via table)
    childrenElements.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: noBorders,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: noBorders,
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: doc.city || 'г. Москва',
                        bold: true,
                        size: 24, // 12pt
                        font: 'Times New Roman'
                      })
                    ]
                  })
                ]
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: noBorders,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: doc.date || '«___» ________ 20__ г.',
                        bold: true,
                        size: 24,
                        font: 'Times New Roman'
                      })
                    ]
                  })
                ]
              })
            ]
          })
        ]
      })
    );

    childrenElements.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun({ text: '' })]
      })
    );
  }

  // 2. SYSTEM PREAMBLE
  if (doc.showSystemPreamble === true) {
    const directorA = doc.partyA.directorGenitive || doc.partyA.director || '___________';
    const directorB = doc.partyB.directorGenitive || doc.partyB.director || '___________';

    childrenElements.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { before: 100, after: 200, line: 276 },
        children: [
          new TextRun({ text: doc.partyA.name, bold: true, size: 24, font: 'Times New Roman' }),
          new TextRun({ text: ` (${doc.partyA.role}), в лице `, size: 24, font: 'Times New Roman' }),
          new TextRun({ text: directorA, size: 24, font: 'Times New Roman' }),
          new TextRun({ text: ', действующего на основании Устава, с одной стороны, и ', size: 24, font: 'Times New Roman' }),
          new TextRun({ text: doc.partyB.name, bold: true, size: 24, font: 'Times New Roman' }),
          new TextRun({ text: ` (${doc.partyB.role}), в лице `, size: 24, font: 'Times New Roman' }),
          new TextRun({ text: directorB, size: 24, font: 'Times New Roman' }),
          new TextRun({ text: ', с другой стороны, заключили настоящий Договор о нижеследующем:', size: 24, font: 'Times New Roman' })
        ]
      })
    );
  }

  // 3. EXPANDED RENDERED CLAUSES (mirrors ContractPaper: includeDisabled matches drafting vs Q&A screen)
  const expandedItems = getExpandedRenderedClauses(doc, { includeDisabled: options.includeDisabled });
  const clausesForNumbering = expandedItems.map(item => {
    const cl = { ...item.clause };
    if (item.totalInstances > 1) {
      cl.id = `${item.clause.id}-repeat-${item.instanceIndex}`;
      cl.titleRu = `${item.clause.titleRu || item.clause.titleEn || item.clause.name} (${item.instanceIndex + 1})`;
      if (cl.titleEn) cl.titleEn = `${item.clause.titleEn} (${item.instanceIndex + 1})`;
    }
    return cl;
  });

  const columnDelimiterRegex = /\n?\s*(?:={3,}|\|{3,})\s*\n?/;

  expandedItems.forEach((item, idx) => {
    const clause = item.clause;
    const rawNum = getHierarchicalNumber(clausesForNumbering, idx, doc.includeTitleInClause);
    const num = (doc.includeNumbering !== false && !clause.formatAsTitle) ? rawNum : '';
    const isFormatAsTitle = clause.formatAsTitle;
    const title = isFormatAsTitle ? '' : getClauseTitle(clause, doc.includeTitleInClause, 'ru');
    const titleEn = isFormatAsTitle ? '' : getClauseTitle(clause, doc.includeTitleInClause, 'en');
    const clauseLevel = clause.level || 0;

    if (isFormatAsTitle) {
      const titleBlockText = sanitizeXmlText(item.resolvedTextRu || clause.titleRu || clause.name || '');
      const titleLines = titleBlockText.split('\n').filter(l => l.trim().length > 0);
      (titleLines.length > 0 ? titleLines : ['']).forEach((tLine) => {
        childrenElements.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 240, after: 120 },
            children: [
              new TextRun({
                text: tLine.replace(/<\/?(?:b|strong|i|em|u|sup)>/gi, '').toUpperCase(),
                bold: true,
                size: 24,
                font: 'Times New Roman'
              })
            ]
          })
        );
      });
      return;
    }

    // Clause Section Title if visible
    if (doc.bilingual) {
      if (title || titleEn) {
        childrenElements.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: noBorders,
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    borders: noBorders,
                    children: [
                      new Paragraph({
                        spacing: { before: 240, after: 80 },
                        indent: clauseLevel > 0 ? { left: clauseLevel * 360 } : undefined,
                        children: [
                          new TextRun({
                            text: title ? `${num ? `${num}. ` : ''}${title.toUpperCase()}` : '',
                            bold: true,
                            size: 24,
                            font: 'Times New Roman'
                          })
                        ]
                      })
                    ]
                  }),
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    borders: noBorders,
                    children: [
                      new Paragraph({
                        spacing: { before: 240, after: 80 },
                        indent: clauseLevel > 0 ? { left: clauseLevel * 360 } : undefined,
                        children: [
                          new TextRun({
                            text: titleEn ? `${num ? `${num}. ` : ''}${titleEn.toUpperCase()}` : '',
                            bold: true,
                            italics: true,
                            size: 24,
                            font: 'Times New Roman'
                          })
                        ]
                      })
                    ]
                  })
                ]
              })
            ]
          })
        );
      }
    } else if (title) {
      childrenElements.push(
        new Paragraph({
          spacing: { before: 240, after: 80 },
          indent: clauseLevel > 0 ? { left: clauseLevel * 360 } : undefined,
          children: [
            new TextRun({
              text: `${num ? `${num}. ` : ''}${title.toUpperCase()}`,
              bold: true,
              size: 24,
              font: 'Times New Roman'
            })
          ]
        })
      );
    }

    // Helper to get text for rendering (either with resolved variables or raw brackets for Content Controls)
    const getTextForRender = (rawText: string | undefined, resolvedText: string | undefined): string => {
      if (!rawText) return resolvedText || '';
      if (!asContentControls) return resolvedText || '';
      // Evaluate inline conditions first, but keep [variables] intact for Content Control conversion
      const withConds = evaluateInlineConditions(rawText, doc.customVariables || {}, doc);
      return formatListsWithAndOr(withConds);
    };

    const textToRenderRu = getTextForRender(clause.contentRu || clause.contentEn || clause.contentUk, item.resolvedTextRu);
    const textToRenderEn = getTextForRender(clause.contentEn, item.resolvedTextEn);

    const isMultiColumn = clause.isMultiColumn || 
      (clause.columnsCount !== undefined && clause.columnsCount > 1) || 
      textToRenderRu.includes('===') || 
      textToRenderRu.includes('|||');

    if (isMultiColumn) {
      const columnParts = textToRenderRu.split(columnDelimiterRegex).filter(p => p.trim().length > 0);
      if (columnParts.length > 1) {
        const colCount = columnParts.length;
        const tableCells: TableCell[] = columnParts.map((colText, colIdx) => {
          const colWidthPercent = colIdx === colCount - 1
            ? 100 - Math.floor(100 / colCount) * (colCount - 1)
            : Math.floor(100 / colCount);

          const colLines = colText.split('\n');
          const cellBlocks: (Paragraph | Table)[] = [];

          let li = 0;
          while (li < colLines.length) {
            const rawLine = colLines[li];
            if (!rawLine.trim()) {
              cellBlocks.push(
                new Paragraph({
                  spacing: { before: 30, after: 30 },
                  children: [new TextRun({ text: '', size: 22, font: 'Times New Roman' })]
                })
              );
              li++;
              continue;
            }

            if (isPipeTableLine(rawLine)) {
              const tableLines: string[] = [];
              while (li < colLines.length && isPipeTableLine(colLines[li])) {
                tableLines.push(colLines[li]);
                li++;
              }
              cellBlocks.push(buildDocxPipeTable(tableLines, 20));
              continue;
            }

            let tabCount = 0;
            let cleanLine = rawLine;
            while (cleanLine.startsWith('\t')) {
              tabCount++;
              cleanLine = cleanLine.substring(1);
            }
            if (tabCount === 0 && cleanLine.startsWith('    ')) {
              tabCount = 1;
              cleanLine = cleanLine.substring(4);
            } else if (tabCount === 0 && cleanLine.startsWith('  ')) {
              tabCount = 1;
              cleanLine = cleanLine.substring(2);
            }
            cleanLine = cleanLine.trimStart();

            const isExplicitlyUnnumbered = cleanLine.startsWith('~');
            if (isExplicitlyUnnumbered) {
              cleanLine = cleanLine.replace(/^~\s*/, '');
            }

            const runs = parseHtmlFormattedLineToTextRuns(cleanLine, 22, asContentControls, doc);

            cellBlocks.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                indent: tabCount > 0 ? { left: tabCount * 360 } : undefined,
                spacing: { before: 30, after: 30, line: 260 },
                children: runs
              })
            );
            li++;
          }

          return new TableCell({
            width: { size: colWidthPercent, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: ensureCellEndsWithParagraph(cellBlocks, 22)
          });
        });

        childrenElements.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: noBorders,
            rows: [
              new TableRow({
                children: tableCells
              })
            ]
          })
        );
        return;
      }
    }

    // Bilingual side-by-side or standard single-column content
    if (doc.bilingual) {
      const formattedRu = formatContentWithSubnumbers(textToRenderRu, num, Boolean(title), clause.noAutoSubnumbers);
      const formattedEn = formatContentWithSubnumbers(textToRenderEn || '', num, Boolean(title), clause.noAutoSubnumbers);

      const buildBilingualBlocks = (formattedText: string): (Paragraph | Table)[] => {
        const blocks: (Paragraph | Table)[] = [];
        const splitLines = formattedText.split('\n');
        let li = 0;
        while (li < splitLines.length) {
          const line = splitLines[li];
          if (!line.trim()) {
            li++;
            continue;
          }
          if (isPipeTableLine(line)) {
            const tableLines: string[] = [];
            while (li < splitLines.length && isPipeTableLine(splitLines[li])) {
              tableLines.push(splitLines[li]);
              li++;
            }
            blocks.push(buildDocxPipeTable(tableLines, 20));
            continue;
          }
          blocks.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              spacing: { before: 40, after: 40, line: 276 },
              children: parseHtmlFormattedLineToTextRuns(line, 22, asContentControls, doc)
            })
          );
          li++;
        }
        return blocks;
      };

      const ruBlocks = buildBilingualBlocks(formattedRu);
      const enBlocks = buildBilingualBlocks(formattedEn);

      childrenElements.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: noBorders,
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: noBorders,
                  children: ensureCellEndsWithParagraph(ruBlocks, 22)
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: noBorders,
                  children: ensureCellEndsWithParagraph(enBlocks, 22)
                })
              ]
            })
          ]
        })
      );
    } else {
      const formattedContent = formatContentWithSubnumbers(textToRenderRu, num, Boolean(title), clause.noAutoSubnumbers);
      const lines = formattedContent.split('\n');

      let li = 0;
      while (li < lines.length) {
        const line = lines[li];
        if (!line.trim()) {
          li++;
          continue;
        }

        if (isPipeTableLine(line)) {
          const tableLines: string[] = [];
          while (li < lines.length && isPipeTableLine(lines[li])) {
            tableLines.push(lines[li]);
            li++;
          }
          childrenElements.push(buildDocxPipeTable(tableLines, 22));
          continue;
        }

        let tabCount = 0;
        let cleanLine = line;
        while (cleanLine.startsWith('\t')) {
          tabCount++;
          cleanLine = cleanLine.substring(1);
        }

        const totalIndent = (clauseLevel + tabCount) * 360;

        childrenElements.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: totalIndent > 0 ? { left: totalIndent } : undefined,
            spacing: { before: 40, after: 40, line: 276 },
            children: parseHtmlFormattedLineToTextRuns(cleanLine, 24, asContentControls, doc)
          })
        );
        li++;
      }
    }
  });

  // 4. REQUISITES AND SIGNATURES (RENDERED ONLY IF NOT ALREADY PROVIDED AS A CLAUSE IN DOCUMENT)
  const hasCustomRequisitesClause = doc.clauses.some(c => 
    c.isMultiColumn || 
    (c.columnsCount !== undefined && c.columnsCount > 1) ||
    c.contentRu?.includes('===') ||
    c.contentRu?.includes('|||') ||
    (c.category === 'Реквизиты' || (c.titleRu && (c.titleRu.toLowerCase().includes('реквизит') || c.titleRu.toLowerCase().includes('подпис'))))
  );

  if (!hasCustomRequisitesClause) {
    childrenElements.push(
      new Paragraph({
        spacing: { before: 360, after: 140 },
        children: [
          new TextRun({
            text: 'АДРЕСА, РЕКВИЗИТЫ И ПОДПИСИ СТОРОН',
            bold: true,
            size: 24,
            font: 'Times New Roman'
          })
        ]
      })
    );

    const partyACellChildren: Paragraph[] = [
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: doc.partyA.role.toUpperCase(), bold: true, size: 22, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: doc.partyA.name, bold: true, size: 22, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Код ЕГРПОУ / ИНН: ${doc.partyA.code || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Адрес: ${doc.partyA.address || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Банк: ${doc.partyA.bankName || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Счёт/IBAN: ${doc.partyA.bankAccount || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Директор: ${doc.partyA.director || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 240, after: 40 },
        children: [new TextRun({ text: 'М.П. ___________________', size: 20, font: 'Times New Roman' })]
      })
    ];

    const partyBCellChildren: Paragraph[] = [
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: doc.partyB.role.toUpperCase(), bold: true, size: 22, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: doc.partyB.name, bold: true, size: 22, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Код ЕГРПОУ / ИНН: ${doc.partyB.code || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Адрес: ${doc.partyB.address || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Банк: ${doc.partyB.bankName || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Счёт/IBAN: ${doc.partyB.bankAccount || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: `Директор: ${doc.partyB.director || '—'}`, size: 20, font: 'Times New Roman' })]
      }),
      new Paragraph({
        spacing: { before: 240, after: 40 },
        children: [new TextRun({ text: 'М.П. ___________________', size: 20, font: 'Times New Roman' })]
      })
    ];

    childrenElements.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: noBorders,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: noBorders,
                children: partyACellChildren
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: noBorders,
                children: partyBCellChildren
              })
            ]
          })
        ]
      })
    );
  }

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1134, // 20mm in twips
              bottom: 1134,
              left: 1134,
              right: 1134
            }
          }
        },
        children: childrenElements
      }
    ]
  });

  let blob: Blob;

  if (asContentControls) {
    // Generate array buffer from docx Packer and enrich with Custom XML parts for two-way DataBinding
    const initialArrayBuffer = await Packer.toArrayBuffer(wordDoc);
    const zip = await JSZip.loadAsync(initialArrayBuffer);

    // Extract all unique variables found in doc
    const variableMap = new Map<string, string>();

    // 1. Existing customVariables
    if (doc.customVariables) {
      Object.entries(doc.customVariables).forEach(([k, v]) => {
        variableMap.set(k, String(v ?? ''));
      });
    }

    // 2. Scan template clauses for any additional variable keys
    const varPattern = /\[([^\]]+)\]/g;
    doc.clauses.forEach(cl => {
      const matchRu = cl.contentRu?.matchAll(varPattern);
      if (matchRu) {
        for (const m of matchRu) {
          const varKey = m[1].trim();
          if (!variableMap.has(varKey)) {
            const resolved = resolveVariableValue(varKey, doc.customVariables, doc);
            variableMap.set(varKey, resolved !== undefined ? resolved : m[0]);
          }
        }
      }
      const matchEn = cl.contentEn?.matchAll(varPattern);
      if (matchEn) {
        for (const m of matchEn) {
          const varKey = m[1].trim();
          if (!variableMap.has(varKey)) {
            const resolved = resolveVariableValue(varKey, doc.customVariables, doc);
            variableMap.set(varKey, resolved !== undefined ? resolved : m[0]);
          }
        }
      }
    });

    // Escape XML special characters
    const escapeXml = (str: string) => {
      return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
    };

    let variablesXmlNodes = '';
    variableMap.forEach((val, key) => {
      variablesXmlNodes += `  <ns0:variable name="${escapeXml(key)}">${escapeXml(val)}</ns0:variable>\n`;
    });

    // 1. Create customXml/item1.xml
    const customXmlContent = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<ns0:variables xmlns:ns0="${CUSTOM_XML_NS_URI}">\n${variablesXmlNodes}</ns0:variables>`;

    // 2. Create customXml/itemProps1.xml
    const customXmlPropsContent = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<ds:datastoreItem ds:itemID="${CUSTOM_XML_STORE_ITEM_ID}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml">\n  <ds:schemaRefs>\n    <ds:schemaRef ds:uri="${CUSTOM_XML_NS_URI}"/>\n  </ds:schemaRefs>\n</ds:datastoreItem>`;

    // 3. Create customXml/_rels/item1.xml.rels
    const itemRelsContent = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps1.xml"/>\n</Relationships>`;

    zip.file('customXml/item1.xml', customXmlContent);
    zip.file('customXml/itemProps1.xml', customXmlPropsContent);
    zip.file('customXml/_rels/item1.xml.rels', itemRelsContent);

    // 4. Update word/_rels/document.xml.rels
    const docRelsFile = zip.file('word/_rels/document.xml.rels');
    if (docRelsFile) {
      const docRelsXml = await docRelsFile.async('string');
      const customXmlRel = '<Relationship Id="rIdCustomXml1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item1.xml"/>';
      if (!docRelsXml.includes('customXml/item1.xml')) {
        const updatedDocRels = docRelsXml.replace('</Relationships>', `${customXmlRel}</Relationships>`);
        zip.file('word/_rels/document.xml.rels', updatedDocRels);
      }
    }

    // 5. Update [Content_Types].xml
    const contentTypesFile = zip.file('[Content_Types].xml');
    if (contentTypesFile) {
      const contentTypesXml = await contentTypesFile.async('string');
      const overrides = '<Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/><Override PartName="/customXml/item1.xml" ContentType="application/xml"/>';
      if (!contentTypesXml.includes('/customXml/item1.xml')) {
        const updatedContentTypes = contentTypesXml.replace('</Types>', `${overrides}</Types>`);
        zip.file('[Content_Types].xml', updatedContentTypes);
      }
    }

    blob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  } else {
    blob = await Packer.toBlob(wordDoc);
  }

  const downloadUrl = URL.createObjectURL(blob);
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', downloadUrl);
  const sanitizedTitle = (doc.title || 'Договор').replace(/[/\\?%*:|"<>]/g, '_').trim();
  downloadAnchor.setAttribute('download', `${sanitizedTitle}.docx`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  URL.revokeObjectURL(downloadUrl);
}

export function generateFullText(doc: ContractDocument): string {
  let text = `${doc.title}\n`;
  text += `${doc.city}                                              ${doc.date}\n\n`;
  text += `${doc.partyA.name} (${doc.partyA.role}), в лице ${doc.partyA.directorGenitive || doc.partyA.director}, с одной стороны, и ${doc.partyB.name} (${doc.partyB.role}), в лице ${doc.partyB.directorGenitive || doc.partyB.director}, с другой стороны, заключили настоящий Договор о нижеследующем:\n\n`;

  doc.clauses.forEach((clause, idx) => {
    const rawNum = getHierarchicalNumber(doc.clauses, idx, doc.includeTitleInClause);
    const num = doc.includeNumbering !== false ? rawNum : '';
    const title = getClauseTitle(clause, doc.includeTitleInClause);
    const hasTitle = Boolean(title);
    const rawContent = resolveDocumentText(clause.contentRu || clause.contentEn || clause.contentUk || '', doc);
    const content = formatContentWithSubnumbers(rawContent, num, hasTitle, clause.noAutoSubnumbers);

    if (title) {
      text += `${num ? `${num}. ` : ''}${title.toUpperCase()}\n`;
      text += `${content}\n\n`;
    } else {
      text += `${content}\n\n`;
    }
  });

  const hasCustomRequisitesClause = doc.clauses.some(c => 
    c.isMultiColumn || 
    (c.columnsCount !== undefined && c.columnsCount > 1) ||
    c.contentRu?.includes('===') ||
    c.contentRu?.includes('|||') ||
    (c.category === 'Реквизиты' || (c.titleRu && (c.titleRu.toLowerCase().includes('реквизит') || c.titleRu.toLowerCase().includes('подпис'))))
  );

  if (!hasCustomRequisitesClause) {
    text += `РЕКВИЗИТЫ И ПОДПИСИ СТОРОН:\n\n`;
    text += `${doc.partyA.role.toUpperCase()}:\n${doc.partyA.name}\nКод ЕГРПОУ: ${doc.partyA.code}\nАдрес: ${doc.partyA.address}\nДиректор: ${doc.partyA.director}\n\n`;
    text += `${doc.partyB.role.toUpperCase()}:\n${doc.partyB.name}\nКод ЕГРПОУ: ${doc.partyB.code}\nАдрес: ${doc.partyB.address}\nДиректор: ${doc.partyB.director}\n`;
  }

  return text;
}

export function copyDocumentToClipboard(doc: ContractDocument): Promise<void> {
  const text = generateFullText(doc);
  return navigator.clipboard.writeText(text);
}

export function printDocument() {
  window.print();
}
