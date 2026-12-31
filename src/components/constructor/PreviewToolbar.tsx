import React, { useState, useRef, useEffect } from 'react';
import {
  Trash2,
  Plus,
  Copy,
  Download,
  Printer,
  ChevronDown,
  Save,
  FolderOpen,
  FolderPlus,
  FileDown,
  FileUp,
  ListChecks,
  Eye,
  EyeOff,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SampleTemplate, ContractDocument, Clause } from '../../types';
import { exportDocumentToJson, copyDocumentToClipboard, printDocument } from '../../services/documentTextService';
import { InsertPositionMenu } from '../common/InsertPositionMenu';
import { useClickOutside } from '../../hooks/ui/useClickOutside';

const loadDocxExport = () => import('../../services/exportService');
const exportDocumentToDocx: typeof import('../../services/exportService').exportDocumentToDocx = async (...args) =>
  (await loadDocxExport()).exportDocumentToDocx(...args);
const preloadDocxExport = () => {
  void loadDocxExport().catch(() => {});
};

interface PreviewToolbarProps {
  document: ContractDocument;
  onUpdateDocumentSettings: (updater: (prev: ContractDocument) => ContractDocument) => void;
  templates: SampleTemplate[];
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  onSaveTemplate?: () => void;
  onDeleteTemplate?: (templateId: string) => void;
  onOpenTemplateModal?: (mode?: 'select' | 'create') => void;
  onOpenDocxImportModal?: () => void;
  onAddClause?: (position?: 'above' | 'below' | 'start' | 'end', relativeToClauseId?: string) => void;
  selectedClause?: Clause | null;
  selectedClauseNumber?: number | null;
  includeDisabledClauses?: boolean;
  isZenMode?: boolean;
  onToggleZenMode?: () => void;
  showToast?: (msg: string) => void;
}

