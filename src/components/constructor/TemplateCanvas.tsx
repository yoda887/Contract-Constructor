import React, { useState } from 'react';
import { LayoutGrid, ListTree, X } from 'lucide-react';
import { Clause } from '../../types';
import type { TemplateEditor } from '../../hooks/template/useTemplateEditor';
import { ClauseLibrary } from '../clause/ClauseLibrary';
import { ContractPaper } from '../common/ContractPaper';
import type { InsertPosition } from '../common/InsertPositionMenu';
import { DocumentOutlineSidebar } from '../workspace/DocumentOutlineSidebar';
import { TemplateClauseEditor } from './TemplateClauseEditor';

interface TemplateCanvasProps {
  editor: TemplateEditor;
  library: React.ComponentProps<typeof ClauseLibrary>;
  onEditClause: (clause: Clause) => void;
  onCreateClause: (position?: InsertPosition, relativeToClauseId?: string) => void;
  onInsertClause: (clause: Clause, position?: InsertPosition, relativeToClauseId?: string) => void;
  showToast: (msg: string) => void;
}

/** The open template: outline, the text itself, the clause library and the rules. */
export const TemplateCanvas: React.FC<TemplateCanvasProps> = ({
  editor, library, onEditClause, onCreateClause, onInsertClause, showToast,
}) => {
  const { document, template, selectedClauseId } = editor;
  const [draftingTab, setDraftingTab] = useState<'structure' | 'library'>('library');
  // Side panel opened over the paper on screens too narrow to show it beside
  const [openPanel, setOpenPanel] = useState<'outline' | 'elements' | null>(null);

  const documentClauseIds = document.clauses.map((c) => c.id);
  const selectedClauseIndex = document.clauses.findIndex((c) => c.id === selectedClauseId);
  const selectedClauseInDoc = document.clauses[selectedClauseIndex] ?? null;
  const selectedClauseNumber = selectedClauseInDoc ? selectedClauseIndex + 1 : null;

  const startCreating: typeof onCreateClause = (...args) => {
    setOpenPanel(null);
    onCreateClause(...args);
  };
  const startInserting: typeof onInsertClause = (...args) => {
    setOpenPanel(null);
    onInsertClause(...args);
  };

  const panelClass = (panel: 'outline' | 'elements') =>
    openPanel === panel ? 'flex fixed inset-0 z-40 w-full pt-12' : 'hidden';
  const closePanelButton = (
    <button
      type="button"
      onClick={() => setOpenPanel(null)}
      aria-label="Закрити панель"
      className="absolute right-2 top-2 p-2 text-slate-500 hover:text-[#111827] cursor-pointer"
    >
      <X className="w-5 h-5" />
    </button>
  );

  return (
    <main className="flex-1 min-h-0 flex overflow-hidden bg-[#F7F9FC]">
      {/* Left Outline Sidebar (Screen 2) */}
      <aside
        aria-label="Структура шаблону"
        className={`${panelClass('outline')} xl:static xl:z-auto xl:flex xl:w-[248px] xl:pt-0 shrink-0 border-r border-[#E6EAF0] bg-white xl:overflow-hidden`}
      >
        {openPanel === 'outline' && closePanelButton}
        <DocumentOutlineSidebar
          document={document}
          className="w-full min-w-0"
          selectedClauseId={selectedClauseId}
          onSelectClause={(clauseId) => {
            editor.setSelectedClauseId(clauseId);
            setOpenPanel(null);
          }}
          onRemoveClause={editor.handleRemoveClauseFromDocument}
          onAddClause={startCreating}
        />
      </aside>

      {/* Center Editable Document Canvas */}
      <section className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#F7F9FC]">
        <div className="px-4 sm:px-8 pt-4 pb-2 flex items-center justify-between gap-4 shrink-0 max-w-[884px] w-full mx-auto">
          <div className="text-[12.5px] text-slate-500 truncate">
            {selectedClauseInDoc && <span>Виділено пункт № {selectedClauseNumber}</span>}
          </div>
          <div className="flex items-center gap-4 shrink-0 text-[12px] text-slate-600">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={document.includeTitleInClause !== false}
                onChange={(e) =>
                  editor.setDocument((prev) => ({ ...prev, includeTitleInClause: e.target.checked }))
                }
                className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/30"
              />
              <span>Заголовки</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={Boolean(document.bilingual)}
                onChange={(e) =>
                  editor.setDocument((prev) => ({ ...prev, bilingual: e.target.checked }))
                }
                className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/30"
              />
              <span>UA/EN</span>
            </label>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 pb-8 pt-1">
          <div className="max-w-[820px] mx-auto w-full">
            <ContractPaper
              variant="editor"
              document={document}
              selectedClauseId={selectedClauseId}
              onSelectClause={editor.setSelectedClauseId}
              onReorder={editor.handleReorderClause}
              onMoveClause={editor.handleMoveClause}
              onChangeLevel={editor.handleChangeClauseLevel}
              onToggleTitle={editor.handleToggleClauseTitle}
              onRemove={editor.handleRemoveClauseFromDocument}
              onEditClause={onEditClause}
              onVariableChange={editor.handleVariableChange}
              onConvertClauseToAdHoc={editor.handleConvertClauseToAdHoc}
            />
          </div>
        </div>

        <div className="xl:hidden shrink-0 bg-white border-t border-[#E6EAF0] p-2 flex gap-2">
          {([
            { id: 'outline', label: 'Структура', icon: ListTree, hide: '' },
            { id: 'elements', label: 'Бібліотека', icon: LayoutGrid, hide: 'lg:hidden' },
          ] as const).map(({ id, label, icon: Icon, hide }) => (
            <button
              key={id}
              type="button"
              onClick={() => setOpenPanel(id)}
              className={`${hide} flex-1 min-h-10 px-2 rounded-lg border border-[#D5DCE6] text-slate-700 text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer`}
            >
              <Icon className="w-4 h-4 shrink-0 text-[#2563EB]" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Right Elements Panel (Screen 2) */}
      <aside
        aria-label="Бібліотека і правила"
        className={`${panelClass('elements')} lg:static lg:z-auto lg:flex lg:w-[360px] xl:w-[400px] lg:pt-0 flex-col shrink-0 border-l border-[#E6EAF0] bg-white overflow-hidden`}
      >
        {openPanel === 'elements' && closePanelButton}
        <div className="px-4 pt-3.5 shrink-0 border-b border-[#E6EAF0]">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setDraftingTab('library')}
              className={`pb-2.5 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                draftingTab === 'library'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-slate-500 hover:text-[#111827]'
              }`}
            >
              Бібліотека <span className="text-[11px] font-mono tabular-nums ml-1 opacity-75">{library.clauses.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setDraftingTab('structure')}
              className={`pb-2.5 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                draftingTab === 'structure'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-slate-500 hover:text-[#111827]'
              }`}
            >
              Правила і поля <span className="text-[11px] font-mono tabular-nums ml-1 opacity-75">{document.clauses.length}</span>
            </button>
          </div>
        </div>

        <div className={`flex-1 min-h-0 ${draftingTab === 'library' ? 'p-3.5 pb-2 flex flex-col overflow-hidden' : 'p-4 overflow-y-auto'}`}>
          {draftingTab === 'library' ? (
            <ClauseLibrary
              {...library}
              documentClauseIds={documentClauseIds}
              selectedClause={selectedClauseInDoc}
              selectedClauseNumber={selectedClauseNumber}
              onToggleAddClause={startInserting}
            />
          ) : (
            <TemplateClauseEditor
              document={document}
              onUpdateDocument={editor.setDocument}
              template={template}
              onTemplateChange={editor.updateInfo}
              selectedClauseId={selectedClauseId}
              onSelectClause={editor.setSelectedClauseId}
              onEditClause={onEditClause}
              onSwitchToLibrary={() => setDraftingTab('library')}
              showToast={showToast}
            />
          )}
        </div>
      </aside>
    </main>
  );
};
