import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Folder,
  FolderOpen,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  Plus,
  BookOpen,
  Star,
  ChevronDownCircle,
  FileCode2,
  Download,
  Trash2,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { Clause, FolderNode } from '../../types';
import { ClauseCard } from './ClauseCard';
import { sortByOrderAndName } from '../../services/firebaseService';
import { parseQuery, matchesQuery, clauseHaystack, highlightRegex, SearchScope } from '../../utils/clauseSyntax';

interface ClauseLibraryProps {
  clauses: Clause[];
  folders: FolderNode[];
  trashCount?: number;
  documentClauseIds: string[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  expandedFolderIds: string[];
  onToggleExpandFolder: (folderId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onlyFavorites: boolean;
  onToggleOnlyFavorites: () => void;
  selectedClause?: Clause | null;
  selectedClauseNumber?: number | null;
  onToggleAddClause: (clause: Clause, position?: 'above' | 'below' | 'start' | 'end', relativeToClauseId?: string) => void;
  onEditClause: (clause: Clause) => void;
  onDeleteClause: (clauseId: string) => void;
  onCreateFolder?: (name: string, parentId?: string) => Promise<void> | void;
  onRenameFolder?: (folder: FolderNode, newName: string) => Promise<void> | void;
  onDeleteFolder?: (folderId: string) => Promise<void> | void;
  onReorderLibraryClause?: (clauseId: string, folderId: string, direction: 'up' | 'down') => Promise<void> | void;
  onOpenTrashModal?: () => void;
  onOpenNewClauseModal?: () => void;
  onOpenXmlImportModal?: () => void;
  onExportXml?: () => void;
}

export const ClauseLibrary: React.FC<ClauseLibraryProps> = ({
  clauses,
  folders,
  trashCount = 0,
  documentClauseIds,
  selectedCategory,
  onSelectCategory: _onSelectCategory,
  selectedFolderId,
  onSelectFolder,
  expandedFolderIds,
  onToggleExpandFolder,
  searchQuery,
  onSearchChange,
  onlyFavorites,
  onToggleOnlyFavorites,
  selectedClause,
  selectedClauseNumber,
  onToggleAddClause,
  onEditClause,
  onDeleteClause,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onReorderLibraryClause,
  onOpenTrashModal,
  onOpenNewClauseModal,
  onOpenXmlImportModal,
  onExportXml,
}) => {
  const INITIAL_BATCH_SIZE = 20;
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_BATCH_SIZE);
  const [isFolderSectionOpen, setIsFolderSectionOpen] = useState<boolean>(true);
  // Как в библиотеке Word: где искать, язык текста карточек, развернуть все
  const [scope, setScope] = useState<SearchScope>('all');
  const [lang, setLang] = useState<'ru' | 'en'>('ru');
  const [expandAll, setExpandAll] = useState(false);

  // Inline folder CRUD UI states (no window.prompt / window.confirm)
  const [creatingParentId, setCreatingParentId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderValue, setRenameFolderValue] = useState('');
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);

  useEffect(() => {
    setVisibleCount(INITIAL_BATCH_SIZE);
  }, [searchQuery, selectedCategory, selectedFolderId, onlyFavorites, scope]);

  const activeFolders = useMemo(
    () => sortByOrderAndName(folders.filter((f) => !f.deleted)),
    [folders]
  );

  const folderById = useMemo(() => {
    const m: Record<string, FolderNode> = {};
    folders.forEach((f) => { if (!f.deleted) m[f.id] = f; });
    return m;
  }, [folders]);

  // Папка вместе с вложенными (как в Word)
  const inFolder = (c: Clause, folderId: string) => {
    let f = folderById[c.folderId || ''];
    let guard = 0;
    while (f && guard++ < 50) {
      if (f.id === folderId) return true;
      f = folderById[f.parentId || ''];
    }
    return folderId === '' && !c.folderId;
  };

  // Путь папки для карточки: "A » B » C"
  const folderPath = (folderId?: string) => {
    const parts: string[] = [];
    let f = folderById[folderId || ''];
    let guard = 0;
    while (f && guard++ < 50) {
      parts.unshift(f.name);
      f = folderById[f.parentId || ''];
    }
    return parts.join(' » ');
  };

  // Запрос как в Word: все слова обязательны, "фраза", -исключение; е = ё
  const query = useMemo(() => parseQuery(searchQuery), [searchQuery]);
  const highlight = useMemo(() => highlightRegex(query), [query]);

