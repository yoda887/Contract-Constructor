import React, { useMemo, useRef, useState } from 'react';
import { Folder, FolderOpen, ChevronDown } from 'lucide-react';
import { FolderNode } from '../../../types';
import { FALLBACK_CATEGORIES, buildFolderTree } from './clauseFormModel';
import { useClickOutside } from '../../../hooks/ui/useClickOutside';
import { useEscapeKey } from '../../../hooks/ui/useEscapeKey';

interface FolderPickerProps {
  folders: FolderNode[];
  folderId?: string;
  category?: string;
  /** null = без папки (корінь). Вибір папки також оновлює категорію її назвою. */
  onSelectFolder: (folder: FolderNode | null) => void;
  /** Використовується, коли дерево папок порожнє: вибір базової категорії. */
  onSelectCategory: (category: string) => void;
}

/** Вибір папки пункту в бібліотеці. */
export const FolderPicker: React.FC<FolderPickerProps> = ({
  folders,
  folderId,
  category,
  onSelectFolder,
  onSelectCategory,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useClickOutside(dropdownRef, () => setIsOpen(false), isOpen);
  useEscapeKey(() => setIsOpen(false), isOpen);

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
              setIsOpen(false);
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
                setIsOpen(false);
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

  const renderFallbackCategories = () => (
    <div className="space-y-0.5">
      {FALLBACK_CATEGORIES.map((cat) => {
        const selected = category === cat;
        return (
          <button
            key={cat}
            type="button"
            onClick={() => {
              onSelectCategory(cat);
              setIsOpen(false);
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
    <div className="min-w-0">
      <span id="clause-folder-label" className="block text-[12px] font-medium text-slate-600 mb-1">Папка</span>
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          aria-labelledby="clause-folder-label clause-folder-value"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((v) => !v)}
          className="w-full h-9 px-2.5 bg-white border border-[#E6EAF0] hover:border-[#BFDBFE] rounded-lg flex items-center gap-2 text-left text-[13px] text-[#111827] cursor-pointer"
        >
          <FolderOpen className="w-4 h-4 text-slate-400 shrink-0" />
          <span id="clause-folder-value" className="flex-1 truncate">{currentFolderName}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>
        {isOpen && (
          <div className="absolute top-full mt-1 inset-x-0 z-40 bg-white border border-[#E6EAF0] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] max-h-72 overflow-y-auto p-1.5">
            {folderTree.length > 0 ? renderFolderTreeNodes(folderTree) : renderFallbackCategories()}
          </div>
        )}
      </div>
    </div>
  );
};
