import { useEffect, useMemo, useRef, useState } from 'react';
import { Clause, ContractDocument, SampleTemplate } from '../../types';
import { answerFromText, questionFillsField } from '../../utils/questions';
import { findContractField, setFieldValue, writeContractField } from '../../utils/contractFields';
import { generateUniqueClauseId } from '../../utils/idGenerator';
import {
  applyLibraryClause,
  applyLibraryClauseToTemplate,
  buildContractFromTemplate,
  createBlankDocument,
  isLinkedToLibraryClause,
  templateFromDocument,
  templateTitle,
  upsertQuestions,
} from '../contract/contractHelpers';
import type { useTemplates } from '../contract/useTemplates';
import { useClauseEditing } from './useClauseEditing';
import { useTrialAnswers } from './useTrialAnswers';

export type TemplateSaveStatus = 'new' | 'dirty' | 'saving' | 'saved' | 'readonly';

/** Another user's version of the open template (null if they moved it to the trash). */
export interface TemplateConflict {
  remote: SampleTemplate | null;
}

interface TemplateEditorOptions {
  templates: SampleTemplate[];
  clauses: Clause[];
  canWrite: boolean;
  templatesApi: Pick<ReturnType<typeof useTemplates>, 'storeTemplate' | 'syncLibraryClauseIntoTemplates'>;
  showToast: (msg: string) => void;
}

const newTemplateId = () => `tpl-${generateUniqueClauseId('c')}`;

/** What is compared to find unsaved changes: the content without bookkeeping fields. */
const contentOf = ({ rev: _r, updatedAt: _u, updatedBy: _b, deleted: _d, deletedAt: _da, deletedBy: _db, ...content }: SampleTemplate) =>
  JSON.stringify(content);

/**
 * The constructor: one open template, edited as a document. Nothing reaches the questionnaire
 * part until the template is saved, so contracts are always made from a finished version.
 */