  // Filter active clauses efficiently with useMemo (never show deleted == true)
  const filteredClauses = useMemo(() => {
    const active = clauses.filter((c) => !c.deleted);
    const hasQuery = query.words.length || query.phrases.length || query.excludes.length;
    const filtered = active.filter((c) => {
      if (onlyFavorites && !c.isFavorite) return false;
      if (selectedCategory !== 'all' && c.category !== selectedCategory) return false;
      if (selectedFolderId !== null && !inFolder(c, selectedFolderId)) return false;
      if (hasQuery) {
        const hay = clauseHaystack(c, scope) + (scope === 'all' ? ' \n ' + (c.comments || '') + ' ' + (c.tags || []).join(' ') : '');
        return matchesQuery(hay, query);
      }
      return true;
    });
    return sortByOrderAndName(filtered);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clauses, onlyFavorites, selectedCategory, selectedFolderId, query, scope, folderById]);

  const displayedClauses = useMemo(() => {
    return filteredClauses.slice(0, visibleCount);
  }, [filteredClauses, visibleCount]);

  const canReorderInCurrentView = Boolean(
    onReorderLibraryClause &&
    selectedFolderId !== null &&
    !searchQuery.trim() &&
    !onlyFavorites &&
    selectedCategory === 'all'
  );

