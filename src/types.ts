export type FirestoreTimestampLike =
  | { toDate: () => Date; toMillis: () => number; seconds: number; nanoseconds: number }
  | { seconds: number; nanoseconds: number }
  | string
  | Date
  | null
  | undefined;

export interface AttributeDef {
  name: string;
  type: 'stars' | 'yesno' | 'tag' | 'number' | string;
}

export interface AttributeDefsDoc {
  defs: AttributeDef[];
  rev: number;
  updatedAt?: FirestoreTimestampLike;
  updatedBy?: string;
  deleted: boolean;
}

export interface MetaSchemaDoc {
  schemaVersion: number;
  updatedAt?: FirestoreTimestampLike;
}

export interface ClauseConflict {
  clauseId: string;
  localClause: Clause;
  remoteClause: Clause;
  baseRev: number;
  remoteRev: number;
  remoteUpdatedBy: string;
  remoteUpdatedAt: string;
}

export interface Clause {
  id: string;
  name: string;
  category: string;
  folderId: string; // "" = no folder (root)
  order?: number; // Sort order inside folder, ascending
  titleRu: string;
  titleUk?: string;
  titleEn?: string;
  contentRu: string;
  contentUk?: string;
  contentEn?: string;
  level?: number;
  showTitle?: boolean;
  isFavorite: boolean;
  variables?: string[];
  tags?: string[];
  keywords?: string[]; // From XML <keywords>
  rate?: string; // From XML <rate>
  description?: string; // From XML <description>
  attributes?: Record<string, string>; // From XML <attributes><attr name="..." value="..."/></attributes>
  conditionRule?: string; // Condition when this clause is enabled (XML <condition>)
  dependsOnClauseId?: string; // ID of master clause this clause depends on
  questions?: QuestionnaireAnswer[];
  isAdHoc?: boolean; // If true, it is an independent ad-hoc clause
  isLinkedToLibrary?: boolean; // If true, linked with parent library clause
  libraryClauseId?: string; // ID of parent library clause
  formatAsTitle?: boolean; // Advanced layout: Format as document title
  repeatClauseField?: string; // Advanced layout: Repeating list variable (e.g. company-name)
  enabledCondition?: string; // Advanced: Enabled? Condition (e.g. @assigned(#seller^company-name))
  position?: 'default' | 'very_beginning' | 'towards_beginning'; // Automatic positioning property
  hideNumber?: boolean; // If true, clause is unnumbered
  noAutoSubnumbers?: boolean; // If true, paragraphs inside clause body will not get automatic subnumbers
  columnsCount?: number; // Multi-column layout: 1, 2, or 3 columns
  isMultiColumn?: boolean; // If true, body is split into columns via separator
  comments?: string; // Internal notes and guidance for clause usage in library (XML <comments>)
  // ClauseBuddy <-> Firestore v2 sync & soft-delete fields
  rev?: number; // Integer revision counter (starts at 1, increments by 1 on every write)
  createdAt?: FirestoreTimestampLike; // Firestore Timestamp (immutable after create)
  updatedAt?: FirestoreTimestampLike; // Firestore server Timestamp
  updatedBy?: string; // "web:<email>" or "word:<windows-user>"
  deleted?: boolean; // true = in Trash
  deletedAt?: FirestoreTimestampLike; // Timestamp or null
  deletedBy?: string; // Who deleted
  deleteGroup?: string; // Shared random ID for batch delete/restore
  purgeAt?: FirestoreTimestampLike; // Optional deletedAt + 30d TTL field
}

export interface FolderNode {
  id: string;
  name: string;
  parentId: string; // "" = top-level folder
  order?: number; // Sort order among siblings with same parentId
  level?: number; // Folder nesting depth from XML (<folder-1>, <folder-2>, <folder-3>)
  children?: FolderNode[];
  // ClauseBuddy <-> Firestore v2 sync & soft-delete fields
  rev?: number;
  updatedAt?: FirestoreTimestampLike;
  updatedBy?: string;
  deleted?: boolean;
  deletedAt?: FirestoreTimestampLike;
  deletedBy?: string;
  deleteGroup?: string;
  purgeAt?: FirestoreTimestampLike;
}

export interface ContractParty {
  name: string;
  shortName: string;
  role: string;
  code: string;
  address: string;
  director: string;
  directorGenitive: string;
  bankAccount: string;
  bankName: string;
  mfo: string;
  email: string;
  phone: string;
}

export interface QuestionnaireAnswer {
  id: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'boolean' | 'select';
  value: any;
  options?: string[];
  affectsVariable?: string; // name of [variable]
  affectsClauseId?: string;
}

export interface ContractDocument {
  id: string;
  title: string;
  number: string;
  date: string;
  city: string;
  partyA: ContractParty;
  partyB: ContractParty;
  clauses: Clause[];
  customVariables: Record<string, string>;
  bilingual: boolean;
  includeTitleInClause: boolean;
  includeNumbering: boolean;
  bulletFormat: boolean;
  questionnaire: QuestionnaireAnswer[];
  printTitle?: boolean; // Whether the main title is rendered on the paper
  showSystemPreamble?: boolean; // Whether default system preamble is rendered or fully custom clauses are used
  repeatingLists?: Record<string, string[]>; // e.g. {"#seller^company-name": ["ООО Ромашка", "ООО Одуванчик"]}
  templateId?: string; // Template the contract was created from
  qaAnswers?: Record<string, any>; // Q&A wizard answers, persisted with the contract
  updatedAt?: FirestoreTimestampLike; // Server time of the last save (set by Firestore)
  updatedBy?: string; // "web:<email>" of the last editor
  rev?: number; // Optimistic concurrency revision (incremented on every write)
  deleted?: boolean; // Soft-deleted (in the trash)
  deletedAt?: FirestoreTimestampLike | null;
  deletedBy?: string | null;
}

/** Lightweight row for the "Мои договоры" list. */
export interface ContractSummary {
  id: string;
  title: string;
  number: string;
  date: string;
  partyAName: string;
  partyBName: string;
  clauseCount: number;
  updatedAtMs: number | null;
  updatedBy: string;
  rev: number;
  deleted: boolean;
  deletedAt?: FirestoreTimestampLike | null;
  deletedBy?: string | null;
}

/**
 * Contract settings every new contract of a template starts with. They are stored inside
 * `defaultAnswers`, a map the database rules already allow, so no new rules are needed.
 */
export type TemplateDocumentDefaults = Partial<
  Pick<
    ContractDocument,
    | 'title' | 'city' | 'partyA' | 'partyB' | 'bilingual' | 'includeTitleInClause' | 'includeNumbering'
    | 'bulletFormat' | 'printTitle' | 'showSystemPreamble' | 'repeatingLists'
  >
>;

export interface SampleTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  partyARole: string;
  partyBRole: string;
  clauseIds: string[];
  clauses?: Clause[];
  questionnaire: QuestionnaireAnswer[];
  defaultAnswers?: { document?: TemplateDocumentDefaults } & Record<string, any>;
  customVariables?: Record<string, string>;
  rev?: number; // Optimistic concurrency revision (incremented on every write)
  updatedAt?: FirestoreTimestampLike;
  updatedBy?: string;
  deleted?: boolean; // Soft-deleted (in the trash)
  deletedAt?: FirestoreTimestampLike | null;
  deletedBy?: string | null;
}

export interface AuditRisk {
  level: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  clauseId?: string;
  suggestion?: string;
}

export interface AuditResult {
  score: number;
  unfilledVariables: string[];
  risks: AuditRisk[];
  missingSections: string[];
  summary: string;
}
