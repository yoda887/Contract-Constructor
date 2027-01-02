import React, { useId } from 'react';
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
  const uid = useId();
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
          <label htmlFor={`${uid}-role`} className={labelCls}>Роль у договорі</label>
          <input
            id={`${uid}-role`}
            type="text"
            value={party.role || ''}
            onChange={(e) => updateField('role', e.target.value)}
            placeholder={isBlue ? 'Постачальник' : 'Покупець'}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-code`} className={labelCls}>Код ЄДРПОУ / ІПН</label>
          <input
            id={`${uid}-code`}
            type="text"
            value={party.code || ''}
            onChange={(e) => updateField('code', e.target.value)}
            placeholder="12345678"
            className={`${inputCls} tabular-nums`}
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${uid}-name`} className={labelCls}>Повне найменування</label>
        <input
          id={`${uid}-name`}
          type="text"
          value={party.name || ''}
          onChange={(e) => updateField('name', e.target.value)}
          placeholder={isBlue ? 'ТОВ «Альфа»' : 'ТОВ «Бета»'}
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${uid}-shortName`} className={labelCls}>Скорочена назва</label>
          <input
            id={`${uid}-shortName`}
            type="text"
            value={party.shortName || ''}
            onChange={(e) => updateField('shortName', e.target.value)}
            placeholder={isBlue ? 'Альфа' : 'Бета'}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-director`} className={labelCls}>Керівник (для підпису)</label>
          <input
            id={`${uid}-director`}
            type="text"
            value={party.director || ''}
            onChange={(e) => updateField('director', e.target.value)}
            placeholder={isBlue ? 'Іваненко І. І.' : 'Петренко П. П.'}
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${uid}-directorGenitive`} className={labelCls}>Керівник у преамбулі (в особі кого?)</label>
        <input
          id={`${uid}-directorGenitive`}
          type="text"
          value={party.directorGenitive || ''}
          onChange={(e) => updateField('directorGenitive', e.target.value)}
          placeholder={isBlue ? 'директора Іваненка Івана Івановича' : 'директора Петренка Петра Петровича'}
          className={inputCls}
        />
      </div>

      <div>
        <label htmlFor={`${uid}-address`} className={labelCls}>Юридична адреса</label>
        <input
          id={`${uid}-address`}
          type="text"
          value={party.address || ''}
          onChange={(e) => updateField('address', e.target.value)}
          placeholder={isBlue ? 'м. Київ, вул. Хрещатик, 1' : 'м. Київ, вул. Хрещатик, 2'}
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${uid}-bankName`} className={labelCls}>Назва банку</label>
          <input
            id={`${uid}-bankName`}
            type="text"
            value={party.bankName || ''}
            onChange={(e) => updateField('bankName', e.target.value)}
            placeholder="АТ КБ «ПриватБанк»"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-bankAccount`} className={labelCls}>IBAN / Рахунок</label>
          <input
            id={`${uid}-bankAccount`}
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
