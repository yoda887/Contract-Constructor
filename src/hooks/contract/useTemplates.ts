import { useEffect, useMemo, useState } from 'react';
import { Clause, SampleTemplate } from '../../types';
import { saveTemplateToDb, softDeleteDocument, subscribeToTemplates } from '../../services/firebaseService';
import { applyLibraryClauseToTemplate, errorMessage } from './contractHelpers';

export const templateConflictMessage = (name: string) =>
  `Шаблон «${name}» уже изменил другой пользователь. Ваши изменения не сохранены: ` +
  'откройте шаблон заново и повторите.';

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
   * (with its new rev) into local state. Returns false on conflict or error.
   */
  const saveTemplateVersioned = async (tpl: SampleTemplate, successMessage: string): Promise<boolean> => {
    try {
      const result = await saveTemplateToDb(tpl);
      if (result.status === 'conflict') {
        showToast(templateConflictMessage(tpl.name));
        return false;
      }
      const stored: SampleTemplate = { ...tpl, rev: result.rev, deleted: false };
      setTemplates((prev) =>
        prev.some((t) => t.id === tpl.id) ? prev.map((t) => (t.id === tpl.id ? stored : t)) : [stored, ...prev]
      );
      showToast(successMessage);
      return true;
    } catch (err) {
      showToast(`Не удалось сохранить шаблон «${tpl.name}»: ${errorMessage(err)}`);
      return false;
    }
  };

  const handleSaveTemplate = async (tpl: SampleTemplate) => {
    await saveTemplateVersioned(tpl, `Шаблон "${tpl.name}" сохранен`);
  };

  /** Moves a template to the trash (restorable for 30 days). Returns false on error. */
  const moveTemplateToTrash = async (templateId: string): Promise<boolean> => {
    try {
      await softDeleteDocument('templates', templateId);
    } catch (err) {
      showToast(`Не удалось удалить шаблон: ${errorMessage(err)}`);
      return false;
    }
    setTemplates((prev) => prev.map((t) => (t.id === templateId ? { ...t, deleted: true } : t)));
    showToast('Шаблон перемещён в корзину');
    return true;
  };

  /**
   * Propagates a saved library clause into every template that contains it.
   * On a version conflict the change is re-applied once on top of the other user's version.
   * Returns the number of templates updated.
   */
  const syncLibraryClauseIntoTemplates = (savedClause: Clause): number => {
    const templatesToSync = templates
      .map((tpl) => applyLibraryClauseToTemplate(tpl, savedClause))
      .filter((tpl): tpl is SampleTemplate => tpl !== null);

    if (templatesToSync.length > 0) {
      const synced = new Map(templatesToSync.map((t) => [t.id, t]));
      setTemplates((prev) => prev.map((t) => synced.get(t.id) ?? t));
      templatesToSync.forEach(async (updatedTpl) => {
        try {
          let result = await saveTemplateToDb(updatedTpl);
          if (result.status === 'conflict' && result.remote && !result.remote.deleted) {
            const reapplied = applyLibraryClauseToTemplate(result.remote, savedClause);
            if (!reapplied) return; // the other version no longer contains the clause
            result = await saveTemplateToDb(reapplied);
          }
          if (result.status === 'conflict') {
            showToast(templateConflictMessage(updatedTpl.name));
          }
        } catch (err) {
          showToast(`Не удалось синхронизировать шаблон "${updatedTpl.name}": ${errorMessage(err)}`);
        }
      });
    }
    return templatesToSync.length;
  };

  return {
    templates,
    deletedTemplates,
    setTemplates,
    saveTemplateVersioned,
    handleSaveTemplate,
    moveTemplateToTrash,
    syncLibraryClauseIntoTemplates,
  };
}
