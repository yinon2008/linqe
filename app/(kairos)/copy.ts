// Plain-Hebrew copy for people who are new to trading: a glossary and a one-line pitch per strategy.

export type Term = { term: string; aka?: string[]; short: string; long: string }

export const GLOSSARY: Term[] = [
  { term: 'לונג', aka: ['Long'], short: 'קונים עכשיו ומרוויחים אם המחיר עולה.', long: 'עסקת קנייה. קונים את הנכס במחיר מסוים בתקווה למכור אותו יקר יותר. אם המחיר יורד — מפסידים.' },
  { term: 'שורט', aka: ['Short'], short: 'מוכרים עכשיו ומרוויחים אם המחיר יורד.', long: 'עסקת מכירה בחסר. מרוויחים כשהמחיר יורד ומפסידים כשהוא עולה. מסוכנת יותר למתחילים כי אין גבול תיאורטי להפסד.' },
  { term: 'סטופ', aka: ['Stop', 'סטופ לוס'], short: 'המחיר שבו יוצאים בהפסד כדי לא להפסיד יותר.', long: 'פקודת הגנה. קובעים מראש מחיר שאם השוק מגיע אליו — העסקה נסגרת אוטומטית בהפסד קטן וידוע. בלי סטופ, הפסד קטן יכול להפוך לגדול.' },
  { term: 'יעד', aka: ['Target', 'טייק פרופיט'], short: 'המחיר שבו לוקחים רווח.', long: 'מחיר שנקבע מראש לסגירת העסקה ברווח. המערכת מציבה יעדים ברמות שהמחיר נוטה להגיע אליהן.' },
  { term: 'כניסה', aka: ['Entry'], short: 'המחיר שבו פותחים את העסקה.', long: 'המחיר המתוכנן לפתיחת העסקה לפי חוקי השיטה. כניסה רחוקה ממנו משנה את הסיכון.' },
  { term: 'סטאפ', aka: ['Setup'], short: 'מצב שבו כל תנאי החובה של שיטה מתקיימים.', long: 'הזדמנות לפי השיטה: כל שלבי החובה התקיימו ויש כניסה, סטופ ויעד הגיוניים. סטאפ הוא לא הבטחה לרווח.' },
  { term: 'יחס סיכון/סיכוי', aka: ['R:R', 'RR'], short: 'כמה אפשר להרוויח מול כמה מסכנים.', long: 'אם מסכנים 100$ כדי להרוויח 200$, היחס הוא 1:2. ביחס 1:2 מספיק לצדוק בשליש מהעסקות כדי לא להפסיד.' },
  { term: 'נר', aka: ['Candle'], short: 'עמודה בגרף שמראה את תנועת המחיר בפרק זמן אחד.', long: 'כל נר מראה ארבעה מחירים: פתיחה, סגירה, הגבוה והנמוך. נר ירוק = המחיר עלה, נר אדום = ירד. הקו הדק (פתיל) מראה עד לאן המחיר הגיע.' },
  { term: 'טווח זמן', aka: ['Timeframe'], short: 'כמה זמן מייצג כל נר.', long: 'ב-5 דק׳ כל נר הוא חמש דקות של מסחר. טווח נמוך = יותר רעש ויותר הזדמנויות; טווח גבוה = תמונה אמינה יותר.' },
  { term: 'מגמה', aka: ['Trend'], short: 'הכיוון הכללי של המחיר.', long: 'מגמה עולה = שיאים ושפלים שהולכים ועולים. לסחור עם המגמה קל יותר מאשר נגדה.' },
  { term: 'נזילות', aka: ['Liquidity'], short: 'אזורים שבהם יושבות הרבה פקודות סטופ.', long: 'מעל שיאים ומתחת לשפלים בולטים מצטברות פקודות סטופ של סוחרים. המחיר נוטה להגיע לשם ״לקחת״ אותן לפני שהוא מתהפך.' },
  { term: 'Sweep', aka: ['סוויפ', 'לקיחת נזילות'], short: 'המחיר חוצה שיא/שפל לרגע וחוזר מיד.', long: 'פריצת שווא: פתיל שחוצה רמה בולטת, מפעיל את הסטופים שמאחוריה, והנר נסגר בחזרה. הרבה שיטות מחכות לזה לפני כניסה.' },
  { term: 'BOS', aka: ['שבירת מבנה'], short: 'המחיר שובר שיא/שפל בכיוון המגמה — המגמה ממשיכה.', long: 'Break of Structure. סגירה מעל השיא האחרון במגמה עולה (או מתחת לשפל במגמה יורדת). מאשר שהמגמה עדיין חיה.' },
  { term: 'CHoCH', aka: ['שינוי אופי'], short: 'שבירה נגד המגמה — סימן ראשון להיפוך.', long: 'Change of Character. המחיר שובר לראשונה רמה נגד המגמה הקיימת. רמז שהכיוון מתחלף.' },
  { term: 'FVG', aka: ['Fair Value Gap', 'פער'], short: 'פער שנשאר בגרף אחרי תנועה חדה.', long: 'אזור שהמחיר עבר בו מהר מדי, בלי מסחר מאוזן. המחיר נוטה לחזור ״למלא״ אותו, ושם מחפשים כניסה.' },
  { term: 'Order Block', aka: ['OB', 'אורדר בלוק'], short: 'הנר האחרון לפני תנועה חזקה — אזור של שחקנים גדולים.', long: 'האזור שממנו יצאה התנועה ששברה מבנה. כשהמחיר חוזר אליו, לעיתים קרובות הוא מגיב ממנו שוב.' },
  { term: 'VWAP', short: 'המחיר הממוצע של היום, משוקלל לפי נפח.', long: 'קו שמראה את המחיר הממוצע שבו נסחר הנכס היום. מעליו — הקונים שולטים; מתחתיו — המוכרים.' },
  { term: 'EMA', aka: ['ממוצע נע'], short: 'קו שמחליק את המחיר ומראה כיוון.', long: 'ממוצע נע שנותן משקל גדול יותר למחירים האחרונים. EMA 9 מהיר, EMA 21 איטי; כשהמהיר מעל האיטי — המומנטום חיובי.' },
  { term: 'RSI', short: 'מד עוצמה מ-0 עד 100.', long: 'מעל 70 — המחיר עלה חזק ואולי ״מתוח״; מתחת ל-30 — ירד חזק. סטייה (Divergence) בין RSI למחיר מרמזת על היפוך.' },
  { term: 'MACD', short: 'מד מומנטום שמבוסס על שני ממוצעים נעים.', long: 'כשקו ה-MACD חוצה מעל קו האות — המומנטום הופך חיובי, ולהפך.' },
  { term: 'Bollinger', aka: ['בולינגר'], short: 'רצועות שמראות מתי המחיר רחוק מהממוצע.', long: 'שתי רצועות סביב ממוצע נע. מחיר שיוצא מהרצועה וחוזר פנימה נוטה לחזור לכיוון הממוצע.' },
  { term: 'ATR', short: 'כמה המחיר זז בממוצע בכל נר.', long: 'מד תנודתיות. משמש לבדוק שהסטופ לא קרוב מדי (ייפגע מרעש) ולא רחוק מדי.' },
  { term: 'ORB', aka: ['Opening Range'], short: 'הטווח של הדקות הראשונות במסחר.', long: 'הגבוה והנמוך של 15 הדקות הראשונות (9:30–9:45 ניו יורק). פריצה שלו נותנת לעיתים את כיוון היום.' },
  { term: 'גאפ', aka: ['Gap'], short: 'פער בין סגירת אתמול לפתיחת היום.', long: 'כשהמחיר נפתח גבוה או נמוך משמעותית מסגירת אתמול, בדרך כלל בגלל חדשות.' },
  { term: 'פרימרקט', aka: ['Pre-market'], short: 'מסחר לפני פתיחת הבורסה הרשמית.', long: 'המסחר בין 4:00 ל-9:30 שעון ניו יורק. נפח נמוך, תנועות חדות.' },
  { term: 'פוזיציה', aka: ['Position'], short: 'העסקה הפתוחה שלך וגודלה.', long: 'כמה מניות או חוזים מחזיקים. גודל הפוזיציה נקבע לפי כמה מוכנים להפסיד אם הסטופ נפגע.' },
  { term: 'דירוג', aka: ['Grade'], short: 'A, B או C — כמה חיזוקים יש לסטאפ.', long: 'A = כל תנאי החיזוק מתקיימים, C = רק תנאי החובה. דירוג גבוה אינו ערובה להצלחה.' },
]

