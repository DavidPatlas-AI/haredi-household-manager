/**
 * Haredi household budget categories (sourced from v5 archive, cleaned).
 * Each item: { id, group, type: 'income'|'expense', he, ru }
 */
window.BUDGET_CATEGORIES = [
  /* Income */
  { id: 'inc-salary-father', group: 'income', type: 'income', he: 'משכורת אב', ru: 'Зарплата отца' },
  { id: 'inc-salary-mother', group: 'income', type: 'income', he: 'משכורת אם', ru: 'Зарплата матери' },
  { id: 'inc-child-allowance', group: 'income', type: 'income', he: 'קצבת ילדים', ru: 'Детские пособия' },
  { id: 'inc-kollel', group: 'income', type: 'income', he: 'מלגת כולל/אברך', ru: 'Стипендия колеля/авреха' },
  { id: 'inc-study-stipend', group: 'income', type: 'income', he: 'מלגת לימודים', ru: 'Учебная стипендия' },
  { id: 'inc-other', group: 'income', type: 'income', he: 'הכנסות נוספות', ru: 'Прочие доходы' },

  /* Housing */
  { id: 'exp-rent', group: 'housing', type: 'expense', he: 'שכר דירה', ru: 'Аренда жилья' },
  { id: 'exp-electricity', group: 'housing', type: 'expense', he: 'חשמל', ru: 'Электричество' },
  { id: 'exp-gas', group: 'housing', type: 'expense', he: 'גז', ru: 'Газ' },
  { id: 'exp-water', group: 'housing', type: 'expense', he: 'מים', ru: 'Вода' },
  { id: 'exp-arnona', group: 'housing', type: 'expense', he: 'ארנונה', ru: 'Арнона (налог на жильё)' },
  { id: 'exp-home-insurance', group: 'housing', type: 'expense', he: 'ביטוח דירה', ru: 'Страховка жилья' },

  /* Food */
  { id: 'exp-food-meat', group: 'food', type: 'expense', he: 'מזון כשר — בשר', ru: 'Кошерная еда — мясо' },
  { id: 'exp-food-dairy', group: 'food', type: 'expense', he: 'מזון כשר — חלב', ru: 'Кошерная еда — молочное' },
  { id: 'exp-food-produce', group: 'food', type: 'expense', he: 'מזון כשר — ירקות ופירות', ru: 'Кошерная еда — овощи и фрукты' },
  { id: 'exp-food-dry', group: 'food', type: 'expense', he: 'מזון כשר — מזון יבש', ru: 'Кошерная еда — сухие продукты' },
  { id: 'exp-food-bread', group: 'food', type: 'expense', he: 'מזון כשר — לחם ומאפים', ru: 'Кошерная еда — хлеб и выпечка' },
  { id: 'exp-food-drinks', group: 'food', type: 'expense', he: 'מזון כשר — משקאות', ru: 'Кошерная еда — напитки' },
  { id: 'exp-food-other', group: 'food', type: 'expense', he: 'מזון כשר — אחר', ru: 'Кошерная еда — другое' },
  { id: 'exp-shabbat-food', group: 'food', type: 'expense', he: 'שבת — מזון ואירוח', ru: 'Шаббат — еда и гостеприимство' },

  /* Education */
  { id: 'exp-tuition-yeshiva', group: 'education', type: 'expense', he: 'שכר לימוד ישיבה', ru: 'Оплата ешивы' },
  { id: 'exp-tuition-cheder', group: 'education', type: 'expense', he: 'שכר לימוד תלמוד תורה', ru: 'Оплата талмуд-торы' },
  { id: 'exp-tuition-school', group: 'education', type: 'expense', he: 'שכר לימוד בית ספר', ru: 'Оплата школы' },
  { id: 'exp-tuition-kindergarten', group: 'education', type: 'expense', he: 'שכר לימוד גן ילדים', ru: 'Оплата детского сада' },
  { id: 'exp-tuition-kollel', group: 'education', type: 'expense', he: 'שכר לימוד כולל', ru: 'Оплата колеля' },
  { id: 'exp-books', group: 'education', type: 'expense', he: 'ספרים וציוד לימוד', ru: 'Книги и учебные материалы' },
  { id: 'exp-hugim', group: 'education', type: 'expense', he: 'חוגים', ru: 'Кружки' },

  /* Transport & health */
  { id: 'exp-transport', group: 'transport', type: 'expense', he: 'תחבורה', ru: 'Транспорт' },
  { id: 'exp-fuel', group: 'transport', type: 'expense', he: 'דלק', ru: 'Топливо' },
  { id: 'exp-car-insurance', group: 'transport', type: 'expense', he: 'ביטוח רכב', ru: 'Страховка авто' },
  { id: 'exp-health-insurance', group: 'health', type: 'expense', he: 'ביטוח בריאות', ru: 'Медстраховка' },
  { id: 'exp-medicine', group: 'health', type: 'expense', he: 'תרופות', ru: 'Лекарства' },
  { id: 'exp-medical', group: 'health', type: 'expense', he: 'טיפולים רפואיים', ru: 'Медлечение' },

  /* Tzedakah / maaser */
  { id: 'exp-tzedakah', group: 'tzedakah', type: 'expense', he: 'צדקה', ru: 'Цдака' },
  { id: 'exp-maaser', group: 'tzedakah', type: 'expense', he: 'מעשר כספים', ru: 'Маасер' },
  { id: 'exp-yeshiva-support', group: 'tzedakah', type: 'expense', he: 'תמיכה בישיבות', ru: 'Поддержка ешив' },
  { id: 'exp-institution-support', group: 'tzedakah', type: 'expense', he: 'תמיכה במוסדות', ru: 'Поддержка учреждений' },

  /* Holidays */
  { id: 'exp-pesach', group: 'holidays', type: 'expense', he: 'חגים — פסח', ru: 'Праздники — Песах' },
  { id: 'exp-tishrei', group: 'holidays', type: 'expense', he: 'חגים — תשרי (ר״ה / יוה״כ / סוכות)', ru: 'Праздники — Тишрей' },
  { id: 'exp-chanukah', group: 'holidays', type: 'expense', he: 'חגים — חנוכה', ru: 'Праздники — Ханука' },
  { id: 'exp-purim', group: 'holidays', type: 'expense', he: 'חגים — פורים', ru: 'Праздники — Пурим' },
  { id: 'exp-shavuot', group: 'holidays', type: 'expense', he: 'חגים — שבועות', ru: 'Праздники — Шавуот' },
  { id: 'exp-other-holiday', group: 'holidays', type: 'expense', he: 'חגים — אחר', ru: 'Праздники — другое' },

  /* Family / simchas */
  { id: 'exp-wedding', group: 'family', type: 'expense', he: 'חתונות ושמחות', ru: 'Свадьбы и торжества' },
  { id: 'exp-bar-mitzvah', group: 'family', type: 'expense', he: 'בר/בת מצווה', ru: 'Бар/бат-мицва' },
  { id: 'exp-brit', group: 'family', type: 'expense', he: 'ברית מילה / פדיון הבן', ru: 'Брит / Пидьон ха-бен' },
  { id: 'exp-family-gifts', group: 'family', type: 'expense', he: 'מתנות משפחה', ru: 'Семейные подарки' },

  /* Religious items */
  { id: 'exp-judaica', group: 'religious', type: 'expense', he: 'דת — תפילין / טלית / מזוזות', ru: 'Иудаика — тфилин / талит / мезузы' },
  { id: 'exp-mikveh', group: 'religious', type: 'expense', he: 'מקווה', ru: 'Миква' },
  { id: 'exp-shul', group: 'religious', type: 'expense', he: 'בית כנסת / עליות', ru: 'Синагога / алиёт' },

  /* Clothing & misc */
  { id: 'exp-clothing-shabbat', group: 'clothing', type: 'expense', he: 'ביגוד — בגדי שבת', ru: 'Одежда — шаббатная' },
  { id: 'exp-clothing', group: 'clothing', type: 'expense', he: 'ביגוד והנעלה', ru: 'Одежда и обувь' },
  { id: 'exp-tech', group: 'misc', type: 'expense', he: 'מחשבים וטכנולוגיה', ru: 'Компьютеры и техника' },
  { id: 'exp-gemach-repay', group: 'misc', type: 'expense', he: 'החזר גמ״ח', ru: 'Возврат гемаха' },
  { id: 'exp-other', group: 'misc', type: 'expense', he: 'הוצאות שונות', ru: 'Прочие расходы' },
];

