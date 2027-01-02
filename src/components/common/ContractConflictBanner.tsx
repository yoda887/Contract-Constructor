import React, { useState } from 'react';
import { AlertTriangle, Download, Upload, Copy, Loader2 } from 'lucide-react';

interface ContractConflictBannerProps {
  kind: 'contract' | 'template';
  /** The other user's version; null if they deleted it. */
  conflict: { remote: { updatedBy?: string } | null };
  onTakeRemote: () => void;
  onOverwrite: () => Promise<void>;
  onSaveCopy: () => void;
}

/**
 * Shown when saving finds that another user changed (or deleted) the open contract or template.
 * Nothing is saved until the user picks one of the options.
 */
export const ContractConflictBanner: React.FC<ContractConflictBannerProps> = ({
  kind,
  conflict,
  onTakeRemote,
  onOverwrite,
  onSaveCopy,
}) => {
  const [busy, setBusy] = useState(false);
  const remote = conflict.remote;
  const who = remote?.updatedBy ? remote.updatedBy.replace(/^web:/, '') : 'інший користувач';

  const noun = kind === 'contract' ? 'договір' : 'шаблон';
  const message = remote
    ? `Цей ${noun} змінив ${who}, поки ви його редагували. Ваші останні правки не збережено.`
    : `Цей ${noun} видалив інший користувач (він у кошику). Ваші останні правки не збережено.`;

  const btn =
    'px-3 py-1.5 rounded-lg text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap';

  return (
    <div
      role="alert"
      className="bg-[#FFF7ED] border-b border-[#FED7AA] text-[#9A3412] px-4 py-2.5 text-[12.5px] flex items-center justify-center gap-3 flex-wrap shrink-0 font-ui-sans"
    >
      <span className="flex items-center gap-2 font-medium">
        <AlertTriangle className="w-4 h-4 text-[#EA580C] shrink-0" />
        {message}
      </span>
      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          disabled={busy}
          onClick={onTakeRemote}
          className={`${btn} bg-white border border-orange-300 hover:bg-orange-100`}
          title="Відкинути ваші незбережені правки"
        >
          <Download className="w-3.5 h-3.5" />
          {remote ? 'Завантажити їхню версію' : `Закрити ${noun}`}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onOverwrite();
            } finally {
              setBusy(false);
            }
          }}
          className={`${btn} bg-orange-600 hover:bg-orange-700 text-white`}
          title={remote ? 'Замінити їхню версію вашою' : `Відновити ${noun} із вашими правками`}
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
          {remote ? 'Зберегти мою поверх' : 'Відновити з моїми правками'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onSaveCopy}
          className={`${btn} bg-white border border-orange-300 hover:bg-orange-100`}
          title="Зберегти вашу версію окремо, їхню не змінювати"
        >
          <Copy className="w-3.5 h-3.5" />
          Зберегти мою як копію
        </button>
      </div>
    </div>
  );
};