export function useTemplateEditor({ templates, clauses, canWrite, templatesApi, showToast }: TemplateEditorOptions) {
  // Name, category and version; the text is in `document`
  const [source, setSource] = useState<SampleTemplate | null>(null);
  const [document, setDocument] = useState<ContractDocument>(createBlankDocument);
  const [savedContent, setSavedContent] = useState<string | null>(null); // null = never saved
  const [isSaving, setIsSaving] = useState(false);
  const [conflict, setConflict] = useState<TemplateConflict | null>(null);

  const editing = useClauseEditing(document, setDocument, showToast);
  const template = useMemo(() => (source ? templateFromDocument(source, document) : null), [source, document]);
  const content = useMemo(() => (template ? contentOf(template) : null), [template]);
  const trial = useTrialAnswers(template, clauses, showToast);

  const isNew = template !== null && savedContent === null;
  const isDirty = template !== null && content !== savedContent;
  const isBlank = isNew && document.clauses.length === 0;
  const status: TemplateSaveStatus = !canWrite ? 'readonly' : isSaving ? 'saving' : isNew ? 'new' : isDirty ? 'dirty' : 'saved';
  /** Leaving now would lose work. */
  const hasUnsavedWork = canWrite && isDirty && !isBlank;

  const load = (tpl: SampleTemplate, { asNew = false, library = clauses } = {}) => {
    const { document: built } = buildContractFromTemplate(tpl, library);
    const doc = { ...built, title: templateTitle(tpl) }; // the number belongs to a contract
    setSource(tpl);
    setDocument(doc);
    setSavedContent(asNew ? null : contentOf(templateFromDocument(tpl, doc)));
    setConflict(null);
  };

  const close = () => {
    setSource(null);
    setConflict(null);
    editing.setSelectedClauseId(null);
  };

  const open = (tpl: SampleTemplate) => {
    load(tpl);
    editing.setSelectedClauseId(null);
  };

  /** Opens a template that is not stored yet: an empty one (no clauses at all), an import or one made from a contract. */
  const openNew = (draft: Partial<SampleTemplate> = {}) => {
    load(
      {
        name: 'Новий договір', description: '', category: 'Загальні',
        partyARole: 'Постачальник', partyBRole: 'Покупець', clauseIds: [], questionnaire: [],
        ...draft,
        id: newTemplateId(),
        rev: undefined,
      },
      { asNew: true }
    );
    editing.setSelectedClauseId(null);
  };

  /** Stores the template; true only when the current content is saved. */
  const store = async (toSave: SampleTemplate, force = false): Promise<boolean> => {
    if (!canWrite) {
      showToast('Недостатньо прав для збереження шаблону');
      return false;
    }
    if (isSaving) return false;
    if (!toSave.name.trim()) {
      showToast('Вкажіть назву шаблону');
      return false;
    }
    setIsSaving(true);
    const result = await templatesApi.storeTemplate(toSave, { force });
    setIsSaving(false);
    if (!result) return false;
    if (result.status === 'conflict') {
      setConflict({ remote: result.remote });
      return false;
    }
    setConflict(null);
    setSavedContent(contentOf(toSave));
    setSource((prev) => (prev?.id === toSave.id ? { ...prev, rev: result.rev } : prev));
    showToast(`Шаблон «${toSave.name}» збережено`);
    return true;
  };

  const save = async () => (template ? store(template) : false);

  const conflictActions = {
    takeRemote: () => {
      if (conflict?.remote) load(conflict.remote);
      else close();
    },
    overwrite: async () => {
      if (template) await store(template, true);
    },
    saveCopy: () => {
      if (!source) return;
      const copy: SampleTemplate = { ...source, id: newTemplateId(), name: `${source.name} (копія)`, rev: undefined };
      setSource(copy);
      setSavedContent(null);
      setConflict(null);
      void store(templateFromDocument(copy, document));
    },
  };

  // An untouched template follows the version in the database
  const live = source ? templates.find((t) => t.id === source.id) : undefined;
  useEffect(() => {
    if (!live || !source || isNew || isDirty || isSaving || (live.rev ?? 0) === (source.rev ?? 0)) return;
    load(live);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, source, isNew, isDirty, isSaving]);

  useEffect(() => {
    if (!hasUnsavedWork) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedWork]);

  /** A library clause was saved: updates it in all templates, the open one included. Returns their number. */
  const syncLibraryClause = (saved: Clause): number => {
    if (source && !isDirty) {
      const updated = applyLibraryClauseToTemplate(live ?? source, saved);
      const library = clauses.map((c) => (c.id === saved.id ? saved : c));
      load(updated ? { ...updated, rev: source.rev } : source, { library });
    } else if (source && document.clauses.some((c) => isLinkedToLibraryClause(c, saved.id))) {
      setDocument((prev) => ({
        ...prev,
        clauses: prev.clauses.map((c) => (isLinkedToLibraryClause(c, saved.id) ? applyLibraryClause(c, saved) : c)),
        questionnaire: upsertQuestions(prev.questionnaire, saved.questions),
      }));
    }
    // Our own write must not look like a change by somebody else when the open template is saved
    return templatesApi.syncLibraryClauseIntoTemplates(saved, (id, baseRev, rev) =>
      setSource((prev) => (prev?.id === id && (prev.rev ?? 0) === baseRev ? { ...prev, rev } : prev))
    );
  };

  /** A value typed in the text becomes the one every new contract starts with. */
  const handleVariableChange = (varKey: string, value: string) => {
    const key = varKey.trim().replace(/^\[/, '').replace(/\]$/, '');
    if (!key) return;
    const field = findContractField(key);
    if (field?.kind === 'doc' && (field.key === 'date' || field.key === 'number')) {
      showToast('Дату й номер вказують в анкеті для кожного договору окремо');
      return;
    }
    setDocument((prev) => {
      // Stored in the template's own details, where the questionnaire shows it too
      if (field && field.key !== 'displayName') return writeContractField(prev, field, value);
      return {
        ...setFieldValue(field ? writeContractField(prev, field, value) : prev, key, value),
        questionnaire: prev.questionnaire.map((q) => (questionFillsField(q, key) ? { ...q, value: answerFromText(q, value) } : q)),
      };
    });
    showToast(`Типове значення поля «${key}»: «${value}»`);
  };

  return {
    template,
    document,
    setDocument,
    status,
    isDirty,
    hasUnsavedWork,
    conflict,
    conflictActions,
    open,
    openNew,
    close,
    save,
    /** Name, category and description. */
    updateInfo: (info: Partial<Pick<SampleTemplate, 'name' | 'category' | 'description'>>) => {
      if (!source) return;
      // The title made from the old name follows the new one
      const wasAutomatic = document.title === templateTitle({ ...source, defaultAnswers: undefined });
      const next = { ...source, ...info };
      setSource(next);
      if (wasAutomatic) setDocument((prev) => ({ ...prev, title: templateTitle({ ...next, defaultAnswers: undefined }) }));
    },
    syncLibraryClause,
    handleVariableChange,
    trial,
    ...editing,
  };
}

export type TemplateEditor = ReturnType<typeof useTemplateEditor>;
