import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Plus,
  Trash2,
  Copy,
  Check,
  Power,
  Code2,
  Users,
  ExternalLink,
  Crown,
} from 'lucide-react';
import { AdminsPanel } from './AdminsPanel';
import {
  ApiAccessClient,
  subscribeToApiAccessClients,
  createApiAccessClient,
  updateApiAccessClient,
  deleteApiAccessClient,
} from '../../services/firebaseService';
import { firebaseConfig } from '../../lib/firebase';

interface ApiAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  showToast?: (msg: string) => void;
}

export const ApiAccessModal: React.FC<ApiAccessModalProps> = ({
  isOpen,
  onClose,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<'clients' | 'admins' | 'docs'>('clients');
  const [clients, setClients] = useState<ApiAccessClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add client form state
  const [newUid, setNewUid] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'read_write' | 'read_only'>('read_write');
  const [submitting, setSubmitting] = useState(false);

  // Copy state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setErrorMsg(null);
    const unsub = subscribeToApiAccessClients(
      (list) => {
        setClients(list);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [isOpen]);

  if (!isOpen) return null;

  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents`;
  const clausesEndpoint = `${baseUrl}/clauses`;
  const foldersEndpoint = `${baseUrl}/folders`;

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    if (showToast) showToast('Скопировано в буфер обмена');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!newUid.trim() || !newLabel.trim()) {
      setErrorMsg('Укажите UID пользователя/бота и название интеграции.');
      return;
    }
    setSubmitting(true);
    try {
      await createApiAccessClient({
        uid: newUid.trim(),
        label: newLabel.trim(),
        email: newEmail.trim() || undefined,
        role: newRole,
      });
      setNewUid('');
      setNewLabel('');
      setNewEmail('');
      setNewRole('read_write');
      if (showToast) showToast('Доступ для бота/клиента добавлен');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Не удалось добавить доступ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (client: ApiAccessClient) => {
    try {
      await updateApiAccessClient(client.uid, { active: !client.active });
      if (showToast) {
        showToast(client.active ? 'Доступ приостановлен' : 'Доступ активирован');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка обновления статуса');
    }
  };

  const handleToggleRole = async (client: ApiAccessClient) => {
    const nextRole = client.role === 'read_write' ? 'read_only' : 'read_write';
    try {
      await updateApiAccessClient(client.uid, { role: nextRole });
      if (showToast) {
        showToast(nextRole === 'read_write' ? 'Выданы права: чтение и запись' : 'Выданы права: только чтение');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка смены роли');
    }
  };

  const handleDelete = async (uid: string) => {
    try {
      await deleteApiAccessClient(uid);
      if (showToast) showToast('Доступ полностью отозван');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка удаления');
    }
  };

  const authCurlExample = `# 1. Получить ID Token бота (Email/Password) через отдельный API-ключ ClauseBuddy
curl -X POST "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=<CLAUSEBUDDY_API_KEY>" \\
  -H "Content-Type: application/json" \\
  -d '{"email":"bot@yourdomain.com","password":"BOT_PASSWORD_16_CHARS","returnSecureToken":true}'`;

  const restCrudExample = `# 2. Проверить версию схемы (meta/schema -> schemaVersion: 2)
curl -H "Authorization: Bearer <ID_TOKEN>" \\
  "${baseUrl}/meta/schema"

# 3. Список клауз только с rev (быстрая синхронизация ClauseBuddy)
curl -H "Authorization: Bearer <ID_TOKEN>" \\
  "${clausesEndpoint}?mask.fieldPaths=rev"

# 4. Создать клаузу v2 через documents:commit с серверным временем (REQUEST_TIME)
curl -X POST -H "Authorization: Bearer <ID_TOKEN>" \\
  -H "Content-Type: application/json" \\
  "https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents:commit" \\
  -d '{
    "writes": [
      {
        "update": {
          "name": "projects/${projectId}/databases/${dbId}/documents/clauses/a9k2m7p4x8q1w5z3",
          "fields": {
            "id": {"stringValue": "a9k2m7p4x8q1w5z3"},
            "name": {"stringValue": "Узгодження умов шляхом оплати рахунку"},
            "folderId": {"stringValue": "3"},
            "order": {"integerValue": "1000"},
            "titleRu": {"stringValue": ""},
            "contentRu": {"stringValue": "1. Факт поставки [Товару] означає згоду Сторін..."},
            "titleEn": {"stringValue": ""},
            "contentEn": {"stringValue": ""},
            "description": {"stringValue": "Более легкий пункт"},
            "comments": {"stringValue": ""},
            "isFavorite": {"booleanValue": false},
            "tags": {"arrayValue": {"values": []}},
            "keywords": {"arrayValue": {"values": [{"stringValue": "поставка"}]}},
            "attributes": {"mapValue": {"fields": {}}},
            "rev": {"integerValue": "1"},
            "updatedBy": {"stringValue": "word:Ivanov"},
            "deleted": {"booleanValue": false},
            "deletedAt": {"nullValue": null}
          }
        },
        "currentDocument": {"exists": false},
        "updateTransforms": [
          {"fieldPath": "createdAt", "setToServerValue": "REQUEST_TIME"},
          {"fieldPath": "updatedAt", "setToServerValue": "REQUEST_TIME"}
        ]
      }
    ]
  }'

# 5. Мягкое удаление (DELETE запрещён правилами первые 30 дней!)
# Выполняйте documents:commit с updateMask (deleted=true, deletedBy, deleteGroup, rev=prev+1)
# и updateTransforms: deletedAt=REQUEST_TIME, updatedAt=REQUEST_TIME.`;

  const nodeSdkExample = `import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { getFirestore, doc, runTransaction, serverTimestamp } from "firebase/firestore";

const app = initializeApp({
  apiKey: process.env.CLAUSEBUDDY_API_KEY,
  authDomain: "${firebaseConfig.authDomain}",
  projectId: "${projectId}",
  appId: "${firebaseConfig.appId}"
});

const auth = getAuth(app);
const db = getFirestore(app, "${dbId}");

await signInWithEmailAndPassword(auth, process.env.BOT_EMAIL!, process.env.BOT_PASSWORD!);

// Обновление клаузы v2 строго в транзакции с проверкой rev и serverTimestamp()
await runTransaction(db, async (tx) => {
  const ref = doc(db, "clauses", "a9k2m7p4x8q1w5z3");
  const snap = await tx.get(ref);
  if (!snap.exists()) throw new Error("Not found");
  const currentRev = snap.data().rev;
  tx.set(ref, {
    contentRu: "1. Обновлённый текст пункта в разметке ClauseBuddy...",
    rev: currentRev + 1,
    updatedAt: serverTimestamp(),
    updatedBy: "word:BotService"
  }, { merge: true });
});`;

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-[2px] flex items-center justify-center p-4 font-ui-sans">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] shadow-[0_20px_60px_rgba(15,23,42,0.16)] border border-[#E6EAF0] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-[#E6EAF0] flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] border border-[#BFDBFE] text-[#2563EB] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#111827]">Доступ: боты и администраторы</h2>
              <p className="text-[12px] text-slate-500">
                Доступ ботов по Firebase UID, администраторы рабочего пространства и документация API
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#111827] hover:bg-[#F7F9FC] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-6 pt-2 pb-0 border-b border-[#E6EAF0] bg-[#F7F9FC] flex items-center space-x-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('clients')}
            className={`px-3.5 py-2 text-[12.5px] font-semibold border-b-2 transition-colors flex items-center space-x-1.5 cursor-pointer ${
              activeTab === 'clients'
                ? 'border-[#2563EB] text-[#2563EB] bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Доступ ботов ({clients.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('admins')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors flex items-center space-x-1.5 cursor-pointer ${
              activeTab === 'admins'
                ? 'border-blue-600 text-[#1D4ED8] bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Администраторы</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('docs')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors flex items-center space-x-1.5 cursor-pointer ${
              activeTab === 'docs'
                ? 'border-blue-600 text-[#1D4ED8] bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Эндпоинты и примеры запросов</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}

          {activeTab === 'admins' ? (
            <AdminsPanel />
          ) : activeTab === 'clients' ? (
            <>
              {/* Instructions callout */}
              <div className="p-4 rounded-xl bg-[#EEF4FF]/70 border border-[#BFDBFE]/80 text-xs text-slate-700 space-y-1.5">
                <p className="font-bold text-[#111827]">Как подключить внешнего бота или сервис:</p>
                <ol className="list-decimal list-inside space-y-1 text-slate-700">
                  <li>
                    Откройте{' '}
                    <a
                      href={`https://console.firebase.google.com/project/${projectId}/authentication/providers`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#1D4ED8] font-semibold hover:underline inline-flex items-center gap-0.5"
                    >
                      Firebase Console → Authentication
                      <ExternalLink className="w-3 h-3" />
                    </a>{' '}
                    и включите провайдер <strong>Email/Password</strong>.
                  </li>
                  <li>
                    Во вкладке <strong>Users</strong> нажмите <strong>Add user</strong>, создайте аккаунт для бота ClauseBuddy (пароль ≥ 16 случайных символов) и скопируйте его <strong>User UID</strong>.
                  </li>
                  <li>
                    Добавьте этот <strong>UID</strong> в форму ниже — правила <code className="font-mono bg-white px-1 rounded border border-[#BFDBFE]">firestore.rules</code> мгновенно откроют ему доступ.
                  </li>
                  <li>
                    <strong>Отдельный API-ключ для ClauseBuddy:</strong> откройте{' '}
                    <a
                      href={`https://console.cloud.google.com/apis/credentials?project=${projectId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#1D4ED8] font-semibold hover:underline inline-flex items-center gap-0.5"
                    >
                      Google Cloud Console → Credentials
                      <ExternalLink className="w-3 h-3" />
                    </a>{' '}
                    → Create Credentials → API key → <em>Application restrictions: None</em> (без HTTP referrer),{' '}
                    <em>API restrictions: Identity Toolkit API, Token Service API</em>. App Check enforcement для Firestore и Auth должен быть выключен.
                  </li>
                </ol>
              </div>

              {/* Add new client form */}
              <form
                onSubmit={handleAddClient}
                className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E6EAF0] space-y-3"
              >
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#2563EB]" />
                  <span>Добавить разрешённый UID (бот / сервис / пользователь)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Firebase User UID *
                    </label>
                    <input
                      type="text"
                      required
                      value={newUid}
                      onChange={(e) => setNewUid(e.target.value)}
                      placeholder="Например: xY9k2LmN4pQrStUvWxYz123456"
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E6EAF0] rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Название интеграции *
                    </label>
                    <input
                      type="text"
                      required
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder="Например: Telegram-бот договоров"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E6EAF0] rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Email (заметка, опционально)
                    </label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="bot@example.com"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E6EAF0] rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Уровень прав
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as 'read_write' | 'read_only')}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E6EAF0] rounded-lg focus:outline-none focus:border-blue-500"
                    >
                      <option value="read_write">Полный доступ (чтение + запись + удаление)</option>
                      <option value="read_only">Только чтение</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{submitting ? 'Сохранение...' : 'Разрешить доступ'}</span>
                  </button>
                </div>
              </form>

              {/* Clients list */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Авторизованные клиенты ({clients.length})
                </h3>

                {loading ? (
                  <p className="text-xs text-slate-500 py-4 text-center">Загрузка списка...</p>
                ) : clients.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-[#E6EAF0] text-center text-xs text-slate-500">
                    Пока не добавлено ни одного бота или внешнего клиента. Доступ есть только у вашего аккаунта владельца.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {clients.map((c) => (
                      <div
                        key={c.uid}
                        className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          c.active
                            ? 'bg-white border-[#E6EAF0]'
                            : 'bg-[#F7F9FC] border-[#E6EAF0] opacity-70'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-[#111827]">{c.label}</span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                c.active
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {c.active ? 'Активен' : 'Приостановлен'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleRole(c)}
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                                c.role === 'read_write'
                                  ? 'bg-[#EEF4FF] text-[#1D4ED8] border-[#BFDBFE] hover:bg-blue-100'
                                  : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                              }`}
                              title="Нажмите, чтобы переключить права"
                            >
                              {c.role === 'read_write' ? 'Чтение + Запись' : 'Только чтение'}
                            </button>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500">
                            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700 truncate max-w-[260px]">
                              {c.uid}
                            </code>
                            {c.email && <span className="truncate">{c.email}</span>}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(c)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                              c.active
                                ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{c.active ? 'Отключить' : 'Включить'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(c.uid)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                            title="Отозвать доступ и удалить"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4 text-xs">
              {/* Endpoints */}
              <div className="space-y-2">
                <h3 className="font-bold text-slate-800">Базовые эндпоинты Firestore REST API</h3>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#E6EAF0] space-y-2">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-600">Коллекция клауз (clauses):</span>
                      <button
                        type="button"
                        onClick={() => copyText('clausesUrl', clausesEndpoint)}
                        className="text-[#2563EB] hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'clausesUrl' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Копировать</span>
                      </button>
                    </div>
                    <code className="block font-mono text-[11px] bg-white p-2 rounded border border-[#E6EAF0] break-all text-slate-800">
                      {clausesEndpoint}
                    </code>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-600">Коллекция папок (folders):</span>
                      <button
                        type="button"
                        onClick={() => copyText('foldersUrl', foldersEndpoint)}
                        className="text-[#2563EB] hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'foldersUrl' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Копировать</span>
                      </button>
                    </div>
                    <code className="block font-mono text-[11px] bg-white p-2 rounded border border-[#E6EAF0] break-all text-slate-800">
                      {foldersEndpoint}
                    </code>
                  </div>
                </div>
              </div>

              {/* Auth curl */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800">Шаг 1. Авторизация бота (получение Bearer-токена)</h3>
                  <button
                    type="button"
                    onClick={() => copyText('authCurl', authCurlExample)}
                    className="text-[#2563EB] hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'authCurl' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Копировать</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                  {authCurlExample}
                </pre>
              </div>

              {/* CRUD curl */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800">Шаг 2. Примеры чтения, создания, редактирования и удаления (REST)</h3>
                  <button
                    type="button"
                    onClick={() => copyText('crudCurl', restCrudExample)}
                    className="text-[#2563EB] hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'crudCurl' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Копировать</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                  {restCrudExample}
                </pre>
              </div>

              {/* Node.js SDK example */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800">Альтернатива: Node.js / TypeScript (Firebase Client SDK)</h3>
                  <button
                    type="button"
                    onClick={() => copyText('nodeSdk', nodeSdkExample)}
                    className="text-[#2563EB] hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'nodeSdk' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Копировать</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                  {nodeSdkExample}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
