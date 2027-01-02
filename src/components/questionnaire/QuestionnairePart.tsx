import React, { useEffect, useRef, useState } from 'react';
import { Cloud, CloudCheck, CloudOff, Copy, FilePlus2, FileText, Layers, Loader2, Lock, Printer, ShieldCheck } from 'lucide-react';
import type { ContractManager, ContractSaveStatus } from '../../hooks/useContractManager';
import { SampleTemplate } from '../../types';
import { toMillis } from '../../services/firebaseService';
import { copyDocumentText, downloadDocx } from '../../services/documentActions';
import { printDocument } from '../../services/documentTextService';
import { HomeLayout, type AppPart } from '../common/HomeLayout';
import { DocumentTable } from '../common/DocumentTable';
import { WorkspaceHeader } from '../common/WorkspaceHeader';
import { ContractConflictBanner } from '../common/ContractConflictBanner';
import type { UserMenuProps } from '../common/UserMenu';
import { FillingView } from './FillingView';
import { SuccessView } from './SuccessView';

interface QuestionnairePartProps {
  manager: ContractManager;
  userMenu: UserMenuProps;
  onPartChange: (part: AppPart) => void;
  onOpenTrash: () => void;
  /** Template from a direct link: its questionnaire opens as soon as the data is loaded. */
  linkedTemplateId?: string;
  onLinkUsed: () => void;
  /** Opens the text of the open contract as a new template in the constructor. */
  onMakeTemplate: () => void;
}

const SECTIONS = [
  { id: 'new', label: 'Новий договір', hint: 'Виберіть шаблон, щоб заповнити анкету', icon: FilePlus2 },
  { id: 'contracts', label: 'Мої договори', hint: 'Натисніть на договір, щоб продовжити заповнення', icon: FileText },
] as const;

