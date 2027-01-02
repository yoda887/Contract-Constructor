/**
 * ONE dictionary of variables that are bound to fields of the contract itself
 * (number, date, city, title) and to the requisites of the parties.
 *
 * It is used both for reading ([Город] in a clause shows doc.city) and for writing
 * (editing [Город] right in the contract text updates doc.city), so the two can no
 * longer drift apart. Aliases are matched case-insensitively.
 * Names are Ukrainian; the Russian ones stay for clauses and contracts written with them.
 */
import type { ContractDocument, ContractParty } from '../types';

type PartyKey = 'partyA' | 'partyB';
type DocKey = 'number' | 'date' | 'city' | 'title';
/** 'displayName' = short name if set, else the full name ("[Сторона А]"). */
type PartyFieldKey = Exclude<keyof ContractParty, 'shortName'> | 'displayName';

export type ContractField =
  | { kind: 'doc'; key: DocKey }
  | { kind: 'party'; party: PartyKey; key: PartyFieldKey };

interface FieldDefinition {
  field: ContractField;
  aliases: string[];
}

/** Aliases for one party; "а/б" and "1/2" spellings. */
function partyFields(party: PartyKey, letter: 'а' | 'б', digit: '1' | '2'): FieldDefinition[] {
  const p = (key: PartyFieldKey, aliases: string[]): FieldDefinition => ({ field: { kind: 'party', party, key }, aliases });
  return [
    p('name', [`наименование стороны ${letter}`, `найменування сторони ${letter}`, `назва сторони ${letter}`]),
    p('displayName', [`сторона ${letter}`, `сторона${digit}`, `сторона ${digit}`, `сторона_${letter}`, `сторона_${digit}`]),
    p('directorGenitive', [`директор стороны ${letter} (род. падеж)`, `руководитель стороны ${letter} (род. падеж)`, `директор сторони ${letter} (род. відмінок)`, `керівник сторони ${letter} (род. відмінок)`]),
    p('director', [`директор стороны ${letter}`, `руководитель стороны ${letter}`, `директор_стороны_${letter}`, `директор сторони ${letter}`, `керівник сторони ${letter}`, `директор_сторони_${letter}`]),
    p('address', [`адрес стороны ${letter}`, `адрес_стороны_${letter}`, `местонахождение стороны ${letter}`, `адреса сторони ${letter}`, `адреса_сторони_${letter}`, `місцезнаходження сторони ${letter}`]),
    p('code', [`код стороны ${letter}`, `код_стороны_${letter}`, `код егрпоу стороны ${letter}`, `инн стороны ${letter}`, `код сторони ${letter}`, `код_сторони_${letter}`, `код єдрпоу сторони ${letter}`, `іпн сторони ${letter}`]),
    p('bankName', [`банк стороны ${letter}`, `банк_стороны_${letter}`, `наименование банка стороны ${letter}`, `банк сторони ${letter}`, `банк_сторони_${letter}`, `найменування банку сторони ${letter}`]),
    p('bankAccount', [`счет стороны ${letter}`, `счет_стороны_${letter}`, `расчетный счет стороны ${letter}`, `iban стороны ${letter}`, `рахунок сторони ${letter}`, `рахунок_сторони_${letter}`, `розрахунковий рахунок сторони ${letter}`, `iban сторони ${letter}`]),
    p('role', [`роль стороны ${letter}`, `роль_стороны_${letter}`, `роль сторони ${letter}`, `роль_сторони_${letter}`]),
  ];
}

const FIELD_DEFINITIONS: FieldDefinition[] = [
  { field: { kind: 'doc', key: 'number' }, aliases: ['номер договора', 'номер', '№ договора', '№', 'номер договору', '№ договору'] },
  { field: { kind: 'doc', key: 'date' }, aliases: ['дата договора', 'дата', 'дата договору'] },
  { field: { kind: 'doc', key: 'city' }, aliases: ['город', 'место составления', 'город договора', 'місто', 'місце складання', 'місце укладення', 'місто договору'] },
  { field: { kind: 'doc', key: 'title' }, aliases: ['название договора', 'наименование договора', 'назва договору', 'найменування договору'] },
  ...partyFields('partyA', 'а', '1'),
  ...partyFields('partyB', 'б', '2'),
];

const BY_ALIAS = new Map<string, ContractField>();
for (const def of FIELD_DEFINITIONS) {
  for (const alias of def.aliases) BY_ALIAS.set(alias, def.field);
}

function normalizeKey(varKey: string): string {
  return (varKey || '').trim().replace(/^\[/, '').replace(/\]$/, '').trim().toLowerCase();
}

/** All variable names bound to contract fields (lower case). */
export function allContractFieldAliases(): string[] {
  return Array.from(BY_ALIAS.keys());
}

/** The contract field a variable name is bound to, or null. */
export function findContractField(varKey: string): ContractField | null {
  return BY_ALIAS.get(normalizeKey(varKey)) || null;
}

/** True if the variable is bound to a contract / party field (preamble data). */
export function isContractFieldVariable(varKey: string): boolean {
  return findContractField(varKey) !== null;
}

/**
 * Current value of a bound variable. "[Сторона А]" shows the party's short name
 * when there is one ("Поставщик"), "[Наименование стороны А]" the full name.
 */
export function readContractField(doc: ContractDocument | undefined, field: ContractField): string | undefined {
  if (!doc) return undefined;
  if (field.kind === 'doc') return doc[field.key] || undefined;
  const party = doc[field.party];
  if (!party) return undefined;
  if (field.key === 'displayName') return party.shortName || party.name || undefined;
  if (field.key === 'name') return party.name || party.shortName || undefined;
  return party[field.key] || undefined;
}

/**
 * Contract with a bound field set to a new value (used when a variable is edited in the text).
 * - Changing the number also replaces it in the contract title.
 * - Changing a party name fills the short name if it was empty.
 */
export function writeContractField(doc: ContractDocument, field: ContractField, value: string): ContractDocument {
  if (field.kind === 'doc') {
    if (field.key === 'number') {
      const title = doc.number && doc.title.includes(doc.number) ? doc.title.replace(doc.number, value) : doc.title;
      return { ...doc, number: value, title };
    }
    return { ...doc, [field.key]: value };
  }
  const key = field.key === 'displayName' ? 'name' : field.key;
  const party = { ...doc[field.party], [key]: value };
  if (key === 'name' && !party.shortName) party.shortName = value;
  return { ...doc, [field.party]: party };
}

/**
 * Contract with a field of the text set to a value. An emptied field is removed: with an empty
 * value it would be printed as plain text (its own name) instead of showing as not filled in.
 */
export function setFieldValue(doc: ContractDocument, name: string, value: string): ContractDocument {
  const { [name]: _old, ...rest } = doc.customVariables;
  return { ...doc, customVariables: value === '' ? rest : { ...doc.customVariables, [name]: value } };
}

/**
 * After the contract details or a party were changed in a form: brings the values typed earlier
 * for the same fields right in the text in line, otherwise the text would keep showing the old ones.
 */
export function dropOutdatedFieldValues(prev: ContractDocument, next: ContractDocument): ContractDocument {
  const customVariables: Record<string, string> = {};
  Object.entries(next.customVariables).forEach(([name, value]) => {
    const field = findContractField(name);
    if (field && readContractField(prev, field) !== readContractField(next, field)) return;
    // "[Сторона А]" typed in the text is the party's full name, although the field shows the short one
    const isPartyName = field?.kind === 'party' && field.key === 'displayName' && value === prev[field.party].name;
    customVariables[name] = isPartyName ? next[field.party].name : value;
  });
  return { ...next, customVariables };
}
