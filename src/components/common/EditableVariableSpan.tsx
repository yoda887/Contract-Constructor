import React, { useState, useRef, useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { emitVariableHover, onVariableHover, variableHoverKey } from '../../utils/variableHover';
import { isSameField } from '../../utils/clauseFields';

interface EditableVariableSpanProps {
  varKey: string;
  value?: string;
  isRole?: boolean;
  isUnresolved?: boolean;
  rawPart?: string;
  onVariableChange?: (varKey: string, newValue: string) => void;
  className?: string;
  title?: string;
}

export const EditableVariableSpan: React.FC<EditableVariableSpanProps> = ({
  varKey,
  value,
  isRole = false,
  isUnresolved = false,
  rawPart,
  onVariableChange,
  className = '',
  title
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [tempValue, setTempValue] = useState(value || '');
  const [isHoveredExternally, setIsHoveredExternally] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTempValue(value || '');
  }, [value]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  useEffect(() => {
    const targetKey = variableHoverKey(varKey);
    return onVariableHover((key, hovered) => {
      if (key === targetKey || isSameField(key, targetKey)) setIsHoveredExternally(hovered);
    });
  }, [varKey]);

  const triggerHover = (hovered: boolean) => emitVariableHover(varKey, hovered);

  const handleSave = () => {
    const trimmed = tempValue.trim();
    if (onVariableChange && trimmed !== value) {
      onVariableChange(varKey, trimmed);
    }
    setIsEditing(false);
  };

  const handleCancel = () => {
    setTempValue(value || '');
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      handleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleCancel();
    }
  };

  if (isEditing) {
    return (
      <span className="inline-flex items-center gap-1 bg-[#EEF4FF] p-0.5 rounded-md border border-[#93C5FD] shadow-sm my-0.5 align-middle whitespace-nowrap">
        <input
          ref={inputRef}
          type="text"
          value={tempValue}
          onChange={(e) => setTempValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onClick={(e) => e.stopPropagation()}
          className="bg-white text-[#111827] text-xs px-2 py-0.5 rounded border border-[#93C5FD] font-semibold focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 min-w-[100px] max-w-[280px]"
          placeholder={`Значення [${varKey}]...`}
        />
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleSave();
          }}
          className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold p-1 rounded transition-colors cursor-pointer"
          title="Зберегти (Enter)"
        >
          <Check className="w-3 h-3" />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleCancel();
          }}
          className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold p-1 rounded transition-colors cursor-pointer"
          title="Скасувати (Esc)"
        >
          <X className="w-3 h-3" />
        </button>
      </span>
    );
  }

  // Not editing mode
  if (!onVariableChange) {
    if (value) {
      if (isRole) {
        return (
          <span
            data-field={varKey}
      onMouseEnter={() => triggerHover(true)}
            onMouseLeave={() => triggerHover(false)}
            className={`font-semibold text-slate-900 transition-all rounded px-0.5 ${className} ${
              isHoveredExternally ? 'bg-blue-200 text-blue-950 scale-105 shadow-xs ring-2 ring-blue-400' : ''
            }`}
          >
            {value}
          </span>
        );
      }
      return (
        <span
          data-field={varKey}
      onMouseEnter={() => triggerHover(true)}
          onMouseLeave={() => triggerHover(false)}
          className={`var-highlight transition-all rounded px-1 ${className} ${
            isHoveredExternally ? 'ring-2 ring-[#2563EB] bg-[#DBEAFE]' : ''
          }`}
        >
          {value}
        </span>
      );
    }

    if (isRole) {
      return (
        <span
          data-field={varKey}
      onMouseEnter={() => triggerHover(true)}
          onMouseLeave={() => triggerHover(false)}
          className={`font-semibold text-slate-700 bg-slate-100 px-1 rounded border border-slate-200 transition-all ${className} ${
            isHoveredExternally ? 'bg-blue-200 text-blue-950 scale-105 shadow-xs ring-2 ring-blue-400' : ''
          }`}
        >
          {rawPart || `[${varKey}]`}
        </span>
      );
    }

    return (
      <span
        data-field={varKey}
      onMouseEnter={() => triggerHover(true)}
        onMouseLeave={() => triggerHover(false)}
        className={`cb-field-empty transition-all ${className} ${
          isHoveredExternally ? 'ring-2 ring-[#2563EB]' : ''
        }`}
        title={title || "Поле не заповнено"}
      >
        {(rawPart || varKey).replace(/^\[|\]$/g, '')}
      </span>
    );
  }

  // Interactive mode (onVariableChange is provided)
  if (value) {
    if (isRole) {
      return (
        <span
          data-field={varKey}
      onMouseEnter={() => triggerHover(true)}
          onMouseLeave={() => triggerHover(false)}
          onClick={(e) => {
            e.stopPropagation();
            setIsEditing(true);
          }}
          title={title || `Натисніть, щоб змінити роль/змінну [${varKey}]`}
          className={`font-semibold text-slate-900 cursor-pointer hover:bg-blue-100/80 hover:text-blue-900 px-1 rounded transition-all whitespace-nowrap ${className} ${
            isHoveredExternally ? 'bg-blue-200 text-blue-950 scale-105 shadow-xs ring-2 ring-blue-400' : ''
          }`}
        >
          {value}
        </span>
      );
    }

    return (
      <span
        data-field={varKey}
      onMouseEnter={() => triggerHover(true)}
        onMouseLeave={() => triggerHover(false)}
        onClick={(e) => {
          e.stopPropagation();
          setIsEditing(true);
        }}
        title={title || `Натисніть, щоб змінити значення змінної [${varKey}]`}
        className={`var-highlight cursor-pointer hover:ring-2 hover:ring-[#2563EB]/40 hover:bg-[#DBEAFE] transition-all px-1.5 py-0.5 rounded whitespace-nowrap ${className} ${
          isHoveredExternally ? 'ring-2 ring-[#2563EB] bg-[#DBEAFE]' : ''
        }`}
      >
        {value}
      </span>
    );
  }

  // Unresolved variable interactive mode
  return (
    <span
      data-field={varKey}
      onMouseEnter={() => triggerHover(true)}
      onMouseLeave={() => triggerHover(false)}
      onClick={(e) => {
        e.stopPropagation();
        setIsEditing(true);
      }}
      title={title || `Натисніть, щоб заповнити змінну [${varKey}]`}
      className={`cb-field-empty cursor-pointer hover:ring-2 hover:ring-[#2563EB]/40 transition-all whitespace-nowrap ${className} ${
        isHoveredExternally ? 'ring-2 ring-[#2563EB]' : ''
      }`}
    >
      {(rawPart || varKey).replace(/^\[|\]$/g, '')}
    </span>
  );
};
