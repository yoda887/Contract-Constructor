import { useEffect, useMemo, useState } from 'react';
import { Clause, SampleTemplate } from '../../types';
import { saveTemplateToDb, softDeleteDocument, subscribeToTemplates, type VersionedSaveResult } from '../../services/firebaseService';
import { applyLibraryClauseToTemplate, errorMessage } from './contractHelpers';

export const templateConflictMessage = (name: string) =>
  `Шаблон «${name}» уже змінив інший користувач. Ваші зміни не збережено: ` +
  'відкрийте шаблон заново та повторіть.';

/**
 * Contract templates: live list from Firestore (active + trash), versioned saves,
 * soft delete and propagation of saved library clauses into templates.
 */
export function useTemplates(isAuthorized: boolean, showToast: (msg: string) => void) {
  // Raw templates from Firestore (includes soft-deleted ones for the Trash)
  const [allTemplates, setTemplates] = useState<SampleTemplate[]>([]);
  const templates = useMemo(() => allTemplates.filter((t) => !t.deleted), [allTemplates]);
  const deletedTemplates = useMemo(() => allTemplates.filter((t) => t.deleted === true), [allTemplates]);

  useEffect(() => {
    if (!isAuthorized) {
      setTemplates([]);
      return;
    }
    return subscribeToTemplates((dbTemplates) => setTemplates(dbTemplates));
  }, [isAuthorized]);

  /**
   * Saves a template with optimistic concurrency and puts the stored version
   * (with its new rev) into local state. Returns null if the write failed (a toast says why).
   */
  const storeTemplate = async (
    tpl: SampleTemplate,
    options: { force?: boolean } = {}
  ): Promise<VersionedSaveResult<SampleTemplate> | null> => {
    try {
      const result = await saveTemplateToDb(tpl, options);
      if (result.status === 'saved') {
        const stored: SampleTemplate = { ...tpl, rev: result.rev, deleted: false };
        setTemplates((prev) =>
          prev.some((t) => t.id === tpl.id) ? prev.map((t) => (t.id === tpl.id ? stored : t)) : [stored, ...prev]
        );
      }
      return result;
    } catch (err) {
      showToast(`Не вдалося зберегти шаблон «${tpl.name}»: ${errorMessage(err)}`);
      return null;
    }
  };

  const handleSaveTemplate = async (tpl: SampleTemplate) => {
    const result = await storeTemplate(tpl);
    if (result) showToast(result.status === 'saved' ? `Шаблон «${tpl.name}» збережено` : templateConflictMessage(tpl.name));
  };

  /** Moves a template to the trash (restorable for 30 days). Returns false on error. */
  const moveTemplateToTrash = async (templateId: string): Promise<boolean> => {
    try {
      await softDeleteDocument('templates', templateId);
    } catch (err) {
      showToast(`Не вдалося видалити шаблон: ${errorMessage(err)}`);
      return false;
    }
    setTemplates((prev) => prev.map((t) => (t.id === templateId ? { ...t, deleted: true } : t)));
    showToast('Шаблон переміщено в кошик');
    return true;
  };

  /**
   * Propagates a saved library clause into every template that contains it.
   * On a version conflict the change is re-applied once on top of the other user's version.
   * Returns the number of templates updated. `onStored` gets the version each one was based on and the new one.
   */
  const syncLibraryClauseIntoTemplates = (
    savedClause: Clause,
    onStored?: (templateId: string, baseRev: number, rev: number) => void
  ): number => {
    const templatesToSync = templates
      .map((tpl) => applyLibraryClauseToTemplate(tpl, savedClause))
      .filter((tpl): tpl is SampleTemplate => tpl !== null);

    if (templatesToSync.length > 0) {
      const synced = new Map(templatesToSync.map((t) => [t.id, t]));
      setTemplates((prev) => prev.map((t) => synced.get(t.id) ?? t));
      templatesToSync.forEach(async (updatedTpl) => {
        try {
          let baseRev = updatedTpl.rev ?? 0;
          let result = await saveTemplateToDb(updatedTpl);
          if (result.status === 'conflict' && result.remote && !result.remote.deleted) {
            const reapplied = applyLibraryClauseToTemplate(result.remote, savedClause);
            if (!reapplied) return; // the other version no longer contains the clause
            baseRev = reapplied.rev ?? 0;
            result = await saveTemplateToDb(reapplied);
          }
          if (result.status === 'conflict') {
            showToast(templateConflictMessage(updatedTpl.name));
          } else {
            onStored?.(updatedTpl.id, baseRev, result.rev);
          }
        } catch (err) {
          showToast(`Не вдалося синхронізувати шаблон "${updatedTpl.name}": ${errorMessage(err)}`);
        }
      });
    }
    return templatesToSync.length;
  };

  return {
    templates,
    deletedTemplates,
    setTemplates,
    storeTemplate,
    handleSaveTemplate,
    moveTemplateToTrash,
    syncLibraryClauseIntoTemplates,
  };
}
