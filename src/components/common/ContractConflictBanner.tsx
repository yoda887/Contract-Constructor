import React, { useState } from 'react';
import { AlertTriangle, Download, Upload, Copy, Loader2 } from 'lucide-react';
import { ContractConflict } from '../../hooks/useContractManager';

interface ContractConflictBannerProps {
  conflict: ContractConflict;
  onTakeRemote: () => void;
  onOverwrite: () => Promise<void>;
  onSaveCopy: () => void;
}

/**
 * Shown when autosave finds that another user changed (or deleted) the open contract.
 * Autosave is paused until the user picks one of the options.
 */
export const ContractConflictBanner: React.FC<ContractConflictBannerProps> = ({
  conflict,
  onTakeRemote,
  onOverwrite,
  onSaveCopy,
}) => {
  const [busy, setBusy] = useState(false);
  const remote = conflict.remote;
  const who = remote?.updatedBy ? remote.updatedBy.replace(/^web:/, '') : 'інший користувач';

  const message = remote
    ? `Цей договір змінив ${who}, поки ви його редагували. Ваші останні правки не збережено.`
    : 'Цей договір видалив інший користувач (він у кошику). Ваші останні правки не збережено.';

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
          {remote ? 'Завантажити їхню версію' : 'Закрити договір'}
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
          title={remote ? 'Замінити їхню версію вашою' : 'Відновити договір із вашими правками'}
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
          {remote ? 'Зберегти мою поверх' : 'Відновити з моїми правками'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onSaveCopy}
          className={`${btn} bg-white border border-orange-300 hover:bg-orange-100`}
          title="Зберегти вашу версію окремим договором, їхню версію не змінювати"
        >
          <Copy className="w-3.5 h-3.5" />
          Зберегти мою як копію
        </button>
      </div>
    </div>
  );
};
