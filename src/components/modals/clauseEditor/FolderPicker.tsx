import React, { useMemo, useRef, useState } from 'react';
import { Folder, FolderOpen, ChevronRight, ChevronDown, ListTree, Route } from 'lucide-react';
import { FolderNode } from '../../../types';
import { FALLBACK_CATEGORIES, buildFolderTree } from './clauseFormModel';
import { useClickOutside } from '../../../hooks/ui/useClickOutside';

interface FolderPickerProps {
  folders: FolderNode[];
  folderId?: string;
  category?: string;
  /** null = без папки (корінь). Вибір папки також оновлює категорію її назвою. */
  onSelectFolder: (folder: FolderNode | null) => void;
  /** Використовується, коли дерево папок порожнє: вибір базової категорії. */
  onSelectCategory: (category: string) => void;
}

/** Вибір розташування пункту в бібліотеці: шлях («хлібні крихти») або вбудоване дерево папок. */
export const FolderPicker: React.FC<FolderPickerProps> = ({
  folders,
  folderId,
  category,
  onSelectFolder,
  onSelectCategory,
}) => {
  const [locationMode, setLocationMode] = useState<'path' | 'tree'>('path');
  const [isTreeDropdownOpen, setIsTreeDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useClickOutside(dropdownRef, () => setIsTreeDropdownOpen(false), isTreeDropdownOpen);

  const folderTree = useMemo(() => buildFolderTree(folders), [folders]);

  const currentFolderName = useMemo(() => {
    if (!folderId) return 'Без папки (корінь)';
    const found = folders.find((f) => f.id === folderId);
    return found ? found.name : category || folderId;
  }, [folders, folderId, category]);

  const renderFolderTreeNodes = (nodes: FolderNode[], level = 0) => (
    <ul className={level === 0 ? 'space-y-0.5' : 'pl-4 mt-0.5 space-y-0.5 border-l border-[#E6EAF0] ml-2.5'}>
      {level === 0 && (
        <li>
          <button
            type="button"
            onClick={() => {
              onSelectFolder(null);
              setIsTreeDropdownOpen(false);
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[12.5px] transition-colors flex items-center gap-2 cursor-pointer ${
              !folderId
                ? 'bg-[#EEF4FF] text-[#1D4ED8] font-semibold'
                : 'hover:bg-[#F7F9FC] text-slate-700'
            }`}
          >
            <FolderOpen className={`w-3.5 h-3.5 shrink-0 ${!folderId ? 'text-[#2563EB]' : 'text-slate-400'}`} />
            <span className="truncate">Без папки (корінь)</span>
          </button>
        </li>
      )}
      {nodes.map((node) => {
        const selected = folderId === node.id;
        return (
          <li key={node.id}>
            <button
              type="button"
              onClick={() => {
                onSelectFolder(node);
                setIsTreeDropdownOpen(false);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[12.5px] transition-colors flex items-center gap-2 cursor-pointer ${
                selected
                  ? 'bg-[#EEF4FF] text-[#1D4ED8] font-semibold'
                  : 'hover:bg-[#F7F9FC] text-slate-700'
              }`}
            >
              <Folder className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-[#2563EB]' : 'text-slate-400'}`} />
              <span className="truncate">{node.name}</span>
            </button>
            {node.children && node.children.length > 0 && renderFolderTreeNodes(node.children, level + 1)}
          </li>
        );
      })}
    </ul>
  );

  const renderFallbackCategories = (closeOnPick: boolean) => (
    <div className="space-y-0.5">
      {FALLBACK_CATEGORIES.map((cat) => {
        const selected = category === cat;
        return (
          <button
            key={cat}
            type="button"
            onClick={() => {
              onSelectCategory(cat);
              if (closeOnPick) setIsTreeDropdownOpen(false);
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[12.5px] flex items-center gap-2 cursor-pointer transition-colors ${
              selected
                ? 'bg-[#EEF4FF] text-[#1D4ED8] font-semibold'
                : 'hover:bg-[#F7F9FC] text-slate-700'
            }`}
          >
            <Folder className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-[#2563EB]' : 'text-slate-400'}`} />
            <span>{cat}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-2 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-slate-600">Розташування</span>
        <div className="inline-flex items-center bg-[#F7F9FC] border border-[#E6EAF0] rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setLocationMode('path')}
            className={`px-2 py-0.5 text-[11px] font-medium rounded-md flex items-center gap-1 transition-colors cursor-pointer ${
              locationMode === 'path'
                ? 'bg-white text-[#1D4ED8] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-500 hover:text-[#111827]'
            }`}
          >
            <Route className="w-3 h-3" />
            <span>Шлях</span>
          </button>
          <button
            type="button"
            onClick={() => setLocationMode('tree')}
            className={`px-2 py-0.5 text-[11px] font-medium rounded-md flex items-center gap-1 transition-colors cursor-pointer ${
              locationMode === 'tree'
                ? 'bg-white text-[#1D4ED8] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-500 hover:text-[#111827]'
            }`}
          >
            <ListTree className="w-3 h-3" />
            <span>Дерево</span>
          </button>
        </div>
      </div>

      {locationMode === 'path' ? (
        <div className="relative" ref={dropdownRef}>
          <div className="h-9 px-2.5 bg-white border border-[#E6EAF0] rounded-lg flex items-center gap-1.5 text-[12.5px] overflow-hidden">
            <span className="inline-flex items-center gap-1 text-slate-500 shrink-0">
              <FolderOpen className="w-3.5 h-3.5 text-slate-400" />
              <span>Договори</span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <button
              type="button"
              onClick={() => setIsTreeDropdownOpen((v) => !v)}
              className="flex-1 min-w-0 flex items-center justify-between gap-1.5 text-left text-[#1D4ED8] font-semibold hover:text-[#1E40AF] cursor-pointer"
            >
              <span className="truncate">{currentFolderName}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          </div>

          {isTreeDropdownOpen && (
            <div className="absolute top-full mt-1.5 left-0 right-0 sm:right-auto sm:w-72 z-40 bg-white border border-[#E6EAF0] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] max-h-60 overflow-y-auto p-1.5">
              {folderTree.length > 0 ? renderFolderTreeNodes(folderTree) : renderFallbackCategories(true)}
            </div>
          )}
        </div>
      ) : (
        <div className="border border-[#E6EAF0] rounded-xl p-2 bg-[#F7F9FC] max-h-48 overflow-y-auto">
          {folderTree.length > 0 ? renderFolderTreeNodes(folderTree) : renderFallbackCategories(false)}
        </div>
      )}
    </div>
  );
};