export const PreviewToolbar: React.FC<PreviewToolbarProps> = ({
  document,
  onUpdateDocumentSettings,
  templates,
  selectedTemplateId,
  onSaveTemplate,
  onDeleteTemplate,
  onOpenTemplateModal,
  onOpenDocxImportModal,
  onAddClause,
  selectedClause,
  selectedClauseNumber,
  includeDisabledClauses = false,
  isZenMode = false,
  onToggleZenMode,
  showToast,
}) => {
  const [showPopover, setShowPopover] = useState(false);
  const [showDocxMenu, setShowDocxMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  const hasClauses = document.clauses.length > 0;

  useClickOutside(popoverRef, () => setShowPopover(false));
  useClickOutside(moreRef, () => setShowMoreMenu(false), showMoreMenu);
  useEffect(() => {
    const closeDocxMenu = () => setShowDocxMenu(false);
    window.document.addEventListener('mousedown', closeDocxMenu);
    return () => window.document.removeEventListener('mousedown', closeDocxMenu);
  }, []);

  const handleCopy = async () => {
    await copyDocumentToClipboard(document);
    if (showToast) {
      showToast('Полный текст договора скопирован в буфер обмена');
    }
  };

  const activeTemplate = templates.find((t) => t.id === selectedTemplateId);
  const templateTitle = activeTemplate ? activeTemplate.name : (document.title || 'Новый договор');
  const clauseWord =
    document.clauses.length === 1
      ? 'пункт'
      : document.clauses.length > 1 && document.clauses.length < 5
        ? 'пункта'
        : 'пунктов';

  return (
    <div className="bg-[#F8FAFC] border-b border-[#E5E9F0] px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 font-ui-sans">
      {/* LEFT: Document title & quiet inline metadata */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-[14.5px] font-bold text-[#0F172A] truncate">
            {templateTitle}
          </h1>
        </div>
        <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[12px] text-slate-500 mt-0.5">
          <span className="tabular-nums">{document.clauses.length} {clauseWord}</span>
          <span aria-hidden="true">·</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[#111827] transition-colors select-none">
            <input
              type="checkbox"
              checked={document.includeTitleInClause}
              onChange={(e) => onUpdateDocumentSettings((prev) => ({ ...prev, includeTitleInClause: e.target.checked }))}
              className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/20 w-3.5 h-3.5 cursor-pointer accent-[#2563EB]"
            />
            <span>Заголовки</span>
          </label>
          <span aria-hidden="true">·</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[#111827] transition-colors select-none">
            <input
              type="checkbox"
              checked={document.bilingual}
              onChange={(e) => onUpdateDocumentSettings((prev) => ({ ...prev, bilingual: e.target.checked }))}
              className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/20 w-3.5 h-3.5 cursor-pointer accent-[#2563EB]"
            />
            <span>RU/EN</span>
          </label>
        </div>
      </div>

      {/* RIGHT: Clean action buttons mirroring the reference toolbar */}
      <div className="flex items-center gap-2 flex-wrap shrink-0">
        {onSaveTemplate && selectedTemplateId && templates.length > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onSaveTemplate();
            }}
            title="Сохранить изменения в шаблон"
            className="h-9 px-3.5 bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] text-white text-[13px] font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>Сохранить</span>
          </button>
        )}

        {/* Word .docx split button */}
        <div className="relative" onMouseEnter={preloadDocxExport} onFocus={preloadDocxExport}>
          <div className="flex items-center h-9 bg-white border border-[#E6EAF0] rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={async () => {
                try {
                  await exportDocumentToDocx(document, {
                    exportAsContentControls: false,
                    includeDisabled: includeDisabledClauses,
                  });
                  if (showToast) showToast('Файл .docx успешно сгенерирован');
                } catch (e) {
                  console.error('DOCX Export error:', e);
                  if (showToast) showToast('Ошибка при экспорте в .docx');
                }
              }}
              className="h-full px-3 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F4F8FC] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Экспорт договора в Word (.docx)"
            >
              <FileDown className="w-4 h-4 text-slate-600" />
              <span>Word .docx</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowDocxMenu((prev) => !prev);
              }}
              className="h-full px-1.5 text-slate-500 hover:bg-[#F4F8FC] hover:text-[#0F172A] border-l border-[#E5E9F0] transition-colors cursor-pointer"
              title="Параметры экспорта в Word"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <AnimatePresence>
            {showDocxMenu && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-full mt-1.5 w-64 bg-white rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] border border-[#E2E8F0] py-1.5 z-50 text-left"
              >
                <div className="px-3.5 py-1.5 text-[11px] font-semibold text-slate-400">
                  Формат экспорта Word
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    setShowDocxMenu(false);
                    try {
                      await exportDocumentToDocx(document, {
                        exportAsContentControls: false,
                        includeDisabled: includeDisabledClauses,
                      });
                      if (showToast) showToast('Файл .docx с готовым текстом успешно сгенерирован');
                    } catch (e) {
                      console.error('DOCX Export error:', e);
                      if (showToast) showToast('Ошибка при экспорте в .docx');
                    }
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[#F4F8FC] flex items-start gap-2.5 cursor-pointer transition-colors"
                >
                  <FileDown className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[12.5px] font-semibold text-[#0F172A]">Обычный документ (.docx)</div>
                    <div className="text-[11px] text-slate-500">Значения переменных подставлены</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    setShowDocxMenu(false);
                    try {
                      await exportDocumentToDocx(document, {
                        exportAsContentControls: true,
                        includeQuestionnairePage: true,
                        includeDisabled: includeDisabledClauses,
                      });
                      if (showToast) showToast('Файл .docx с Опросником и Content Controls успешно сгенерирован');
                    } catch (e) {
                      console.error('DOCX Export error:', e);
                      if (showToast) showToast('Ошибка при экспорте в .docx');
                    }
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[#F4F8FC] flex items-start gap-2.5 cursor-pointer transition-colors border-t border-[#F1F5F9]"
                >
                  <ListChecks className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[12.5px] font-semibold text-[#0F172A]">Content Control + Опросник</div>
                    <div className="text-[11px] text-slate-500">Титульный опросный лист и синхронизация</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    setShowDocxMenu(false);
                    try {
                      await exportDocumentToDocx(document, {
                        exportAsContentControls: true,
                        includeQuestionnairePage: false,
                        includeDisabled: includeDisabledClauses,
                      });
                      if (showToast) showToast('Файл .docx с полями Content Controls успешно сгенерирован');
                    } catch (e) {
                      console.error('DOCX Export error:', e);
                      if (showToast) showToast('Ошибка при экспорте в .docx');
                    }
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[#F7F9FC] flex items-start gap-2.5 cursor-pointer transition-colors border-t border-[#E6EAF0]"
                >
                  <span className="w-4 h-4 text-[10px] font-mono font-bold text-[#1D4ED8] flex items-center justify-center shrink-0 mt-0.5">
                    CC
                  </span>
                  <div>
                    <div className="text-[12.5px] font-semibold text-[#111827]">Только Content Control</div>
                    <div className="text-[11px] text-slate-500">Переменные как изменяемые поля SDT</div>
                  </div>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Add clause button */}
        {onAddClause && (
          <div className="relative" ref={popoverRef}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (hasClauses || selectedClause) {
                  setShowPopover(!showPopover);
                } else {
                  onAddClause('end');
                }
              }}
              className="h-9 px-3 bg-white hover:bg-[#F7F9FC] text-[#111827] border border-[#E6EAF0] rounded-lg text-[13px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Создать новый пункт договора"
            >
              <Plus className="w-4 h-4 text-[#2563EB]" />
              <span className="hidden sm:inline">Пункт</span>
              {(hasClauses || selectedClause) && <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
            </button>

            <InsertPositionMenu
              open={showPopover && Boolean(hasClauses || selectedClause)}
              variant="toolbar"
              motionKey="preview-toolbar-popover"
              selectedClauseId={selectedClause?.id}
              selectedClauseNumber={selectedClauseNumber}
              onChoose={(position, relativeTo) => {
                setShowPopover(false);
                onAddClause(position, relativeTo);
              }}
            />
          </div>
        )}

        {/* More actions dropdown (Templates, Import, Copy, JSON, Print) */}
        <div className="relative" ref={moreRef}>
          <button
            type="button"
            onClick={() => setShowMoreMenu((p) => !p)}
            className="h-9 px-3 bg-white hover:bg-[#F4F8FC] text-[#0F172A] border border-[#D8E1EC] rounded-lg text-[13px] font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Ещё</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {showMoreMenu && (
            <div className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] border border-[#E2E8F0] py-1.5 z-50 text-[13px]">
              {onOpenTemplateModal && (
                <>
                  <button
                    type="button"
                    onClick={() => { setShowMoreMenu(false); onOpenTemplateModal('select'); }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F4F8FC] hover:text-[#0F172A] flex items-center gap-2.5 cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4 text-slate-500" />
                    <span>Открыть шаблон</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowMoreMenu(false); onOpenTemplateModal('create'); }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F4F8FC] hover:text-[#0F172A] flex items-center gap-2.5 cursor-pointer"
                  >
                    <FolderPlus className="w-4 h-4 text-slate-500" />
                    <span>Новый шаблон</span>
                  </button>
                </>
              )}
              {onOpenDocxImportModal && (
                <button
                  type="button"
                  onClick={() => { setShowMoreMenu(false); onOpenDocxImportModal(); }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F4F8FC] hover:text-[#0F172A] flex items-center gap-2.5 cursor-pointer"
                >
                  <FileUp className="w-4 h-4 text-slate-500" />
                  <span>Импорт из Word</span>
                </button>
              )}
              <div className="my-1 border-t border-[#F1F5F9]" />
              <button
                type="button"
                onClick={() => { setShowMoreMenu(false); handleCopy(); }}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F4F8FC] hover:text-[#0F172A] flex items-center gap-2.5 cursor-pointer"
              >
                <Copy className="w-4 h-4 text-slate-500" />
                <span>Скопировать текст</span>
              </button>
              <button
                type="button"
                onClick={() => { setShowMoreMenu(false); exportDocumentToJson(document); }}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F4F8FC] hover:text-[#0F172A] flex items-center gap-2.5 cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-500" />
                <span>Скачать JSON</span>
              </button>
              <button
                type="button"
                onClick={() => { setShowMoreMenu(false); printDocument(); }}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F4F8FC] hover:text-[#0F172A] flex items-center gap-2.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-500" />
                <span>Печать</span>
              </button>
              {onDeleteTemplate && selectedTemplateId && templates.length > 0 && (
                <>
                  <div className="my-1 border-t border-[#F1F5F9]" />
                  <button
                    type="button"
                    onClick={() => { setShowMoreMenu(false); onDeleteTemplate(selectedTemplateId); }}
                    className="w-full px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Удалить шаблон</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Preview / Focus toggle mirroring reference "Preview" button */}
        {onToggleZenMode && (
          <button
            type="button"
            onClick={onToggleZenMode}
            title={isZenMode ? 'Вернуть боковую панель' : 'Развернуть просмотр документа'}
            className={`h-9 px-3 border rounded-lg text-[13px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              isZenMode
                ? 'bg-[#EEF4FF] border-[#BFDBFE] text-[#1D4ED8]'
                : 'bg-white border-[#E6EAF0] text-[#111827] hover:bg-[#F7F9FC]'
            }`}
          >
            {isZenMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4 text-slate-600" />}
            <span className="hidden md:inline">{isZenMode ? 'Панель' : 'Просмотр'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