export type Level = 'קל' | 'בינוני' | 'מתקדם'
export const PLAIN: Record<string, { tagline: string; level: Level; icon: string }> = {
  tjr: { tagline: 'מחכים שהשוק ״יפיל״ סוחרים, יתהפך, ואז נכנסים בחזרה לפער.', level: 'מתקדם', icon: '◈' },
  obfvg: { tagline: 'כניסה באזור שממנו יצאה תנועה חזקה.', level: 'מתקדם', icon: '▣' },
  silverbullet: { tagline: 'חלון של שעה (10:00–11:00 ניו יורק) עם כניסה לפער.', level: 'מתקדם', icon: '✦' },
  po3: { tagline: 'דשדוש, פריצת שווא, ואז התנועה האמיתית.', level: 'מתקדם', icon: '△' },
  ote: { tagline: 'כניסה בתיקון עמוק (62%–79%) בתוך מגמה.', level: 'בינוני', icon: '◔' },
  orb: { tagline: 'פריצה של טווח 15 הדקות הראשונות של היום.', level: 'קל', icon: '⇅' },
  breakretest: { tagline: 'רמה נשברת, המחיר חוזר לבדוק אותה, וממשיך.', level: 'קל', icon: '↺' },
  gap: { tagline: 'מה עושים כשהשוק נפתח בקפיצה.', level: 'בינוני', icon: '⇪' },
  ema: { tagline: 'קונים ירידה קטנה בתוך מגמה עולה.', level: 'קל', icon: '∿' },
  vwap: { tagline: 'קפיצה מהמחיר הממוצע של היום.', level: 'קל', icon: '≋' },
  macd: { tagline: 'חציית קווי מומנטום.', level: 'קל', icon: '⨯' },
  rsidiv: { tagline: 'המחיר ממשיך אבל הכוח נחלש — רמז להיפוך.', level: 'בינוני', icon: '⤭' },
  bollinger: { tagline: 'המחיר התרחק מדי וחוזר לממוצע.', level: 'בינוני', icon: '◠' },
  supplydemand: { tagline: 'חזרה ראשונה לאזור שבו קונים/מוכרים גדולים פעלו.', level: 'בינוני', icon: '▤' },
  candles: { tagline: 'צורות נרות שמרמזות על היפוך ברמה חשובה.', level: 'קל', icon: '▮' },
  doubletop: { tagline: 'שני שיאים (או שפלים) באותו גובה — המחיר לא מצליח לעבור.', level: 'קל', icon: 'M' },
  hns: { tagline: 'שלושה שיאים, האמצעי הגבוה — תבנית היפוך קלאסית.', level: 'בינוני', icon: '⩙' },
  turtle: { tagline: 'שבירת שווא של שפל — ואז היפוך חד.', level: 'מתקדם', icon: '' },
  flag: { tagline: 'תנועה חדה, מנוחה קצרה, והמשך.', level: 'קל', icon: '' },
  squeeze: { tagline: 'שוק שקט מדי שמתפרץ לכיוון אחד.', level: 'בינוני', icon: '' },
  donchian: { tagline: 'קונים שיא חדש של 20 נרות, עם המגמה.', level: 'קל', icon: '' },
  pdh: { tagline: 'פריצה של השיא או השפל של אתמול.', level: 'קל', icon: '' },
  supertrend: { tagline: 'קו אחד שאומר: מגמה עולה או יורדת.', level: 'קל', icon: '' },
  ichimoku: { tagline: 'ענן יפני שמראה מגמה ושני קווים שנותנים איתות.', level: 'מתקדם', icon: '' },
  rsi2: { tagline: 'קונים פאניקה קצרה בתוך מגמה עולה ארוכה.', level: 'בינוני', icon: '' },
}

