import React from 'react';
import { ContractParty } from '../../types';

interface PartyFormProps {
  party: ContractParty;
  onChange: (updatedParty: ContractParty) => void;
  colorTheme?: 'blue' | 'emerald';
}

export const PartyForm: React.FC<PartyFormProps> = ({
  party,
  onChange,
  colorTheme = 'blue'
}) => {
  const isBlue = colorTheme === 'blue';
  const focusCls = 'focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15';
  const labelCls = 'block text-[12px] font-medium text-slate-600 mb-1';
  const inputCls = `w-full h-9 px-3 bg-white border border-[#E6EAF0] rounded-lg text-[13px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden ${focusCls} transition-colors`;

  const updateField = (field: keyof ContractParty, value: string) => {
    onChange({
      ...party,
      [field]: value
    });
  };

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Роль в договоре</label>
          <input
            type="text"
            value={party.role || ''}
            onChange={(e) => updateField('role', e.target.value)}
            placeholder={isBlue ? 'Поставщик' : 'Покупатель'}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Код ЕГРПОУ / ИНН</label>
          <input
            type="text"
            value={party.code || ''}
            onChange={(e) => updateField('code', e.target.value)}
            placeholder="12345678"
            className={`${inputCls} tabular-nums`}
          />
        </div>
      </div>

      <div>
        <label className={labelCls}>Полное наименование</label>
        <input
          type="text"
          value={party.name || ''}
          onChange={(e) => updateField('name', e.target.value)}
          placeholder={isBlue ? 'ООО «Альфа»' : 'ООО «Бета»'}
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Сокращённое имя</label>
          <input
            type="text"
            value={party.shortName || ''}
            onChange={(e) => updateField('shortName', e.target.value)}
            placeholder={isBlue ? 'Альфа' : 'Бета'}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Руководитель (для подписи)</label>
          <input
            type="text"
            value={party.director || ''}
            onChange={(e) => updateField('director', e.target.value)}
            placeholder={isBlue ? 'Иванов И.И.' : 'Петров П.П.'}
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label className={labelCls}>Руководитель в преамбуле (в лице кого?)</label>
        <input
          type="text"
          value={party.directorGenitive || ''}
          onChange={(e) => updateField('directorGenitive', e.target.value)}
          placeholder={isBlue ? 'директора Иванова Ивана Ивановича' : 'директора Петрова Петра Петровича'}
          className={inputCls}
        />
      </div>

      <div>
        <label className={labelCls}>Юридический адрес</label>
        <input
          type="text"
          value={party.address || ''}
          onChange={(e) => updateField('address', e.target.value)}
          placeholder={isBlue ? 'г. Киев, ул. Крещатик, 1' : 'г. Киев, ул. Крещатик, 2'}
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Название банка</label>
          <input
            type="text"
            value={party.bankName || ''}
            onChange={(e) => updateField('bankName', e.target.value)}
            placeholder="АО КБ ПриватБанк"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>IBAN / Счёт</label>
          <input
            type="text"
            value={party.bankAccount || ''}
            onChange={(e) => updateField('bankAccount', e.target.value)}
            placeholder="UA45305299..."
            className={`${inputCls} font-mono text-[12px]`}
          />
        </div>
      </div>
    </div>
  );
};
