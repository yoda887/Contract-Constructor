import { useState, type Dispatch, type SetStateAction } from 'react';
import { Clause, ContractDocument } from '../../types';
import { generateUniqueClauseId } from '../../utils/idGenerator';
import { upsertQuestions } from '../contract/contractHelpers';

/** Adding, removing, ordering and formatting the clauses of the template open in the constructor. */
export function useClauseEditing(
  document: ContractDocument,
  setDocument: Dispatch<SetStateAction<ContractDocument>>,
  showToast: (msg: string) => void
) {
  const [selectedClauseId, setSelectedClauseId] = useState<string | null>(null);

  // Add Clause to Document (supports relative positioning above/below target clause, or start/end)
  const handleAddClauseToDocument = (
    clause: Clause,
    targetIndex?: number,
    relativeToClauseId?: string,
    position: 'above' | 'below' | 'start' | 'end' = 'below'
  ) => {
    // Generate guaranteed unique ID across all document clauses
    const isLinked = clause.isLinkedToLibrary !== false && !clause.isAdHoc && !clause.id?.startsWith('adhoc-');
    const origLibId = clause.libraryClauseId || clause.id;
    const existingDocIds = new Set<string>(document.clauses.map(c => c.id || ''));

    const needsNewId = !clause.id || document.clauses.some(c => c.id === clause.id);
    const clauseToAdd: Clause = {
      ...clause,
      id: needsNewId ? generateUniqueClauseId(clause.isAdHoc ? 'adhoc' : 'c', existingDocIds) : clause.id,
      isLinkedToLibrary: isLinked,
      libraryClauseId: isLinked ? origLibId : undefined
    };

    setDocument(prev => {
      let insertIdx = prev.clauses.length;

      if (position === 'start') {
        insertIdx = 0;
      } else if (position === 'end') {
        insertIdx = prev.clauses.length;
      } else if (targetIndex !== undefined && targetIndex >= 0 && targetIndex <= prev.clauses.length) {
        insertIdx = targetIndex;
      } else {
        const relId = relativeToClauseId || selectedClauseId;
        if (relId) {
          const foundIdx = prev.clauses.findIndex(c => c.id === relId);
          if (foundIdx !== -1) {
            insertIdx = position === 'above' ? foundIdx : foundIdx + 1;
          }
        }
      }

      const nextClauses = [...prev.clauses];
      nextClauses.splice(insertIdx, 0, clauseToAdd);

      // Gather any questionnaire questions
      const nextQuestions = [...prev.questionnaire];
      if (clauseToAdd.questions && clauseToAdd.questions.length > 0) {
        clauseToAdd.questions.forEach(q => {
          if (!nextQuestions.some(existing => existing.id === q.id)) {
            nextQuestions.push(q);
          }
        });
      }

      return {
        ...prev,
        clauses: nextClauses,
        questionnaire: nextQuestions
      };
    });

    setSelectedClauseId(clauseToAdd.id);
    showToast(`Додано в шаблон: ${clauseToAdd.name}`);
  };

  // Remove Clause from Document (with reference dependency detection)
  const handleRemoveClauseFromDocument = (clauseId: string) => {
    const targetClause = document.clauses.find(c => c.id === clauseId);
    const remainingClauses = document.clauses.filter(c => c.id !== clauseId);

    // Check if other clauses reference this clause ID or Title
    const targetId = targetClause?.id;
    const targetTitle = (targetClause?.titleRu || targetClause?.name || '').trim();
    const referencingClauses = remainingClauses.filter(cl => {
      const text = (cl.contentRu || '') + ' ' + (cl.contentEn || '');
      if (!text.includes('[ref:') && !text.includes('[#')) return false;
      if (targetId && (text.includes(`[ref:${targetId}]`) || text.includes(`[#${targetId}]`))) return true;
      if (targetTitle && (text.includes(`[ref:${targetTitle}]`) || text.includes(`[#${targetTitle}]`))) return true;
      return false;
    });

    if (selectedClauseId === clauseId) {
      setSelectedClauseId(null);
    }
    setDocument(prev => ({
      ...prev,
      clauses: remainingClauses
    }));

    if (referencingClauses.length > 0) {
      const refNames = referencingClauses.map(c => `«${c.name || c.titleRu}»`).join(', ');
      showToast(`Увага: на видалений пункт посилаються: ${refNames}. Перевірте перехресні посилання.`);
    } else {
      showToast('Пункт видалено з шаблону');
    }
  };

  // Change Clause Indentation Level in Document
  const handleChangeClauseLevel = (clauseId: string, delta: number) => {
    setDocument(prev => ({
      ...prev,
      clauses: prev.clauses.map(c => {
        if (c.id === clauseId) {
          const currentLevel = c.level || 0;
          const newLevel = Math.max(0, Math.min(3, currentLevel + delta));
          return { ...c, level: newLevel };
        }
        return c;
      })
    }));
  };

  // Toggle Clause Title Visibility in Document
  const handleToggleClauseTitle = (clauseId: string) => {
    setDocument(prev => {
      const currentDefault = prev.includeTitleInClause;
      return {
        ...prev,
        clauses: prev.clauses.map(c => {
          if (c.id === clauseId) {
            const currentShow = c.showTitle !== undefined ? c.showTitle : currentDefault;
            return { ...c, showTitle: !currentShow };
          }
          return c;
        })
      };
    });
  };

  // Reorder Clause in Document
  const handleReorderClause = (index: number, direction: 'up' | 'down') => {
    const newClauses = [...document.clauses];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= newClauses.length) return;

    const temp = newClauses[index];
    newClauses[index] = newClauses[targetIdx];
    newClauses[targetIdx] = temp;

    setDocument(prev => ({ ...prev, clauses: newClauses }));
  };

  // Move clause to arbitrary position (for drag-and-drop)
  const handleMoveClause = (fromIndex: number, toIndex: number) => {
    const newClauses = [...document.clauses];
    if (fromIndex < 0 || fromIndex >= newClauses.length || toIndex < 0 || toIndex >= newClauses.length) return;
    const [moved] = newClauses.splice(fromIndex, 1);
    newClauses.splice(toIndex, 0, moved);
    setDocument(prev => ({ ...prev, clauses: newClauses }));
  };

  // Add or update Ad-hoc Clause directly in Document without saving to Library
  const handleConvertClauseToAdHoc = (clauseId: string) => {
    setDocument(prev => {
      const existingDocIds = new Set<string>(prev.clauses.map(c => c.id || ''));
      const updatedClauses = prev.clauses.map(c => {
        if (c.id === clauseId) {
          return {
            ...c,
            id: c.id.startsWith('adhoc-') ? c.id : generateUniqueClauseId('adhoc', existingDocIds),
            isLinkedToLibrary: false,
            libraryClauseId: undefined,
            isAdHoc: true
          };
        }
        return c;
      });
      // The clause may have got a new id: its switch question must keep working
      const newId = updatedClauses[prev.clauses.findIndex(c => c.id === clauseId)]?.id;
      return {
        ...prev,
        clauses: updatedClauses,
        questionnaire: prev.questionnaire.map(q => (q.affectsClauseId === clauseId ? { ...q, affectsClauseId: newId } : q))
      };
    });
    showToast('Пункт відв’язано від бібліотеки та перетворено на власний пункт шаблону');
  };

  const handleSaveClauseToDocument = (
    savedClause: Clause,
    relativeToClauseId?: string,
    position: 'above' | 'below' | 'start' | 'end' = 'below'
  ) => {
    setDocument(prev => {
      const exists = prev.clauses.some(c => c.id === savedClause.id);
      let nextClauses: Clause[];
      if (exists) {
        nextClauses = prev.clauses.map(c => c.id === savedClause.id ? savedClause : c);
      } else {
        let insertIdx = prev.clauses.length;

        if (position === 'start') {
          insertIdx = 0;
        } else if (position === 'end') {
          insertIdx = prev.clauses.length;
        } else {
          const relId = relativeToClauseId || selectedClauseId;
          if (relId) {
            const idx = prev.clauses.findIndex(c => c.id === relId);
            if (idx !== -1) {
              insertIdx = position === 'above' ? idx : idx + 1;
            }
          }
        }

        nextClauses = [...prev.clauses];
        nextClauses.splice(insertIdx, 0, savedClause);
      }

      const nextQuestions = upsertQuestions(prev.questionnaire, savedClause.questions);

      return {
        ...prev,
        clauses: nextClauses,
        questionnaire: nextQuestions
      };
    });

    setSelectedClauseId(savedClause.id);
    showToast(`Пункт "${savedClause.name}" збережено в шаблоні`);
  };

  return {
    selectedClauseId,
    setSelectedClauseId,
    handleAddClauseToDocument,
    handleRemoveClauseFromDocument,
    handleChangeClauseLevel,
    handleToggleClauseTitle,
    handleReorderClause,
    handleMoveClause,
    handleConvertClauseToAdHoc,
    handleSaveClauseToDocument,
  };
}