const ESC = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const KEYS: { key: string; term: Term }[] = []
GLOSSARY.forEach((t) => [t.term, ...(t.aka ?? [])].forEach((key) => KEYS.push({ key, term: t })))
KEYS.sort((a, b) => b.key.length - a.key.length)
const BY_KEY = new Map(KEYS.map((k) => [k.key.toLowerCase(), k.term]))
// Hebrew prefixes (ה/ב/ל/ו/מ/ש/כ) may be glued to a term, so only the end of the word is anchored.
const RE = new RegExp(`(${KEYS.map((k) => ESC(k.key)).join('|')})(?![A-Za-z\\u0590-\\u05FF])`, 'gi')

/** Split text into plain pieces and glossary terms, so terms can be rendered with an explanation. */
export function splitTerms(text: string): (string | { text: string; term: Term })[] {
  const out: (string | { text: string; term: Term })[] = []
  let last = 0
  const seen = new Set<string>()
  text.replace(RE, (m, _g, at: number) => {
    const term = BY_KEY.get(m.toLowerCase())
    // Latin terms must start on a word boundary ("OB" inside "GLOBAL" is not a term).
    const prev = text[at - 1] ?? ' '
    const heb = /[֐-׿]/
    // A Hebrew term may carry one glued prefix letter, but must not be the tail of another word.
    const gluedOk = !heb.test(prev) || ('הבלומשכ'.includes(prev) && !heb.test(text[at - 2] ?? ' '))
    if (!term || seen.has(term.term) || (/[A-Za-z]/.test(m[0]) && /[A-Za-z]/.test(prev)) || (heb.test(m[0]) && !gluedOk)) return m
    seen.add(term.term)
    if (at > last) out.push(text.slice(last, at))
    out.push({ text: m, term })
    last = at + m.length
    return m
  })
  if (last < text.length) out.push(text.slice(last))
  return out
}
