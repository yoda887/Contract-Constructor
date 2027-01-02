import React, { lazy, Suspense, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useContractManager } from './hooks/useContractManager';
import { useAppRoute } from './hooks/ui/useAppRoute';
import { useAuth } from './contexts/AuthContext';
import { LoginScreen } from './components/auth/LoginScreen';
import { AuditModal } from './components/common/AuditModal';
import { ConfirmDialog } from './components/common/ConfirmDialog';
import { ModalLoading } from './components/common/ModalLoading';
import { ToastContainer } from './components/common/ToastContainer';
import { ConstructorPart, type ConstructorScreen } from './components/constructor/ConstructorPart';
import { ConflictModal } from './components/modals/ConflictModal';
import { QuestionnairePart } from './components/questionnaire/QuestionnairePart';
import { downloadBlob } from './utils/download';

// Opened rarely, so loaded on first open instead of being part of the main bundle
const ApiAccessModal = lazy(() => import('./components/modals/ApiAccessModal').then((m) => ({ default: m.ApiAccessModal })));
const MigrationModal = lazy(() => import('./components/modals/MigrationModal').then((m) => ({ default: m.MigrationModal })));
const TrashModal = lazy(() => import('./components/modals/TrashModal').then((m) => ({ default: m.TrashModal })));

/**
 * Two independent parts with their own addresses: the constructor edits templates,
 * the questionnaire makes contracts from saved ones. Here is only what both share.
 */
export default function App() {
  const { user, isAuthReady, isOwnerAdmin, isAuthorized, accessRole, logout } = useAuth();
  const canWrite = accessRole === 'owner' || accessRole === 'read_write';
  const manager = useContractManager(isAuthReady && isAuthorized, canWrite);
  const route = useAppRoute();
  const { showToast, templateEditor } = manager;

  const [constructorScreen, setConstructorScreen] = useState<ConstructorScreen>('home');
  const [confirmMakeTemplate, setConfirmMakeTemplate] = useState(false);
  const [showApiAccessModal, setShowApiAccessModal] = useState(false);
  const [showTrashModal, setShowTrashModal] = useState(false);
  const [showMigrationModal, setShowMigrationModal] = useState(false);

  if (!isAuthReady || !user || !isAuthorized) {
    return <LoginScreen />;
  }

  const userMenu = {
    userEmail: user.email,
    isOwnerAdmin,
    canWrite,
    onOpenApiAccessModal: () => setShowApiAccessModal(true),
    onOpenMigrationModal: () => setShowMigrationModal(true),
    onLogout: logout,
  };

  const handleExportXml = async () => {
    try {
      const { exportClausesToXml } = await import('./services/xmlImportService');
      const xml = exportClausesToXml(manager.folders, manager.clauses, { rootName: 'Boiler Plate' });
      downloadBlob(new Blob([xml], { type: 'application/xml;charset=utf-8' }), 'clauses.xml');
      showToast(`Експортовано пунктів: ${manager.clauses.length} (clauses.xml)`);
    } catch (err) {
      console.error('XML Export Error:', err);
      showToast('Не вдалося експортувати XML');
    }
  };

  /** The text and the questions of the contract, without the answers and the parties' details. */
  const makeTemplateFromContract = () => {
    const { document } = manager;
    const title = document.title.split('№')[0].trim();
    templateEditor.openNew({
      name: title || 'Новий договір',
      partyARole: document.partyA.role,
      partyBRole: document.partyB.role,
      clauseIds: document.clauses.map((c) => c.id),
      clauses: document.clauses,
      questionnaire: document.questionnaire,
    });
    setConstructorScreen('template');
    route.goTo('constructor');
  };

  return (
    <div className="h-screen overflow-hidden bg-[#F7F9FC] flex flex-col font-ui-sans text-[#111827] antialiased selection:bg-[#2563EB]/15 selection:text-[#111827]">
      {manager.schemaWarning && (
        <div className="bg-amber-500 text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 shrink-0">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{manager.schemaWarning}</span>
        </div>
      )}

      {route.part === 'constructor' ? (
        <ConstructorPart
          manager={manager}
          userMenu={userMenu}
          screen={constructorScreen}
          onScreenChange={setConstructorScreen}
          onPartChange={route.goTo}
          onOpenTrash={() => setShowTrashModal(true)}
          onExportXml={handleExportXml}
        />
      ) : (
        <QuestionnairePart
          manager={manager}
          userMenu={userMenu}
          onPartChange={route.goTo}
          onOpenTrash={() => setShowTrashModal(true)}
          linkedTemplateId={route.templateId}
          onLinkUsed={route.dropTemplate}
          onMakeTemplate={() => (templateEditor.hasUnsavedWork ? setConfirmMakeTemplate(true) : makeTemplateFromContract())}
        />
      )}

      {confirmMakeTemplate && (
        <ConfirmDialog
          title="Відкрити без збереження?"
          text={`У конструкторі відкрито шаблон «${templateEditor.template?.name ?? ''}» з незбереженими змінами. Вони зникнуть.`}
          confirmLabel="Відкрити без збереження"
          onCancel={() => setConfirmMakeTemplate(false)}
          onConfirm={() => { setConfirmMakeTemplate(false); makeTemplateFromContract(); }}
        />
      )}

      <AuditModal isOpen={manager.showAuditModal} onClose={() => manager.setShowAuditModal(false)} result={manager.auditResult} />

      {isOwnerAdmin && showApiAccessModal && (
        <Suspense fallback={<ModalLoading />}>
          <ApiAccessModal isOpen onClose={() => setShowApiAccessModal(false)} showToast={showToast} />
        </Suspense>
      )}

      {isOwnerAdmin && showMigrationModal && (
        <Suspense fallback={<ModalLoading />}>
          <MigrationModal isOpen onClose={() => setShowMigrationModal(false)} onExportXml={handleExportXml} showToast={showToast} />
        </Suspense>
      )}

      {showTrashModal && (
        <Suspense fallback={<ModalLoading />}>
          <TrashModal
            isOpen
            onClose={() => setShowTrashModal(false)}
            // Each part shows what is deleted in it
            deletedFolders={route.part === 'constructor' ? manager.deletedFolders : []}
            deletedClauses={route.part === 'constructor' ? manager.deletedClauses : []}
            onRestoreGroup={manager.handleRestoreTrashGroup}
            onPurgeItem={manager.handlePurgeTrashItem}
            onPurgeAllExpired={manager.handlePurgeAllExpired}
            deletedTemplates={route.part === 'constructor' ? manager.deletedTemplates : []}
            deletedContracts={route.part === 'questionnaire' ? manager.deletedContracts : []}
            onRestoreDocument={manager.handleRestoreTrashDocument}
          />
        </Suspense>
      )}

      <ConflictModal
        conflict={manager.activeConflict}
        onTakeRemote={manager.handleResolveConflictTakeRemote}
        onOverwrite={manager.handleResolveConflictOverwrite}
        onSaveCopy={manager.handleResolveConflictSaveCopy}
        onCancel={() => manager.setActiveConflict(null)}
      />

      <ToastContainer message={manager.toastMessage} />
    </div>
  );
}
