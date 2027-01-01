import { Clause, FolderNode, SampleTemplate, QuestionnaireAnswer } from '../types';

export const INITIAL_FOLDERS: FolderNode[] = [
  { id: '1', name: 'Договори (Agreements)', parentId: '', order: 1000 },
  { id: '2', name: 'Поставка (Supply)', parentId: '1', order: 1000 },
  { id: '3', name: 'Предмет договору', parentId: '2', order: 1000 },
  { id: '19', name: 'Відповідальність', parentId: '2', order: 2000 },
  { id: '26', name: 'Форс-мажор', parentId: '2', order: 3000 },
  { id: '34', name: 'Приймання товару', parentId: '2', order: 4000 },
  { id: '60', name: 'Порядок поставки', parentId: '2', order: 5000 },
  { id: '8', name: 'Підряд (Contracting)', parentId: '1', order: 2000 },
  { id: '9', name: 'Відповідальність і оплата', parentId: '8', order: 1000 },
  { id: '11', name: 'Загальні умови', parentId: '1', order: 3000 },
  { id: '12', name: 'Строк дії договору', parentId: '11', order: 1000 },
  { id: '14', name: 'Підписи', parentId: '11', order: 2000 },
  { id: '29', name: 'Реквізити', parentId: '11', order: 3000 },
  { id: '36', name: 'Форс-мажор і воєнний стан', parentId: '11', order: 4000 },
  { id: '55', name: 'Повідомлення та документообіг', parentId: '11', order: 5000 },
  { id: '58', name: 'Обмеження відповідальності', parentId: '11', order: 6000 },
  { id: '65', name: 'Електронний документообіг (ЕДО)', parentId: '11', order: 7000 },
  { id: '73', name: 'Санкційні застереження та гарантії', parentId: '11', order: 8000 },
  { id: '16', name: 'Оренда (Lease)', parentId: '1', order: 4000 },
  { id: '88', name: 'Припинення договору', parentId: '16', order: 1000 },
  { id: '31', name: 'ЗЕД / Арбітраж (International)', parentId: '1', order: 5000 },
  { id: '32', name: 'Арбітражні застереження', parentId: '31', order: 1000 },
];

export const INITIAL_QUESTIONNAIRE: QuestionnaireAnswer[] = [
  {
    id: 'product_name',
    label: 'Найменування товару / продукції',
    type: 'text',
    value: 'Металопрокат марки Ст3сп',
    affectsVariable: 'Товар'
  },
  {
    id: 'payment_type',
    label: 'Порядок оплати договору',
    type: 'select',
    value: 'Передоплата (100%)',
    options: ['Передоплата (100%)', 'Післяплата (за фактом)', 'Змішана (50/50)'],
    affectsVariable: 'Порядок оплати'
  },
  {
    id: 'penalty_rate',
    label: 'Розмір неустойки за прострочення (% на день)',
    type: 'number',
    value: 0.5,
    affectsVariable: '0,5'
  },
  {
    id: 'delay_days',
    label: 'Допустимий строк прострочення поставки (у днях)',
    type: 'number',
    value: 5,
    affectsVariable: '5'
  },
  {
    id: 'annual_interest',
    label: 'Відсоток річних за користування передоплатою (%)',
    type: 'number',
    value: 18,
    affectsVariable: '18'
  },
  {
    id: 'include_edo',
    label: 'Використовувати електронний документообіг (КЕП / M.E.Doc / Вчасно)',
    type: 'boolean',
    value: true,
    affectsClauseId: '68'
  },
  {
    id: 'sanctions_check',
    label: 'Включати жорсткі санкційні гарантії та запевнення',
    type: 'boolean',
    value: true,
    affectsClauseId: '74'
  },
  {
    id: 'jurisdiction',
    label: 'Юрисдикція вирішення спорів',
    type: 'select',
    value: 'Україна (Господарський суд)',
    options: ['Україна (Господарський суд)', 'Польща (Арбітраж, м. Варшава)', 'Велика Британія (LCIA)'],
    affectsClauseId: '33'
  }
];