  const submitNewFolder = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed || !onCreateFolder) return;
    await onCreateFolder(trimmed, creatingParentId || '');
    setNewFolderName('');
    setCreatingParentId(null);
  };

  const submitRenameFolder = async (folder: FolderNode) => {
    const trimmed = renameFolderValue.trim();
    if (!trimmed || !onRenameFolder) return;
    await onRenameFolder(folder, trimmed);
    setRenamingFolderId(null);
    setRenameFolderValue('');
  };

  // Render recursive folder node
  const renderFolderNode = (node: FolderNode) => {
    const isExpanded = expandedFolderIds.includes(node.id);
    const isSelected = selectedFolderId === node.id;
    const children = activeFolders.filter((f) => (f.parentId || '') === node.id);
    const hasChildren = children.length > 0;
    const isRenaming = renamingFolderId === node.id;
    const isConfirmingDelete = confirmDeleteFolderId === node.id;

    return (
      <div key={node.id} className="text-xs">
        <div
          className={`group flex items-center justify-between gap-1 py-1 px-1.5 rounded-lg cursor-pointer transition-colors ${
            isSelected ? 'bg-blue-100/80 text-blue-900 font-bold' : 'hover:bg-slate-100 text-slate-700'
          }`}
          onClick={() => {
            if (!isRenaming) onSelectFolder(node.id);
          }}
        >
          <div className="flex items-center space-x-1 min-w-0 flex-1">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpandFolder(node.id);
                }}
                className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
              >
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <span className="w-4 shrink-0" />
            )}

            {isExpanded ? (
              <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            ) : (
              <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}

            {isRenaming ? (
              <div className="flex items-center gap-1 flex-1" onClick={(e) => e.stopPropagation()}>
                <input
                  type="text"
                  autoFocus
                  value={renameFolderValue}
                  onChange={(e) => setRenameFolderValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitRenameFolder(node);
                    if (e.key === 'Escape') setRenamingFolderId(null);
                  }}
                  className="flex-1 min-w-0 px-1.5 py-0.5 text-xs bg-white border border-blue-400 rounded focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => submitRenameFolder(node)}
                  className="p-0.5 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
                  title="Сохранить имя"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingFolderId(null)}
                  className="p-0.5 text-slate-400 hover:bg-slate-200 rounded cursor-pointer"
                  title="Отмена"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <span className="truncate">{node.name}</span>
            )}
          </div>

          {!isRenaming && (
            <div
              className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {isConfirmingDelete ? (
                <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                  <span className="text-[10px] font-bold text-rose-700">В корзину?</span>
                  <button
                    type="button"
                    onClick={async () => {
                      if (onDeleteFolder) await onDeleteFolder(node.id);
                      setConfirmDeleteFolderId(null);
                    }}
                    className="text-[10px] font-bold text-white bg-rose-600 hover:bg-rose-700 px-1 rounded cursor-pointer"
                  >
                    Да
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteFolderId(null)}
                    className="text-[10px] font-bold text-slate-600 hover:text-slate-900 px-1 cursor-pointer"
                  >
                    Нет
                  </button>
                </div>
              ) : (
                <>
                  {onCreateFolder && (
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingParentId(node.id);
                        setNewFolderName('');
                        if (!isExpanded) onToggleExpandFolder(node.id);
                      }}
                      className="p-0.5 text-slate-400 hover:text-blue-600 rounded cursor-pointer"
                      title="Создать подпапку"
                    >
                      <FolderPlus className="w-3 h-3" />
                    </button>
                  )}
                  {onRenameFolder && (
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingFolderId(node.id);
                        setRenameFolderValue(node.name);
                      }}
                      className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                      title="Переименовать папку"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  {onDeleteFolder && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFolderId(node.id)}
                      className="p-0.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                      title="Переместить папку, подпапки и пункты в корзину"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Inline subfolder creator */}
        {creatingParentId === node.id && (
          <div className="pl-6 pr-1 py-1 flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitNewFolder();
                if (e.key === 'Escape') setCreatingParentId(null);
              }}
              placeholder="Имя подпапки..."
              className="flex-1 min-w-0 px-2 py-0.5 text-xs bg-white border border-blue-400 rounded focus:outline-none"
            />
            <button
              type="button"
              onClick={submitNewFolder}
              className="p-1 bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
              title="Создать"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setCreatingParentId(null)}
              className="p-1 text-slate-500 hover:bg-slate-200 rounded cursor-pointer"
              title="Отмена"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {hasChildren && isExpanded && (
          <div className="pl-3 border-l border-slate-200 ml-2 space-y-0.5 mt-0.5">
            {children.map((child) => renderFolderNode(child))}
          </div>
        )}
      </div>
    );
  };

  // Top-level folders have parentId === "" (or legacy null/undefined)
  const rootFolders = activeFolders.filter((f) => !f.parentId);

  return (
    <div className="h-full flex flex-col min-h-0 space-y-3 cb-ui">
      {/* Fixed Top Controls */}
      <div className="shrink-0 space-y-2.5">
        {/* Top Search & Actions */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder='Текст для поиска  ("фраза", -исключить)'
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="cb-search"
            />
          </div>

          <button
            type="button"
            onClick={onToggleOnlyFavorites}
            className={`p-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer flex items-center space-x-1 ${
              onlyFavorites
                ? 'bg-amber-50 border-amber-300 text-amber-700 shadow-2xs'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
            title="Фильтр избранных клауз"
          >
            <Star className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-amber-400 text-amber-500' : ''}`} />
          </button>

          {onOpenTrashModal && (
            <button
              type="button"
              onClick={onOpenTrashModal}
              className={`relative p-1.5 rounded-lg border transition-all shadow-2xs hover:shadow-xs flex items-center justify-center cursor-pointer ${
                trashCount > 0
                  ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
              title={`Корзина (${trashCount})`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {trashCount > 0 && (
                <span className="ml-1 text-[10px] font-extrabold font-mono">{trashCount}</span>
              )}
            </button>
          )}

          {onOpenXmlImportModal && (
            <button
              type="button"
              onClick={onOpenXmlImportModal}
              className="p-1.5 bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg transition-all shadow-2xs hover:shadow-xs flex items-center justify-center cursor-pointer"
              title="Импорт клауз и папок из XML файла"
            >
              <FileCode2 className="w-3.5 h-3.5 text-blue-600 stroke-[2.2]" />
            </button>
          )}

          {onExportXml && (
            <button
              type="button"
              onClick={onExportXml}
              className="p-1.5 bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg transition-all shadow-2xs hover:shadow-xs flex items-center justify-center cursor-pointer"
              title="Экспорт базы клауз и папок в XML (формат clauses.xml)"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 stroke-[2.2]" />
            </button>
          )}

          {onOpenNewClauseModal && (
            <button
              type="button"
              onClick={onOpenNewClauseModal}
              className="p-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg transition-all shadow-2xs hover:shadow-xs flex items-center justify-center cursor-pointer"
              title="Создать новую клаузу в библиотеке"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          )}
        </div>

        {/* Folder Tree Filter (Collapsible Header) */}
        <div className="bg-slate-50/90 rounded-xl p-2.5 border border-slate-200/80 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-500 uppercase tracking-wider px-1">
            <button
              type="button"
              onClick={() => setIsFolderSectionOpen(!isFolderSectionOpen)}
              className="flex items-center space-x-1.5 text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
              title={isFolderSectionOpen ? 'Свернуть рубрикатор' : 'Развернуть рубрикатор'}
            >
              {isFolderSectionOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
              <BookOpen className="w-3 h-3 text-blue-600" />
              <span>Папки рубрикатора</span>
              {!isFolderSectionOpen && selectedFolderId && (
                <span className="ml-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-800 normal-case border border-blue-200/60">
                  {activeFolders.find((f) => f.id === selectedFolderId)?.name || 'Выбрана папка'}
                </span>
              )}
            </button>
            <div className="flex items-center gap-2">
              {onCreateFolder && (
                <button
                  type="button"
                  onClick={() => {
                    setIsFolderSectionOpen(true);
                    setCreatingParentId('');
                    setNewFolderName('');
                  }}
                  className="text-slate-500 hover:text-blue-600 transition-colors cursor-pointer"
                  title="Создать новую папку верхнего уровня"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              )}
              {selectedFolderId !== null && (
                <button
                  type="button"
                  onClick={() => onSelectFolder(null)}
                  className="text-blue-600 hover:underline capitalize text-[11px] font-semibold cursor-pointer"
                >
                  Сбросить
                </button>
              )}
            </div>
          </div>

          {isFolderSectionOpen && (
            <div className="max-h-36 overflow-y-auto space-y-0.5 pr-1 pt-1 scrollbar-thin">
              {creatingParentId === '' && (
                <div className="pb-1 flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitNewFolder();
                      if (e.key === 'Escape') setCreatingParentId(null);
                    }}
                    placeholder="Новая корневая папка..."
                    className="flex-1 min-w-0 px-2 py-0.5 text-xs bg-white border border-blue-400 rounded focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={submitNewFolder}
                    className="p-1 bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
                    title="Создать"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatingParentId(null)}
                    className="p-1 text-slate-500 hover:bg-slate-200 rounded cursor-pointer"
                    title="Отмена"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
              {rootFolders.map((rf) => renderFolderNode(rf))}
            </div>
          )}
        </div>

        {/* Строка под поиском — как в Word: Найдено, где искать, язык, развернуть */}
        <div className="cb-sub flex items-center gap-2 flex-wrap px-1 pt-0.5">
          <span>Найдено: {filteredClauses.length}</span>
          <select className="cb-select" value={scope} onChange={(e) => setScope(e.target.value as SearchScope)} title="Где искать">
            <option value="all">везде</option>
            <option value="name">в названиях</option>
            <option value="text">в тексте</option>
          </select>
          <select className="cb-select" value={lang} onChange={(e) => setLang(e.target.value as 'ru' | 'en')} title="Язык текста">
            <option value="ru">Українська</option>
            <option value="en">English</option>
          </select>
          <label className="flex items-center gap-1 cursor-pointer ml-auto">
            <input type="checkbox" checked={expandAll} onChange={(e) => setExpandAll(e.target.checked)} />
            Развернуть
          </label>
          {filteredClauses.length > INITIAL_BATCH_SIZE && (
            <span className="w-full text-[11px] text-slate-400">
              Показано {displayedClauses.length} из {filteredClauses.length}
            </span>
          )}
        </div>
      </div>

      {/* Clause Cards List (Scrollable Area) */}
      <div className="flex-1 overflow-y-auto min-h-0 pl-4 pr-2 pt-3.5 pb-4">
        {filteredClauses.length === 0 ? (
          <div className="p-8 text-center bg-slate-50/80 rounded-2xl border border-dashed border-slate-200 space-y-2.5">
            <div className="w-10 h-10 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
              <Search className="w-5 h-5" />
            </div>
            <p className="text-xs text-slate-600 font-medium">
              По вашему запросу ничего не найдено
            </p>
            {(searchQuery || selectedFolderId !== null || onlyFavorites) && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onSelectFolder(null);
                  if (onlyFavorites) onToggleOnlyFavorites();
                }}
                className="text-xs text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
              >
                Сбросить фильтры поиска
              </button>
            )}
          </div>
        ) : (
          <>
            {displayedClauses.map((clause, idx) => (
              <ClauseCard
                key={clause.id}
                clause={clause}
                inDocument={false}
                folderPath={folderPath(clause.folderId)}
                highlight={highlight}
                lang={lang}
                expanded={expandAll}
                selectedClause={selectedClause}
                selectedClauseNumber={selectedClauseNumber}
                hasClauses={documentClauseIds.length > 0}
                canMoveUp={canReorderInCurrentView && idx > 0}
                canMoveDown={canReorderInCurrentView && idx < filteredClauses.length - 1}
                onMoveUp={
                  canReorderInCurrentView && onReorderLibraryClause
                    ? () => onReorderLibraryClause(clause.id, selectedFolderId || '', 'up')
                    : undefined
                }
                onMoveDown={
                  canReorderInCurrentView && onReorderLibraryClause
                    ? () => onReorderLibraryClause(clause.id, selectedFolderId || '', 'down')
                    : undefined
                }
                onToggleAdd={onToggleAddClause}
                onEdit={onEditClause}
                onDelete={onDeleteClause}
              />
            ))}

            {visibleCount < filteredClauses.length && (
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 20)}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-1.5 border border-slate-200/80 cursor-pointer shadow-2xs"
              >
                <ChevronDownCircle className="w-4 h-4 text-slate-500" />
                <span>Показать еще ({filteredClauses.length - visibleCount} пунктов)</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