window.CATEGORY_GROUPS = {
  income: { he: 'הכנסות', ru: 'Доходы' },
  housing: { he: 'דיור', ru: 'Жильё' },
  food: { he: 'מזון ושבת', ru: 'Еда и шаббат' },
  education: { he: 'חינוך', ru: 'Образование' },
  transport: { he: 'תחבורה', ru: 'Транспорт' },
  health: { he: 'בריאות', ru: 'Здоровье' },
  tzedakah: { he: 'צדקה ומעשר', ru: 'Цдака и маасер' },
  holidays: { he: 'חגים', ru: 'Праздники' },
  family: { he: 'משפחה ושמחות', ru: 'Семья и торжества' },
  religious: { he: 'דת', ru: 'Религия' },
  clothing: { he: 'ביגוד', ru: 'Одежда' },
  misc: { he: 'אחר', ru: 'Прочее' },
};

/** Categories counted as tzedakah for ma'aser calculator */
window.TZEDAKAH_CATEGORY_IDS = new Set([
  'exp-tzedakah',
  'exp-maaser',
  'exp-yeshiva-support',
  'exp-institution-support',
]);

window.HOLIDAY_PRESETS = [
  { id: 'pesach', categoryId: 'exp-pesach', he: 'פסח', ru: 'Песах' },
  { id: 'tishrei', categoryId: 'exp-tishrei', he: 'תשרי', ru: 'Тишрей' },
  { id: 'chanukah', categoryId: 'exp-chanukah', he: 'חנוכה', ru: 'Ханука' },
  { id: 'purim', categoryId: 'exp-purim', he: 'פורים', ru: 'Пурим' },
  { id: 'shavuot', categoryId: 'exp-shavuot', he: 'שבועות', ru: 'Шавуот' },
];

window.catById = function catById(id) {
  return window.BUDGET_CATEGORIES.find((c) => c.id === id);
};

window.catLabel = function catLabel(id, lang) {
  const c = window.catById(id);
  if (!c) return id;
  return lang === 'ru' ? c.ru : c.he;
};