export const INITIAL_CLAUSES: Clause[] = [
  {
    id: '71',
    name: 'Погодження умов шляхом оплати рахунка',
    category: 'Поставка',
    folderId: '3',
    titleRu: 'Погодження умов поставки',
    titleEn: 'Agreement on delivery terms',
    contentRu: 'Факт поставки товару «[Товар]» або факт оплати рахунка-фактури № [Номер рахунка] означає взаємну згоду [Постачальника] і [Покупця] з умовами поставки та оплати товару, його ціною, загальною кількістю, асортиментом і номенклатурою, зазначеними в рахунках-фактурах [Постачальника].\n\tПорядок оплати: [Порядок оплати].',
    contentEn: 'The fact of delivery of the [Goods] or payment of the [Invoice] constitutes mutual agreement of the [Supplier] and the [Buyer] with the terms of delivery, payment, price, and quantity stated in the [Supplier]\'s invoices.',
    level: 0,
    isFavorite: true,
    variables: ['Товар', 'Номер рахунка', 'Постачальник', 'Покупець', 'Порядок оплати'],
    tags: ['поставка', 'оплата', 'рахунок'],
    questions: [
      {
        id: 'product_name',
        label: 'Найменування товару / продукції',
        type: 'text',
        value: 'Металопрокат марки Ст3сп',
        affectsVariable: 'Товар'
      },
      {
        id: 'payment_type',
        label: 'Порядок оплати договору',
        type: 'select',
        value: 'Передоплата (100%)',
        options: ['Передоплата (100%)', 'Післяплата (за фактом)', 'Змішана (50/50)'],
        affectsVariable: 'Порядок оплати'
      }
    ]
  },
  {
    id: '20',
    name: 'Неустойка за несвоєчасну поставку',
    category: 'Відповідальність',
    folderId: '19',
    titleRu: 'Відповідальність Постачальника',
    titleEn: 'Supplier Liability',
    contentRu: 'У разі порушення [Постачальником] строків поставки товару [Постачальник] сплачує [Покупцю] неустойку в розмірі [0,5]% вартості непоставленого товару за кожен день прострочення.',
    contentEn: 'In case of breach by the [Supplier] of the delivery terms of the [Products], the [Supplier] shall pay to the [Buyer] a penalty of [0.5]% of the value of undelivered [Products] for each day of delay.',
    level: 0,
    isFavorite: true,
    variables: ['Постачальник', 'Покупець', '0,5'],
    tags: ['неустойка', 'прострочення', 'штраф'],
    questions: [
      {
        id: 'penalty_rate',
        label: 'Розмір неустойки за прострочення (% на день)',
        type: 'number',
        value: 0.5,
        affectsVariable: '0,5'
      }
    ]
  },
  {
    id: '21',
    name: 'Відсотки за передоплату в разі прострочення',
    category: 'Відповідальність',
    folderId: '19',
    titleRu: 'Відсотки за користування грошовими коштами',
    titleEn: 'Interest on Prepayment',
    contentRu: 'Якщо строки поставки товару порушено більш ніж на [5] днів, а [Покупцем] внесено передоплату, [Постачальник] за користування грошовими коштами зобов’язаний сплатити [Покупцю] [18]% річних від суми передоплати за період із дати оплати до дня фактичної поставки або повернення коштів.',
    contentEn: 'If delivery is delayed by more than [5] days and prepayment was made, the [Supplier] shall pay [18]% per annum on the prepaid amount for the delay period.',
    level: 0,
    isFavorite: false,
    variables: ['Покупець', '5', 'Постачальник', '18'],
    tags: ['передоплата', 'відсотки', 'повернення'],
    questions: [
      {
        id: 'delay_days',
        label: 'Допустимий строк прострочення поставки (у днях)',
        type: 'number',
        value: 5,
        affectsVariable: '5'
      },
      {
        id: 'annual_interest',
        label: 'Відсоток річних за користування передоплатою (%)',
        type: 'number',
        value: 18,
        affectsVariable: '18'
      }
    ]
  },
  {
    id: '35',
    name: 'Приймання товару за Інструкціями П-6 і П-7',
    category: 'Приймання',
    folderId: '34',
    titleRu: 'Порядок приймання товару',
    titleEn: 'Procedure for Acceptance of Goods',
    contentRu: 'Приймання товару «[Товар]» за кількістю та якістю здійснюється [Покупцем] відповідно до встановлених стандартів і супровідних документів.\n\tСторони погодили, що [Покупець] має право скласти акти приймання товару за якістю або кількістю односторонньо за відсутності спеціалізованої інспекції.',
    contentEn: 'Acceptance of [Goods] by quantity and quality is executed by [Buyer] in accordance with standards and transport documents.',
    level: 0,
    isFavorite: false,
    variables: ['Товар', 'Покупець'],
    tags: ['приймання', 'якість', 'кількість'],
    questions: []
  },
  {
    id: '10',
    name: 'Одностороння відмова від договору підряду',
    category: 'Підряд',
    folderId: '9',
    titleRu: 'Розірвання договору та повернення передоплати',
    titleEn: 'Termination and Prepayment Refund',
    contentRu: 'Якщо строки виконання робіт ([Вид робіт]) порушено більш ніж на [10] днів, [Замовник] має право відмовитися від договору в односторонньому порядку, надіславши письмове повідомлення [Підряднику].\n\tПри цьому [Підрядник] зобов’язаний протягом [3] днів повернути [Замовнику] передоплату за вирахуванням вартості фактично виконаних і прийнятих робіт.',
    contentEn: 'In the event that the deadlines for performing work are breached by more than [10] days, the [Customer] has the right to unilaterally terminate the agreement.',
    level: 0,
    isFavorite: true,
    variables: ['Вид робіт', '10', 'Замовник', 'Підрядник', '3'],
    tags: ['підряд', 'розірвання', 'передоплата'],
    questions: [
      {
        id: 'delay_limit',
        label: 'Строк прострочення для односторонньої відмови (у днях)',
        type: 'number',
        value: 10,
        affectsVariable: '10'
      },
      {
        id: 'refund_days',
        label: 'Строк повернення передоплати (у днях)',
        type: 'number',
        value: 3,
        affectsVariable: '3'
      }
    ]
  },
  {
    id: '13',
    name: 'Строк дії договору',
    category: 'Загальні умови',
    folderId: '12',
    titleRu: 'Строк дії договору',
    titleEn: 'Term of Agreement',
    contentRu: 'Цей Договір набирає чинності з моменту його підписання обома Сторонами і діє до [31.12.2027] року або до повного виконання Сторонами своїх зобов’язань за цим Договором.',
    contentEn: 'This Agreement enters into force upon signature by both Parties and remains valid until [31.12.2027] or until full execution of contractual obligations.',
    level: 0,
    isFavorite: true,
    variables: ['31.12.2027'],
    tags: ['строк', 'дія', 'дата'],
    questions: []
  },
  {
    id: '57',
    name: 'Обмін електронними повідомленнями',
    category: 'Загальні умови',
    folderId: '55',
    titleRu: 'Електронна комунікація',
    titleEn: 'Electronic Communications',
    contentRu: 'Сторони погодилися, що повідомлення, рахунки-фактури, додатки до Договору та листи, отримані й передані електронною поштою на адреси, зазначені в Договорі, мають юридичну силу письмового оригіналу.\n\t[Роль Сторони А], електронна пошта: [Email Сторони А]\n\t[Роль Сторони Б], електронна пошта: [Email Сторони Б]',
    contentEn: 'The Parties agreed that notices, invoices, and documents exchanged via email addresses listed in the Agreement carry the legal force of an original written document.',
    level: 0,
    isFavorite: true,
    variables: ['Роль Сторони А', 'Email Сторони А', 'Роль Сторони Б', 'Email Сторони Б'],
    tags: ['email', 'зв’язок', 'електронна пошта'],
    questions: []
  },
  {
    id: '68',
    name: 'Електронний документообіг (ЕДО / КЕП)',
    category: 'ЕДО',
    folderId: '65',
    titleRu: 'Електронний документообіг',
    titleEn: 'Electronic Document Interchange',
    contentRu: 'Сторони зобов’язуються використовувати сервіс електронного документообігу (M.E.Doc / Вчасно / власне ПЗ) для підписання первинних документів, специфікацій та актів із використанням кваліфікованого електронного підпису (КЕП/УЕП).\n\tНадіслані електронні документи мають повну юридичну силу та визнаються рівнозначними паперовим документам.',
    contentEn: 'The Parties undertake to use an electronic document management system for signing primary documents and specifications using Qualified Electronic Signatures (QES).',
    level: 0,
    isFavorite: true,
    variables: [],
    tags: ['ЕДО', 'КЕП', 'M.E.Doc', 'Вчасно', 'цифровий підпис'],
    questions: [
      {
        id: 'include_edo',
        label: 'Використовувати електронний документообіг (КЕП / M.E.Doc / Вчасно)',
        type: 'boolean',
        value: true,
        affectsClauseId: '68'
      }
    ]
  },
  {
    id: '74',
    name: 'Застереження про бенефіціарів і санкції',
    category: 'Застереження',
    folderId: '73',
    titleRu: 'Санкційні гарантії Сторін',
    titleEn: 'Sanctions Warranties',
    contentRu: 'Сторони підтверджують і гарантують, що на момент укладення цього Договору кінцевими бенефіціарними власниками, акціонерами або керівниками юридичних осіб не є особи із санкційних списків, а також держави-агресори.',
    contentEn: 'The Parties confirm and warrant that as of the date of execution, no ultimate beneficial owners or directors belong to sanctioned lists or hostile state jurisdictions.',
    level: 0,
    isFavorite: true,
    variables: [],
    tags: ['санкції', 'гарантії', 'бенефіціари'],
    questions: [
      {
        id: 'sanctions_check',
        label: 'Включати жорсткі санкційні гарантії та запевнення',
        type: 'boolean',
        value: true,
        affectsClauseId: '74'
      }
    ]
  },
  {
    id: '91',
    name: 'Повна версія форс-мажору',
    category: 'Форс-мажор',
    folderId: '36',
    titleRu: 'Форс-мажорні обставини',
    titleEn: 'Force Majeure Clause',
    contentRu: 'Сторони звільняються від відповідальності за невиконання або неналежне виконання зобов’язань за цим Договором у разі виникнення обставин непереборної сили (форс-мажор), що виникли поза волею Сторін.\n\tСторона, для якої настали форс-мажорні обставини, зобов’язана протягом [14] днів повідомити іншу Сторону та надати сертифікат Торгово-промислової палати.',
    contentEn: 'The Parties shall be released from liability for partial or complete non-performance of obligations under this Agreement if such failure is caused by force majeure events.\n\tThe affected Party shall notify the other Party within [14] days and provide a Certificate from the Chamber of Commerce.',
    level: 0,
    isFavorite: false,
    variables: ['14'],
    tags: ['форс-мажор', 'ТПП', 'війна', 'карантин'],
    questions: []
  },
  {
    id: '33',
    name: 'Альтернативний міжнародний арбітраж',
    category: 'ЗЕД',
    folderId: '32',
    titleRu: 'Порядок вирішення спорів (Арбітраж)',
    titleEn: 'Dispute Resolution (Arbitration)',
    contentRu: 'Усі спори та розбіжності, що виникають із цього контракту, на вибір Сторони-ініціатора підлягають вирішенню або в судах [України], або в судах [Польщі], або в Арбітражному суді при [Польській господарській палаті] у м. [Варшава] одноособовим арбітром.',
    contentEn: 'Any dispute, controversy or claim arising out of or relating to this contract shall be settled at the option of the initiating Party either by courts of [Ukraine], courts of [Poland], or under Arbitration Rules of the Court of Arbitration at the [Polish Chamber of Commerce] in [Warsaw].',
    level: 0,
    isFavorite: false,
    variables: ['України', 'Польщі', 'Польській господарській палаті', 'Варшава'],
    tags: ['ЗЕД', 'арбітраж', 'міжнародний', 'суд'],
    questions: [
      {
        id: 'jurisdiction',
        label: 'Юрисдикція вирішення спорів',
        type: 'select',
        value: 'Україна (Господарський суд)',
        options: ['Україна (Господарський суд)', 'Польща (Арбітраж, м. Варшава)', 'Велика Британія (LCIA)'],
        affectsClauseId: '33'
      }
    ]
  },
  {
    id: '18',
    name: 'Одностороннє припинення оренди',
    category: 'Оренда',
    folderId: '88',
    titleRu: 'Припинення договору оренди',
    titleEn: 'Lease Agreement Termination',
    contentRu: 'Датою припинення договору у випадках, передбачених цим пунктом, є дата отримання [Орендарем] повідомлення [Орендодавця]. У разі неналежного вручення лист вважається отриманим на [5]-й день із моменту здавання організації зв’язку.',
    contentEn: 'The termination date of the lease shall be the date of receipt by the [Tenant] of notice from the [Landlord].',
    level: 0,
    isFavorite: true,
    variables: ['Орендарем', 'Орендодавця', '5'],
    tags: ['оренда', 'повідомлення', 'розірвання'],
    questions: []
  }
];

