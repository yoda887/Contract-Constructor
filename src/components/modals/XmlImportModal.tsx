import React, { useState, useRef } from 'react';
import { 
  X, UploadCloud, FileCode2, CheckCircle2, AlertCircle, 
  FolderTree, BookOpen, Loader2, Check, ArrowRight, Database,
  Sparkles, Globe2, Tag
} from 'lucide-react';
import { Clause, FolderNode } from '../../types';
import { parseClausesXml, XmlParseResult } from '../../services/xmlImportService';
import { batchImportClausesAndFolders } from '../../services/firebaseService';
import { useFileDrop } from '../../hooks/ui/useFileDrop';

interface XmlImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportSuccess?: (result: { importedClauses: number; importedFolders: number }) => void;
  showToast?: (msg: string) => void;
}

export const XmlImportModal: React.FC<XmlImportModalProps> = ({
  isOpen,
  onClose,
  onImportSuccess,
  showToast
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [parseResult, setParseResult] = useState<XmlParseResult | null>(null);
  const [fileName, setFileName] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  // The file is processed by handleProcessFile below (defined after the isOpen guard)
  const { isDragging, handleFileChange, handleDrop, handleDragOver, handleDragLeave } = useFileDrop((file) => handleProcessFile(file));

  if (!isOpen) return null;

  const handleProcessFile = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.xml') && file.type !== 'text/xml' && file.type !== 'application/xml') {
      setError('Виберіть файл у форматі .xml');
      return;
    }

    setIsLoading(true);
    setError(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        if (!text) {
          throw new Error('Файл порожній');
        }

        const parsed = parseClausesXml(text);
        if (parsed.clauses.length === 0 && parsed.folders.length === 0) {
          throw new Error('В XML-файлі не знайдено папок або пунктів (<folder>, <clause>). Перевірте структуру файлу.');
        }

        setParseResult(parsed);
        setIsLoading(false);
      } catch (err: any) {
        console.error('XML Parse Error:', err);
        setError(err?.message || 'Помилка розбору структури XML');
        setIsLoading(false);
      }
    };

    reader.onerror = () => {
      setError('Не вдалося прочитати файл');
      setIsLoading(false);
    };

    reader.readAsText(file);
  };

  const handleExecuteImport = async () => {
    if (!parseResult) return;

    setIsImporting(true);
    setError(null);

    try {
      const result = await batchImportClausesAndFolders(
        parseResult.clauses,
        parseResult.folders,
        (current, total) => {
          setImportProgress({ current, total });
        },
        parseResult.attributeDefs
      );

      if (showToast) {
        showToast(`Успішно імпортовано: пунктів ${result.importedClauses}, папок ${result.importedFolders} `);
      }

      if (onImportSuccess) {
        onImportSuccess(result);
      }

      onClose();
    } catch (err: any) {
      console.error('Batch Import to Firebase Error:', err);
      setError(err?.message || 'Помилка під час збереження даних у базу Firestore');
    } finally {
      setIsImporting(false);
    }
  };

  const handleReset = () => {
    setParseResult(null);
    setFileName('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/35 backdrop-blur-[2px] font-ui-sans animate-fade-in">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-[0_20px_60px_rgba(15,23,42,0.16)] border border-[#E6EAF0] overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* MODAL HEADER */}
        <div className="px-6 py-4 bg-[#F7F9FC] border-b border-[#E6EAF0] flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-[#1D4ED8] flex items-center justify-center shadow-xs">
              <FileCode2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-[#111827] leading-tight">
                Імпорт пунктів і папок з XML
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Завантаження ієрархії папок і бази типових пунктів у Firestore
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isImporting}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 min-h-0">
          
          {error && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{error}</div>
            </div>
          )}

          {!parseResult ? (
            /* UPLOAD DROPZONE */
            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center space-y-3 ${
                isDragging
                  ? 'border-blue-500 bg-[#EEF4FF]/60 scale-[0.99]'
                  : 'border-[#E6EAF0] hover:border-[#2563EB] hover:bg-[#F7F9FC]/80 bg-[#F7F9FC]/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xml,text/xml"
                onChange={handleFileChange}
                className="hidden"
              />

              {isLoading ? (
                <div className="flex flex-col items-center space-y-2 py-4">
                  <Loader2 className="w-9 h-9 text-[#2563EB] animate-spin" />
                  <span className="text-xs font-bold text-slate-700">Обробка та розбір XML...</span>
                </div>
              ) : (
                <>
                  <div className="w-14 h-14 rounded-2xl bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center border border-blue-100 shadow-2xs">
                    <UploadCloud className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      Перетягніть XML-файл сюди або натисніть, щоб вибрати
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Підтримується clauses.xml: &lt;folder-1/2/3&gt;, &lt;clause&gt;, &lt;title&gt;, &lt;content&gt;, &lt;favorite&gt;, &lt;description&gt;, &lt;keywords&gt;, &lt;attributes&gt;
                    </p>
                  </div>
                  <div className="inline-flex items-center space-x-1.5 px-3 py-1 bg-slate-200/80 text-slate-700 rounded-lg text-xs font-bold">
                    <span>Вибрати .xml файл</span>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* PREVIEW PARSED DATA */
            <div className="space-y-4">
              
              {/* File Info Banner */}
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-emerald-950 block">
                      Файл успішно розібрано: {fileName}
                      {parseResult.rootName ? ` (${parseResult.rootName})` : ''}
                    </span>
                    <span className="text-[11px] text-emerald-700">
                      Готовий до імпорту в базу даних Firestore
                      {parseResult.attributeDefs.length > 0 ? ` • визначень атрибутів: ${parseResult.attributeDefs.length}` : ''}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isImporting}
                  className="text-xs text-emerald-800 hover:text-emerald-950 underline font-bold cursor-pointer"
                >
                  Вибрати інший
                </button>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-[#F7F9FC] rounded-xl border border-[#E6EAF0]">
                  <div className="flex items-center space-x-1.5 text-[#2563EB] mb-1">
                    <BookOpen className="w-4 h-4" />
                    <span className="text-xs font-bold text-slate-600">Пунктів</span>
                  </div>
                  <span className="text-xl font-extrabold text-[#111827]">{parseResult.stats.totalClauses}</span>
                </div>

                <div className="p-3 bg-[#F7F9FC] rounded-xl border border-[#E6EAF0]">
                  <div className="flex items-center space-x-1.5 text-amber-600 mb-1">
                    <FolderTree className="w-4 h-4" />
                    <span className="text-xs font-bold text-slate-600">Папок</span>
                  </div>
                  <span className="text-xl font-extrabold text-[#111827]">{parseResult.stats.totalFolders}</span>
                </div>

                <div className="p-3 bg-[#F7F9FC] rounded-xl border border-[#E6EAF0]">
                  <div className="flex items-center space-x-1.5 text-amber-500 mb-1">
                    <Tag className="w-4 h-4" />
                    <span className="text-xs font-bold text-slate-600">Вибраних</span>
                  </div>
                  <span className="text-xl font-extrabold text-[#111827]">{parseResult.stats.favoritesCount}</span>
                </div>

                <div className="p-3 bg-[#F7F9FC] rounded-xl border border-[#E6EAF0]">
                  <div className="flex items-center space-x-1.5 text-[#2563EB] mb-1">
                    <Globe2 className="w-4 h-4" />
                    <span className="text-xs font-bold text-slate-600">Мови</span>
                  </div>
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-800 pt-0.5">
                    <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded">UA</span>
                    {parseResult.stats.hasEnglish && <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">EN</span>}
                  </div>
                </div>
              </div>

              {/* Sample Clauses Preview List */}
              <div className="space-y-2">
                <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wider block">
                  Перегляд структури ({parseResult.clauses.length} пунктів):
                </span>
                <div className="max-h-48 overflow-y-auto border border-[#E6EAF0] rounded-xl divide-y divide-[#E6EAF0] bg-[#F7F9FC]">
                  {parseResult.clauses.slice(0, 10).map((c, idx) => (
                    <div key={c.id || idx} className="p-2.5 text-xs hover:bg-white transition-colors">
                      <div className="flex items-center justify-between gap-2 font-bold text-slate-800">
                        <span className="truncate">
                          {c.isFavorite ? '★ ' : ''}{c.name || c.titleRu || `Пункт #${c.id}`}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {c.titleEn || c.contentEn ? (
                            <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[10px]">EN</span>
                          ) : null}
                          {c.category && (
                            <span className="px-2 py-0.5 bg-slate-200/70 text-slate-700 rounded text-[10px]">
                              {c.category}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                        {c.contentRu || c.contentEn || '(немає тексту)'}
                      </p>
                    </div>
                  ))}
                  {parseResult.clauses.length > 10 && (
                    <div className="p-2 text-center text-xs text-slate-500 font-medium bg-slate-100/60">
                      і ще {parseResult.clauses.length - 10} пунктів...
                    </div>
                  )}
                </div>
              </div>

              {/* Progress Bar during Import */}
              {isImporting && (
                <div className="space-y-1.5 p-3.5 bg-[#EEF4FF] border border-[#BFDBFE] rounded-xl">
                  <div className="flex justify-between text-xs font-bold text-blue-900">
                    <span>Збереження в базу даних Firestore...</span>
                    <span>{importProgress.current} / {importProgress.total}</span>
                  </div>
                  <div className="w-full bg-blue-200 rounded-full h-2 overflow-hidden">
                    <div 
                      className="bg-[#2563EB] h-2 rounded-full transition-all duration-200"
                      style={{ 
                        width: `${importProgress.total > 0 ? (importProgress.current / importProgress.total) * 100 : 0}%` 
                      }}
                    />
                  </div>
                </div>
              )}

            </div>
          )}

        </div>

        {/* MODAL FOOTER */}
        <div className="px-6 py-4 bg-[#F7F9FC] border-t border-[#E6EAF0] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            Скасувати
          </button>

          {parseResult && (
            <button
              type="button"
              onClick={handleExecuteImport}
              disabled={isImporting}
              className="px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-blue-800 text-white text-xs font-bold rounded-xl shadow-sm hover:shadow transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
            >
              {isImporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Імпорт...</span>
                </>
              ) : (
                <>
                  <Database className="w-4 h-4" />
                  <span>Імпортувати в базу Firestore</span>
                </>
              )}
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
