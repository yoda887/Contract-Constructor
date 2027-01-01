import React from 'react';
import { ClauseLineNumberingOptions } from '../../../utils/numbering';
import { LivePreview } from './LivePreview';

interface ClauseSheetProps {
  /** Підпис мови; показується, коли мов дві. */
  language?: string;
  onRemove?: () => void;
  title: string;
  onTitleChange: (title: string) => void;
  titlePlaceholder: string;
  isTitleHidden: boolean;
  text: string;
  onTextChange: (text: string) => void;
  textPlaceholder: string;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onFocus: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  highlight: boolean;
  numbering: ClauseLineNumberingOptions;
  error?: string;
}

/** «Аркуш» однієї мови: заголовок і текст пункту. Поля ростуть разом із текстом. */
export const ClauseSheet: React.FC<ClauseSheetProps> = ({
  language, onRemove, title, onTitleChange, titlePlaceholder, isTitleHidden,
  text, onTextChange, textPlaceholder, textareaRef, onFocus, onKeyDown, highlight, numbering, error,
}) => (
  <section className={`flex flex-col min-w-0 bg-white border rounded-xl focus-within:border-[#93C5FD] transition-colors ${error ? 'border-rose-400' : 'border-[#E6EAF0]'}`}>
    {language && (
      <div className="flex items-center justify-between px-4 sm:px-5 pt-3 text-[12px] font-semibold text-slate-500">
        <span>{language}</span>
        {onRemove && (
          <button type="button" onClick={onRemove} className="font-medium text-slate-500 hover:text-rose-600 cursor-pointer">
            Прибрати переклад
          </button>
        )}
      </div>
    )}
    <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-[#EEF1F5]">
      <div className="grow-field text-[16px] font-bold leading-snug">
        <div aria-hidden="true">{title + '\n'}</div>
        <textarea
          rows={1}
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder={titlePlaceholder}
          aria-label={titlePlaceholder}
          className={`placeholder:text-slate-400 placeholder:font-medium focus:outline-hidden ${isTitleHidden ? 'text-slate-400' : 'text-[#111827]'}`}
        />
      </div>
      {isTitleHidden && title.trim() && (
        <p className="text-[12px] text-slate-500 mt-0.5">Заголовок не показується в договорі</p>
      )}
    </div>
    {error && <p role="alert" className="px-4 sm:px-5 pt-2 text-[12.5px] font-medium text-rose-600">{error}</p>}
    <div className={`editor-wrapper ${highlight ? '' : 'plain'}`}>
      <div className="live-preview" aria-hidden="true">
        <LivePreview text={text} numbering={numbering} />
      </div>
      <textarea
        ref={textareaRef}
        rows={1}
        value={text}
        onFocus={onFocus}
        onChange={(e) => onTextChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={textPlaceholder}
        aria-label={textPlaceholder}
        className="textarea-body"
      />
    </div>
  </section>
);