export const SAMPLE_TEMPLATES: SampleTemplate[] = [
  {
    id: 'tpl-supply',
    name: 'Договір поставки товарів',
    category: 'Поставка',
    description: 'Комплексний шаблон поставки: правила приймання, санкції, неустойка та ЕДО.',
    partyARole: 'Постачальник',
    partyBRole: 'Покупець',
    clauseIds: ['71', '35', '20', '21', '57', '68', '74', '91', '13'],
    questionnaire: INITIAL_QUESTIONNAIRE,
    customVariables: {
      'Товар': 'Металопрокат марки Ст3сп',
      'Порядок оплати': 'Передоплата (100%)',
      '0,5': '0.5',
      '18': '18',
      '5': '5',
      '14': '14',
      '31.12.2027': '31.12.2027'
    }
  },
  {
    id: 'tpl-contracting',
    name: 'Договір підряду (Виконання робіт)',
    category: 'Підряд',
    description: 'Шаблон підряду з гнучкими правилами розірвання, поверненням авансів і санкційними гарантіями.',
    partyARole: 'Підрядник',
    partyBRole: 'Замовник',
    clauseIds: ['10', '57', '68', '74', '91', '13'],
    questionnaire: [
      {
        id: 'work_type',
        label: 'Опис виконуваних підрядних робіт',
        type: 'text',
        value: 'Монтаж будівельних конструкцій',
        affectsVariable: 'Вид робіт'
      },
      {
        id: 'delay_limit',
        label: 'Строк прострочення для односторонньої відмови (у днях)',
        type: 'number',
        value: 10,
        affectsVariable: '10'
      },
      {
        id: 'refund_days',
        label: 'Строк повернення передоплати (у днях)',
        type: 'number',
        value: 3,
        affectsVariable: '3'
      },
      {
        id: 'use_edo',
        label: 'Використовувати електронний документообіг (ЕДО)',
        type: 'boolean',
        value: true,
        affectsClauseId: '68'
      }
    ],
    customVariables: {
      '10': '10',
      '3': '3',
      'Замовник': 'Замовник',
      'Підрядник': 'Підрядник',
      '31.12.2027': '31.12.2027'
    }
  },
  {
    id: 'tpl-ved',
    name: 'ЗЕД контракт з арбітражем',
    category: 'ЗЕД',
    description: 'Двомовний міжнародний контракт з альтернативним арбітражем і вибором підсудності.',
    partyARole: 'Продавець (Seller)',
    partyBRole: 'Покупець (Buyer)',
    clauseIds: ['71', '20', '33', '74', '91', '13'],
    questionnaire: [
      {
        id: 'country_jurisdiction',
        label: 'Суди якої країни, крім України, можуть розглядати спір?',
        type: 'select',
        value: 'Польщі',
        options: ['Польщі', 'Німеччини', 'Великої Британії'],
        affectsVariable: 'Польщі'
      },
      {
        id: 'bilingual_mode',
        label: 'Складати контракт двома мовами (UA / EN)',
        type: 'boolean',
        value: true
      }
    ],
    customVariables: {
      'України': 'України',
      'Польщі': 'Польщі',
      'Польській господарській палаті': 'Польській господарській палаті',
      'Варшава': 'Варшава'
    }
  }
];
