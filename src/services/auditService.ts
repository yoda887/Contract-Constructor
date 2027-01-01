import { ContractDocument, AuditResult, AuditRisk } from '../types';
import { extractAllVariablesFromDocument, resolveClauseReference } from '../utils/variableResolver';

export function runDocumentAudit(document: ContractDocument): AuditResult {
  const risks: AuditRisk[] = [];
  const unfilledVariables: string[] = [];
  const missingSections: string[] = [];
  const brokenReferences: string[] = [];

  // 1. Scan for unfilled variables [Variable].
  const allVariables = extractAllVariablesFromDocument(document);
  allVariables.forEach(v => {
    if (!v.currentValue || v.currentValue.trim() === '') {
      if (!unfilledVariables.includes(v.key)) {
        unfilledVariables.push(v.key);
      }
    }
  });

  if (unfilledVariables.length > 0) {
    risks.push({
      level: 'HIGH',
      title: 'Незаповнені змінні в договорі',
      description: `Знайдено незаповнені поля: ${unfilledVariables.map(v => `[${v}]`).join(', ')}. Ці умови можуть бути визнані неузгодженими.`,
      suggestion: 'Заповніть значення змінних через анкету або додайте значення за замовчуванням.'
    });
  }

  // 2. Scan for broken/dangling cross-references [ref:ID] or [ref:Title]
  document.clauses.forEach(cl => {
    const text = (cl.contentRu || '') + ' ' + (cl.contentEn || '');
    const refMatches = text.match(/\[(?:ref:\s*|#)([^\]]+)\]/gi);
    if (refMatches) {
      refMatches.forEach(m => {
        const target = m.replace(/^\[(?:ref:\s*|#)/i, '').replace(/\]$/, '').trim();
        const res = resolveClauseReference(target, document);
        if (!res.found) {
          const clauseLabel = cl.titleRu || cl.name || cl.id;
          const descriptor = `[ref:${target}] у пункті «${clauseLabel}»`;
          if (!brokenReferences.includes(descriptor)) {
            brokenReferences.push(descriptor);
          }
        }
      });
    }
  });

  if (brokenReferences.length > 0) {
    risks.push({
      level: 'HIGH',
      title: 'Биті перехресні посилання на відсутні або видалені пункти',
      description: `У тексті виявлено недійсні посилання: ${brokenReferences.join('; ')}. У готовому документі ці посилання відобразяться як [п. ?].`,
      suggestion: 'Відредагуйте вказані пункти та прив’яжіть посилання до наявних пунктів через меню ref або видаліть неактуальні посилання.'
    });
  }

  // 3. Check for critical clauses (e.g., Liability, Dispute Resolution, Term)
  const topics = document.clauses.map((c) => `${c.category || ''} ${c.name || ''} ${c.titleRu || ''}`);
  if (!topics.some((t) => /відповідальн|ответственност/i.test(t))) {
    missingSections.push('Відповідальність сторін');
    risks.push({
      level: 'MEDIUM',
      title: 'Немає розділу про відповідальність сторін',
      description: 'Договір не містить умов про неустойку, штрафи та відповідальність за порушення строків.',
      suggestion: 'Додайте з бібліотеки пункт про неустойку за несвоєчасне виконання.'
    });
  }

  if (!topics.some((t) => /форс-мажор|непереборн/i.test(t))) {
    missingSections.push('Форс-мажор');
    risks.push({
      level: 'LOW',
      title: 'Немає застереження про форс-мажор',
      description: 'Немає умов про звільнення від відповідальності за форс-мажору або воєнних дій.',
      suggestion: 'Додайте пункт «Форс-мажорні обставини».'
    });
  }

  // Calculate quality score
  let score = 100;
  score -= unfilledVariables.length * 10;
  score -= brokenReferences.length * 15;
  score -= risks.filter(r => r.level === 'HIGH').length * 20;
  score -= risks.filter(r => r.level === 'MEDIUM').length * 10;
  score -= risks.filter(r => r.level === 'LOW').length * 5;
  if (score < 0) score = 0;

  let summary = 'Автоматична перевірка зауважень не знайшла.';
  if (score < 60) {
    summary = 'Договір містить критичні ризики й потребує доопрацювання перед підписанням.';
  } else if (score < 85) {
    summary = 'Критичних зауважень немає, але є зауваження щодо повноти умов.';
  }

  return {
    score,
    unfilledVariables,
    risks,
    missingSections,
    summary
  };
}