const SAVE_STATUS: Record<ContractSaveStatus, { label: string; className: string; icon: React.ReactNode }> = {
  pristine: { label: 'Новий договір', className: 'text-slate-500', icon: <Cloud className="w-3.5 h-3.5 text-slate-400 shrink-0" /> },
  dirty: { label: 'Є зміни', className: 'text-amber-700', icon: <Cloud className="w-3.5 h-3.5 text-slate-400 shrink-0" /> },
  saving: { label: 'Збереження…', className: 'text-[#2563EB]', icon: <Loader2 className="w-3.5 h-3.5 text-[#2563EB] animate-spin shrink-0" /> },
  saved: { label: 'Збережено', className: 'text-slate-500', icon: <CloudCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" /> },
  error: { label: 'Помилка збереження', className: 'text-rose-600', icon: <CloudOff className="w-3.5 h-3.5 text-rose-600 shrink-0" /> },
  conflict: { label: 'Конфлікт версій', className: 'text-orange-600', icon: <CloudOff className="w-3.5 h-3.5 text-orange-600 shrink-0" /> },
  readonly: { label: 'Лише читання', className: 'text-slate-500', icon: <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" /> },
};

/** Filling contracts in by saved templates. The text of a contract is not edited here. */
export const QuestionnairePart: React.FC<QuestionnairePartProps> = ({
  manager, userMenu, onPartChange, onOpenTrash, linkedTemplateId, onLinkUsed, onMakeTemplate,
}) => {
  const { document, templates, clauses, contracts, showToast, hasOpenContract, saveStatus } = manager;
  const { canWrite } = userMenu;
  const [screen, setScreen] = useState<'home' | 'contract' | 'success'>('home');
  const [section, setSection] = useState<'new' | 'contracts'>('new');

  /** Opens the screen only if the contract was really opened (otherwise a toast explains why). */
  const openIf = async (opened: Promise<boolean>) => {
    if (await opened) setScreen('contract');
  };
  const start = (tpl: SampleTemplate) => openIf(manager.handleApplyTemplate(tpl));

  const isReady = manager.isRestored && templates.length > 0 && clauses.length > 0;
  const usedLink = useRef('');
  useEffect(() => {
    if (!linkedTemplateId || !isReady || usedLink.current === linkedTemplateId) return;
    usedLink.current = linkedTemplateId;
    onLinkUsed();
    const tpl = templates.find((t) => t.id === linkedTemplateId);
    if (tpl) void start(tpl);
    else showToast('Шаблон із посилання не знайдено. Можливо, його видалено');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedTemplateId, isReady]);

  if (screen === 'success' && hasOpenContract) {
    return (
      <SuccessView
        document={document}
        onDownloadDocx={() => void downloadDocx(document, {}, showToast)}
        onCreateAnother={() => { setSection('new'); setScreen('home'); }}
        onBackToContract={() => setScreen('contract')}
        onBackToList={() => { setSection('contracts'); setScreen('home'); }}
      />
    );
  }

  // The contract may have been closed meanwhile (moved to the trash by another user)
  if (screen !== 'home' && hasOpenContract) {
    const status = SAVE_STATUS[saveStatus];
    return (
      <>
        <WorkspaceHeader
          title={<h1 className="min-w-0 text-[17px] sm:text-[18px] font-bold text-[#111827] truncate tracking-tight">{document.title || 'Новий договір'}</h1>}
          onBack={() => setScreen('home')}
          backTitle="До списку договорів"
          status={{
            ...status,
            title: saveStatus === 'error' && manager.saveError
              ? `Помилка: ${manager.saveError}. Натисніть, щоб повторити`
              : manager.lastSavedAt
                ? `Останнє збереження: ${new Date(manager.lastSavedAt).toLocaleTimeString('uk-UA')}`
                : undefined,
            onClick: saveStatus === 'error' ? manager.handleRetrySave : undefined,
          }}
          menuItems={[
            { label: 'Аудит договору', icon: ShieldCheck, action: () => manager.handleRunAudit(document) },
            { label: 'Скопіювати текст', icon: Copy, action: () => void copyDocumentText(document, showToast) },
            { label: 'Друк', icon: Printer, action: printDocument },
            ...(canWrite ? [{ label: 'Створити шаблон із цього договору', icon: Layers, action: onMakeTemplate }] : []),
          ]}
          onDownloadDocx={(options) => void downloadDocx(document, options, showToast)}
          userMenu={userMenu}
        />
        {manager.contractConflict && (
          <ContractConflictBanner
            kind="contract"
            conflict={manager.contractConflict}
            onTakeRemote={manager.handleContractConflictTakeRemote}
            onOverwrite={manager.handleContractConflictOverwrite}
            onSaveCopy={manager.handleContractConflictSaveCopy}
          />
        )}
        <FillingView
          key={document.id}
          document={document}
          qaAnswers={manager.qaAnswers}
          onAnswerChange={manager.handleQaAnswerChange}
          onVariableChange={manager.handleVariableChange}
          onUpdateDocument={manager.setDocument}
          showToast={showToast}
          footer={
            <button
              type="button"
              disabled={!canWrite}
              title={canWrite ? undefined : 'Недостатньо прав для збереження договору'}
              onClick={async () => { if (await manager.handleSaveContractNow()) setScreen('success'); }}
              className="w-full h-10 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white rounded-lg text-[13.5px] font-semibold cursor-pointer"
            >
              Створити договір
            </button>
          }
        />
      </>
    );
  }

  return (
    <HomeLayout<'new' | 'contracts'>
      part="questionnaire"
      onPartChange={onPartChange}
      sections={SECTIONS}
      section={section}
      onSectionChange={setSection}
      trashCount={manager.deletedContracts.length}
      onOpenTrash={onOpenTrash}
      // An untouched contract is not worth returning to
      goBack={hasOpenContract && saveStatus !== 'pristine'
        ? { label: 'До договору', title: `Повернутися до договору «${document.title}»`, onClick: () => setScreen('contract') }
        : undefined}
      userMenu={userMenu}
    >
      {section === 'new' ? (
        <DocumentTable
          key="new"
          icon={Layers}
          detailsLabel="Категорія"
          sizeLabel="Питань"
          searchPlaceholder="Пошук шаблонів..."
          emptyText="Готових шаблонів поки немає. Їх створюють у конструкторі."
          rows={templates.map((t) => ({
            id: t.id,
            title: t.name || 'Без назви',
            details: t.category || '',
            size: String(t.questionnaire?.length ?? 0),
            updatedAt: toMillis(t.updatedAt) ?? 0,
            open: () => void start(t),
          }))}
        />
      ) : (
        <DocumentTable
          key="contracts"
          icon={FileText}
          detailsLabel="Сторони"
          sizeLabel="Обсяг"
          searchPlaceholder="Пошук за назвою або стороною..."
          emptyText="Договорів поки немає. Виберіть шаблон у розділі «Новий договір»."
          rows={contracts.map((c) => ({
            id: c.id,
            title: c.title || 'Без назви',
            details: [c.partyAName, c.partyBName].filter(Boolean).join(' — '),
            size: `${c.clauseCount} п.`,
            updatedAt: c.updatedAtMs ?? 0,
            isOpen: hasOpenContract && c.id === document.id,
            open: () => void openIf(manager.handleOpenContract(c.id)),
            remove: canWrite ? () => void manager.handleDeleteContract(c.id) : undefined,
          }))}
        />
      )}
    </HomeLayout>
  );
};
