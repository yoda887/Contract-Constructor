import React, { useMemo, useState } from 'react';
import { FolderNode } from '../../../types';
import { FALLBACK_CATEGORIES, buildFolderTree } from './clauseFormModel';

interface FolderPickerProps {
  folders: FolderNode[];
  folderId?: string;
  category?: string;
  /** null = no folder (root). Selecting a folder also sets the category to its name. */
  onSelectFolder: (folder: FolderNode | null) => void;
  /** Used when there are no folders: pick one of the fallback categories. */
  onSelectCategory: (category: string) => void;
}

/** "Location" of a library clause: breadcrumb with a dropdown ("Path") or an inline tree ("Tree"). */
export const FolderPicker: React.FC<FolderPickerProps> = ({ folders, folderId, category, onSelectFolder, onSelectCategory }) => {
  const [locationMode, setLocationMode] = useState<'path' | 'tree'>('path');
  const [isTreeDropdownOpen, setIsTreeDropdownOpen] = useState(false);

  const folderTree = useMemo(() => buildFolderTree(folders), [folders]);

  const currentFolderName = useMemo(() => {
    if (!folderId) return 'Без папки (корень)';
    const found = folders.find((f) => f.id === folderId);
    return found ? found.name : category || folderId;
  }, [folders, folderId, category]);

  // Recursive tree renderer for folder selection
  const renderFolderTreeNodes = (nodes: FolderNode[], level = 0) => {
    return (
      <ul className={level === 0 ? "treeview space-y-0.5" : "pl-4 space-y-0.5"}>
        {level === 0 && (
          <li className="py-0.5">
            <button
              type="button"
              onClick={() => {
                onSelectFolder(null);
                setIsTreeDropdownOpen(false);
              }}
              className={`w-full text-left px-2 py-1 rounded text-xs transition-colors flex items-center justify-between cursor-pointer ${
                !folderId
                  ? 'bg-[#2a6db5] text-white font-bold'
                  : 'hover:bg-slate-100 text-slate-700'
              }`}
            >
              <span className="flex items-center space-x-1.5">
                <span>📂</span>
                <span>Без папки (корень)</span>
              </span>
            </button>
          </li>
        )}
        {nodes.map(node => (
          <li key={node.id} className="py-0.5">
            <button
              type="button"
              onClick={() => {
                onSelectFolder(node);
                setIsTreeDropdownOpen(false);
              }}
              className={`w-full text-left px-2 py-1 rounded text-xs transition-colors flex items-center justify-between cursor-pointer ${
                folderId === node.id
                  ? 'bg-[#2a6db5] text-white font-bold'
                  : 'hover:bg-slate-100 text-slate-700'
              }`}
            >
              <span className="flex items-center space-x-1.5">
                <span>📁</span>
                <span>{node.name}</span>
              </span>
            </button>
            {node.children && node.children.length > 0 && renderFolderTreeNodes(node.children, level + 1)}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="flex-1 bg-[#f5f8fc] p-3 px-4 rounded-r-lg min-w-0 space-y-2">
      <div className="inline-block bg-[#dce8f5] rounded-xl p-0.5">
        <button
          type="button"
          onClick={() => setLocationMode('path')}
          className={`px-3 py-1 text-xs rounded-lg transition-all ${locationMode === 'path' ? 'bg-white text-[#2a6db5] font-bold shadow-xs' : 'text-slate-600'}`}
        >
          ☰ Path
        </button>
        <button
          type="button"
          onClick={() => setLocationMode('tree')}
          className={`px-3 py-1 text-xs rounded-lg transition-all ${locationMode === 'tree' ? 'bg-white text-[#2a6db5] font-bold shadow-xs' : 'text-slate-600'}`}
        >
          📁 Tree
        </button>
      </div>

      {locationMode === 'path' ? (
        <div className="relative">
          <div className="flex items-center flex-wrap gap-1.5 text-xs">
            <span className="flex items-center bg-[#dce8f5] border border-[#b8d0ea] rounded px-2.5 py-1 text-[#2a4a7f]">
              📁 Agreements
            </span>
            <span className="text-slate-400 text-sm">›</span>
            <button
              type="button"
              onClick={() => setIsTreeDropdownOpen(!isTreeDropdownOpen)}
              className="flex items-center bg-white border border-[#2a6db5] rounded px-2.5 py-1 text-xs text-[#2a6db5] font-bold shadow-xs cursor-pointer"
            >
              <span>📁 {currentFolderName}</span>
              <span className="ml-1 text-[10px]">▼</span>
            </button>
          </div>

          {isTreeDropdownOpen && (
            <div className="absolute top-8 left-0 z-40 bg-white border border-slate-300 rounded-md shadow-xl w-72 max-h-60 overflow-y-auto p-2">
              {folderTree.length > 0 ? (
                renderFolderTreeNodes(folderTree)
              ) : (
                <div className="space-y-1">
                  {FALLBACK_CATEGORIES.map(cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        onSelectCategory(cat);
                        setIsTreeDropdownOpen(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded text-xs flex items-center space-x-2 ${
                        category === cat ? 'bg-[#2a6db5] text-white font-bold' : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <span>📁</span>
                      <span>{cat}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="border border-slate-200 rounded p-2 bg-[#fafafa] max-h-48 overflow-y-auto text-xs">
          {folderTree.length > 0 ? (
            renderFolderTreeNodes(folderTree)
          ) : (
            <div className="space-y-1">
              {FALLBACK_CATEGORIES.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className={`w-full text-left px-2 py-1.5 rounded text-xs flex items-center space-x-2 ${
                    category === cat ? 'bg-[#2a6db5] text-white font-bold' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <span>📁</span>
                  <span>{cat}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
