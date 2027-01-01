import React from 'react';

interface QuestionOptionsInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

/** Варіанти відповіді для питання «Вибір зі списку»: кожен з нового рядка, тому «0,5%» — один варіант. */
export const QuestionOptionsInput: React.FC<QuestionOptionsInputProps> = ({ id, value, onChange }) => (
  <div>
    <label htmlFor={id} className="block text-[11.5px] font-medium text-slate-600 mb-1">
      Варіанти відповіді (кожен з нового рядка)
    </label>
    <textarea
      id={id}
      rows={Math.max(3, value.split('\n').length)}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={'0,5%\n1%\n2%'}
      className="w-full px-3 py-2 bg-white border border-[#E6EAF0] rounded-lg text-[13px] text-[#111827] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 resize-none"
    />
  </div>
);
