// Private usage page: /stats?key=<ADMIN_KEY>

const ilDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(d);
const daysAgo = n => ilDay(new Date(Date.now() - n * 864e5));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('he-IL');
const when = ms => ms ? new Date(ms).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const TOPIC = { a11y: 'נגישות', wrong: 'פרט במשחק לא נכון', team: 'לא מוצאים קבוצה', push: 'התראות', cal: 'יומן', idea: 'רעיון', other: 'אחר' };

const DIAG = { os: 'מערכת', browser: 'דפדפן', home: 'מסך הבית', push: 'התראות', cal: 'יומן', teams: 'קבוצות' };

const ACTIONS = {
  open: 'פתחו את האפליקציה', new: 'מכשירים חדשים', follow: 'הוסיפו או הסירו קבוצה', standalone: 'פתחו מהמסך הבית',
  push_on: 'הפעילו התראות', push_off: 'כיבו התראות', nav: 'לחצו ניווט', calendar: 'הוסיפו משחק ליומן', cal_sub: 'חיברו יומן מתעדכן',
  cal_fetch: 'יומן מתעדכן נקרא', feedback: 'שלחו הודעה מ"עזרה" או רעיון', share_team: 'שיתפו קישור לקבוצה', invite_open: 'נכנסו מקישור של קבוצה', invite_follow: 'הצטרפו לקבוצה מקישור', invite_skip: 'נכנסו מקישור ולא הצטרפו', onboard_skip: 'דילגו על המדריך', install: 'התקינו (אנדרואיד)', share_game: 'שיתפו משחק', share_app: 'שיתפו את האפליקציה', share_app_wa: 'שיתפו את האפליקציה בוואטסאפ', share_app_fb: 'שיתפו את האפליקציה בפייסבוק', share_app_tg: 'שיתפו את האפליקציה בטלגרם', share_app_native: 'שיתפו את האפליקציה (תפריט השיתוף)', share_app_copy: 'העתיקו קישור לאפליקציה', share_team_native: 'שיתפו קבוצה (תפריט השיתוף)', season: 'פתחו את כל משחקי העונה', social: 'לחצו על רשת חברתית', prefs: 'שינו הגדרות התראות', nick: 'נתנו כינוי לקבוצה', remove_team: 'הסירו קבוצה מהתפריט', details: 'פתחו פירוט מול היריבה', gmaps: 'לחצו Google Maps', wrong_open: 'לחצו "משהו לא נכון?"', forget: 'מחקו את המידע שלהם', diag_fix: 'לחצו על תיקון באבחון', invite_close: 'סגרו את "הזמינו הורים"', howto_open: 'פתחו את מדריך ההוספה למסך הבית', install_copy: 'העתיקו קישור כדי לעבור לספארי', install_send: 'שלחו לעצמם קישור מהמחשב', installed_open: 'פתחו לראשונה מהמסך הבית', howto_auto: 'קיבלו את מדריך ההתקנה אחרי בחירת קבוצה (אייפון)', pushask_show: 'קיבלו "איך לקבל עדכונים?" אחרי בחירת קבוצה', pushask_no: 'דחו את ההצעה להפעיל התראות', edit_open: 'פתחו עריכת קבוצות', invite_dismiss: 'סגרו את חלון ההזמנה בלחיצה מחוץ לו', practice_add: 'הוסיפו אימון קבוע', practice_top: 'לחצו "+ אימון" למעלה', promo_show: 'ראו את החלון "חדש: תזכורת לאימונים"', promo_go: 'לחצו "להוספת אימון" בחלון החדש', promo_no: 'סגרו את חלון החדש', demo_play: 'פתחו את סרטון ההדגמה', practice_skip: 'ביטלו אימון לתאריך אחד', practice_one: 'שינו אימון בודד (מועד או מקום)', restore: 'אפליקציה במסך הבית קיבלה את ההגדרות מספארי', clash_seen: 'ראו אזהרה "באותה שעה"', report: 'דיווחו "איך נגמר?"', report_ok: 'אישרו "נכון" לתוצאה שהורה אחר דיווח', rep_ask: 'פתחו "נכון?" או "דיווחים שונים"', ks_invite: 'הזמינו הורים מטבלת קט-סל', story_open: 'פתחו "שיתוף לסטורי"', new2_seen: 'ראו את "חדש בטיפ-אוף" (סטורי ונקודות)', new2_ok: 'סגרו את "חדש בטיפ-אוף"', new2_pl: 'לחצו "+ להוסיף את השחקן שלי" בחלון החדש', story_season: 'שיתפו את כרטיס העונה של הילד', pl_setup_open: 'פתחו "השחקן שלי"', pl_setup: 'הוסיפו את השחקן שלהם', pl_edit: 'ערכו את פרטי השחקן', pl_game: 'הזינו נקודות של הילד במשחק', pl_remove: 'מחקו את נתוני השחקן', rep_info: 'לחצו על תווית "דיווח הורה"', story_line: 'בחרו משפט מוכן לסטורי', story_orange: 'שיתפו כרטיס סטורי כתום', story_dark: 'שיתפו כרטיס סטורי כהה', ks_miss: 'פתחו "חסרות תוצאות" בטבלת קט-סל', team_link: 'נכנסו מקישור לעמוד של קבוצה', team_share: 'שיתפו עמוד של קבוצה', team_follow: 'הוסיפו קבוצה מהעמוד שלה ("זו הקבוצה של הילד שלי")', opp_hop: 'עברו מעמוד קבוצה לקבוצה אחרת', slow_open5: 'פתיחה איטית (5–15 שניות)', slow_open15: 'פתיחה איטית מאוד (מעל 15 שניות)', stale_open: 'נפתחה מהלו״ז השמור (אינטרנט איטי)', stale_reload: 'התרעננה לבד כשהגיע לו״ז עדכני', ks_pop: 'ראו את החלון "חדש: התוצאות בקט-סל"', rep_prompt: 'קפץ להם חלון "איך נגמר?" (קט-סל)', rep_card_no: 'סגרו כרטיס "הורה דיווח"', ks_new_go: 'לחצו "לדווח על המשחק האחרון" (קט-סל)', ks_new_no: 'סגרו את חלון "חדש: התוצאות בקט-סל"', practice: 'שמרו שינוי באימונים', opp_open: 'פתחו את הלוז של היריבה', grow_chg_seen: 'ראו "המשחק זז. ההורים בקבוצה יודעים?"', grow_chg_wa: 'שלחו בוואטסאפ אחרי משחק שזז', grow_chg_no: 'סגרו את בקשת השיתוף (משחק שזז)', grow_prac_seen: 'ראו "שלחו את האימונים להורים"', grow_prac_wa: 'שלחו את האימונים בוואטסאפ', grow_prac_no: 'סגרו את בקשת השיתוף (אימונים)', opp_all: 'פתחו את כל המשחקים של היריבה', tp_add: 'הוסיפו את לוז האימונים של הקבוצה', tp_update: 'עדכנו מהקבוצה', tp_no: 'דחו לוז או עדכון מהקבוצה', welcome_go: 'לחצו "בחירת קבוצה" בחלון הפתיחה', find_view: 'הגיעו למסך מציאת קבוצה (בלי קבוצה)', find_search: 'חיפשו קבוצה בשם', find_age: 'בחרו גיל במציאת קבוצה', find_league: 'בחרו ליגה במציאת קבוצה', saved_open: 'נפתחה מיד מהעותק בטלפון (ובדקה ברקע אם יש עדכון)', theme_auto: 'בחרו תצוגה לפי הטלפון', theme_light: 'בחרו תצוגה בהירה', theme_dark: 'בחרו תצוגה כהה', ng_upd_seen: 'הצעה "שלא תפספסו שינוי" (יומן/התראות): ראו', ng_upd_go: 'הצעה "שלא תפספסו שינוי" (יומן/התראות): לחצו', ng_upd_no: 'הצעה "שלא תפספסו שינוי" (יומן/התראות): לא עכשיו', ng_home_seen: 'הצעה "פתיחה בלחיצה אחת" (מסך הבית): ראו', ng_home_go: 'הצעה "פתיחה בלחיצה אחת" (מסך הבית): לחצו', ng_home_no: 'הצעה "פתיחה בלחיצה אחת" (מסך הבית): לא עכשיו', ng_inv_seen: 'הצעה "ההורים בקבוצה יודעים?": ראו', ng_inv_go: 'הצעה "ההורים בקבוצה יודעים?": לחצו', ng_inv_no: 'הצעה "ההורים בקבוצה יודעים?": לא עכשיו', ng_pl_seen: 'הצעה "השחקן שלי": ראו', ng_pl_go: 'הצעה "השחקן שלי": לחצו', ng_pl_no: 'הצעה "השחקן שלי": לא עכשיו', ng_prac_seen: 'הצעה "גם האימונים בלוח?": ראו', ng_prac_go: 'הצעה "גם האימונים בלוח?": לחצו', ng_prac_no: 'הצעה "גם האימונים בלוח?": לא עכשיו', ng_smart_search: 'חיפשו במשפט ("הבת שלי בכיתה ה׳ בטבעון")', smart_pick: 'בחרו קבוצה אחרי חיפוש במשפט', added_cal: 'חיברו יומן מיד אחרי "עקבו"', moved_ask_seen: 'משחק זז: ראו הצעה לעדכונים', moved_ask_push: 'משחק זז: הפעילו התראות מההצעה', moved_ask_cal: 'משחק זז: חיברו יומן מההצעה', moved_ask_no: 'משחק זז: לא עכשיו', hero_waze: 'כרטיס המשחק: Waze', hero_gmaps: 'כרטיס המשחק: גוגל מפות', hero_cal: 'כרטיס המשחק: ליומן (חיבור)', hero_share: 'כרטיס המשחק: שיתוף', upd_cal: 'מההצעה: חיברו יומן', ng_inv_wa: 'מההצעה: שלחו לקבוצה בוואטסאפ', upd_cal: 'בחרו "ליומן של הטלפון" אחרי בחירת קבוצה', upd_push: 'בחרו "התראות לטלפון" (אנדרואיד)', upd_push_ios: 'בחרו "התראות לטלפון" (אייפון, למדריך מסך הבית)', report_fix: 'תיקנו תוצאה שדיווחו', pl_kid2: 'הוסיפו ילד נוסף באותה קבוצה', home_seen_ios: 'ראו כרטיס "הוספה למסך הבית" (אייפון, ספארי)', home_seen_ios26: 'ראו כרטיס "הוספה למסך הבית" (אייפון, ספארי 26)', home_seen_iosother: 'ראו כרטיס "הוספה למסך הבית" (אייפון, לא ספארי)', home_seen_androidprompt: 'ראו כרטיס "הוספה למסך הבית" (אנדרואיד, התקנה בלחיצה)', home_seen_android: 'ראו כרטיס "הוספה למסך הבית" (אנדרואיד)', home_seen_samsung: 'ראו כרטיס "הוספה למסך הבית" (סמסונג)', home_how: 'לחצו "הראו לי איך" בכרטיס מסך הבית', home_install: 'לחצו "התקנה" בכרטיס מסך הבית', home_x: 'סגרו את כרטיס מסך הבית', round_share: 'לחצו "שתפו בקבוצת ההורים" (סיכום מחזור)', round_share_img: 'שיתפו סיכום מחזור כתמונה', round_share_wa: 'שיתפו סיכום מחזור בוואטסאפ (בלי תמונה)', live_send: 'שלחו עדכון LIVE מהאולם', live_final: 'שלחו תוצאת סיום מהאולם', live_open: 'פתחו את "עדכון מהאולם"', hero_cafe: 'לחצו "קפה ליד האולם" (המשחק הבא)', today_cafe: 'לחצו "קפה" (המשחקים של היום)', today_waze: 'לחצו Waze (המשחקים של היום)', today_gmaps: 'לחצו מפות (המשחקים של היום)', push_open_live: 'לחצו על התראה: LIVE מהאולם', pick_tap: 'לחצו על קבוצה כדי לבחור אותה', club_chip: 'לחצו על מועדון נפוץ במציאת קבוצה', pick_share_seen: 'ראו "שליחה לקבוצת ההורים" אחרי בחירת קבוצה', share_pick: 'שלחו לקבוצת ההורים בוואטסאפ (אחרי בחירה)', share_pick_copy: 'העתיקו קישור לקבוצה (אחרי בחירה)', ad_land: 'ראו את מסך הפתיחה למודעה', story_open_next: 'פתחו "המשחק הבא לסטורי"', story_kind_game: 'סטורי: עברו לכרטיס התוצאה', story_kind_next: 'סטורי: עברו לכרטיס המשחק הבא', story_kind_table: 'סטורי: עברו לכרטיס הטבלה', story_kind_season: 'סטורי: עברו לכרטיס העונה', story_by_kid: 'סטורי: שחקן/ית שיתף', story_by_parent: 'סטורי: הורה שיתף', story_share_game: 'שיתפו סטורי: תוצאה', story_share_next: 'שיתפו סטורי: המשחק הבא', story_share_table: 'שיתפו סטורי: הטבלה', story_share_season: 'שיתפו סטורי: העונה', pimg_card_seen: 'ראו את הכרטיס "חדש: אימונים מתמונה"', pimg_card_try: 'לחצו "לנסות" בכרטיס אימונים מתמונה', pimg_card_x: 'סגרו את הכרטיס אימונים מתמונה', pimg_open: 'פתחו "אימונים מתמונה או הודעה"', pimg_read: 'שלחו לו״ז לקריאה', pimg_ok: 'הלו״ז נקרא', pimg_fail: 'הלו״ז לא נקרא', pimg_add: 'הוסיפו אימונים מהלו״ז', pimg_report: 'דיווחו שהלו״ז לא נקרא נכון', meet_seen: 'ראו "נפגשים ב-" בכרטיס משחק', prac_edit_next: 'לחצו "שינוי" ליד האימון הבא', leave_seen: 'ראו "לצאת עד" בכרטיס המשחק', leave_ask: 'פתחו את בחירת העיר (מתי לצאת)', leave_set: 'בחרו עיר (מתי לצאת)', ride_ask: 'לחצו "הסעה? לשאול בקבוצת ההורים"', pa_seen_on: 'ראו את חלון ההתראות בכניסה (אפשר להפעיל)', pa_seen_ios: 'ראו את חלון היומן בכניסה (אייפון)', pa_on: 'לחצו "הפעלה" בחלון ההתראות', pa_ios: 'לחצו "איך מוסיפים" בחלון ההתראות', pa_cal: 'לחצו "הוספה ליומן" בחלון בכניסה (אייפון)', pa_x: 'לחצו "לא עכשיו" בחלון ההתראות', pick_push: 'לחצו "התראות" בכרטיס אחרי בחירה (אנדרואיד)', pick_push_ios: 'לחצו "התראות" בכרטיס אחרי בחירה (אייפון, למדריך מסך הבית)', inapp_seen: 'ראו "פתחו בכרום/ספארי" (בתוך אינסטגרם/פייסבוק)', inapp_chrome: 'לחצו "פתיחה בכרום"', inapp_copy: 'העתיקו קישור לספארי (מתוך אינסטגרם/פייסבוק)', inapp_x: 'סגרו את "פתחו בכרום/ספארי"', push_open_change: 'לחצו על התראה: שינוי במשחק', push_open_result: 'לחצו על התראה: תוצאה', push_open_eve: 'לחצו על התראה: תזכורת ערב', push_open_practice: 'לחצו על התראה: תזכורת אימון', push_open_report: 'לחצו על התראה: תוצאה מדיווח הורה', push_open_ks_ask: 'לחצו על התראה: "איך נגמר?" (קט-סל)', push_open_ks_new: 'לחצו על התראה: הודעה חד־פעמית', push_open_test: 'לחצו על התראת בדיקה',
};

// One club often appears under several names ("הפועל מרנין טבעון", "הפועל קרית טבעון", "הפועל ק.טבעון מרנין").
// Names that share a distinctive word are counted together, under the most followed name.
const STOP = new Set(['הפועל', 'מכבי', 'אליצור', 'ביתר', 'בני', 'עירוני', 'אסא', 'אס', 'מועדון', 'כדורסל', 'בנות', 'צעירים', 'קרית', 'רמת', 'תל', 'גבעת', 'כפר', 'נווה', 'עין', 'בית', 'אבן', 'מתנס', 'עלה', 'אור', 'גני', 'ראש', 'מעלה', 'נוער', 'ילדים', 'א', 'ב', 'ג']);
const clubWords = n => n.replace(/["״׳'`]/g, '').replace(/\./g, ' ').replace(/[-/–]/g, ' ').split(/\s+/).map(w => w === 'ק' ? 'קרית' : w)
  .filter(w => w.length >= 3 && !STOP.has(w));
export function groupClubs(names) {
  const list = [...names], parent = list.map((_, i) => i);
  const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
  const byWord = new Map();
  // same organisation (first word) and a shared distinctive word
  const org = n => n.replace(/["״׳'`.]/g, '').split(/\s+/)[0];
  list.forEach(([n], i) => { for (const w0 of clubWords(n)) { const w = org(n) + '|' + w0; if (byWord.has(w)) parent[find(i)] = find(byWord.get(w)); else byWord.set(w, i); } });
  const groups = new Map();
  list.forEach(([n, c], i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push([n, c]); });
  const out = new Map();
  for (const g of groups.values()) {
    g.sort((a, b) => b[1] - a[1]);
    const total = g.reduce((s, x) => s + x[1], 0);
    out.set(g[0][0] + (g.length > 1 ? ` (+${g.length - 1} ${g.length === 2 ? 'שם נוסף' : 'שמות נוספים'})` : ''), total);
  }
  return out;
}

const addD = (s, n) => new Date(Date.parse(s + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weekOf = s => addD(s, -new Date(Date.parse(s + 'T12:00:00Z')).getUTCDay()); // Sunday
const dmy = s => `${+s.slice(8)}.${+s.slice(5, 7)}`;
const share = (a, b) => b ? Math.round(a / b * 100) : null;

const KS_AGES = new Set(['ks-a', 'ks-b', 'gks-a', 'gks-b']);
/** קט-סל: are parents reporting? Played games without an official score, how many got a report, how many confirmed, disputes,
 *  how long until the first report, and the same per league. */
export async function ksStats(DB, pack, now = new Date()) {
  if (!pack) return null;
  const P = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(p => [p.type, p.value]));
  const nowKey = P.year.slice(2) + P.month + P.day + P.hour + P.minute;
  const off = Date.UTC(+P.year, +P.month - 1, +P.day, +P.hour, +P.minute) - Math.floor(now.getTime() / 6e4) * 6e4;
  const startMs = d => Date.UTC(2000 + +d.slice(0, 2), +d.slice(2, 4) - 1, +d.slice(4, 6), +d.slice(6, 8), +d.slice(8, 10)) - off;
  const games = pack.g.filter(r => KS_AGES.has(pack.lg[r[2]][2]) && r[6] == null && r[1] <= nowKey);
  const keys = [...new Set(pack.tm.filter(t => KS_AGES.has(pack.lg[t[1]][2])).map(t => pack.lg[t[1]][1] + '|' + t[0]))];
  const groups = new Map();
  for (let i = 0; i < games.length; i += 90) {
    const ids = games.slice(i, i + 90).map(r => r[0]);
    const { results } = await DB.prepare(`SELECT game, hs, aws, COUNT(*) n, MIN(ts) t FROM reports WHERE game IN (${ids.map(() => '?').join(',')}) GROUP BY game, hs, aws ORDER BY n DESC`).bind(...ids).all();
    for (const r of results) { if (!groups.has(r.game)) groups.set(r.game, []); groups.get(r.game).push(r); }
  }
  let followers = 0;
  for (let i = 0; i < keys.length; i += 90) {
    const part = keys.slice(i, i + 90);
    const r = await DB.prepare(`SELECT COUNT(DISTINCT device) c FROM follows WHERE team IN (${part.map(() => '?').join(',')})`).bind(...part).first();
    followers += r?.c || 0; // a parent following teams in two chunks counts twice; rare
  }
  const out = { list: [], played: games.length, reported: 0, confirmed: 0, disputes: 0, followers, mins: [], leagues: new Map() };
  for (const r of games) {
    const L = pack.lg[r[2]], k = L[0]; const lg = out.leagues.get(k) || { name: L[0], played: 0, reported: 0, confirmed: 0 }; lg.played++;
    const gs = groups.get(r[0]);
    if (gs) {
      const tie = !!(gs[1] && gs[1].n === gs[0].n);
      out.list.push({ d: r[1], league: L[0], home: pack.tm[r[3]][0], away: pack.tm[r[4]][0], scores: (tie ? gs.slice(0, 2) : gs.slice(0, 1)).map(x => [x.hs, x.aws]),
        status: tie ? 'מחלוקת' : gs[0].n >= 2 ? 'אושר' : 'דיווח הורה', n: gs.reduce((a, x) => a + x.n, 0), first: Math.min(...gs.map(x => x.t)) });
      out.reported++; lg.reported++;
      if (gs[1] && gs[1].n === gs[0].n) out.disputes++; else if (gs[0].n >= 2) { out.confirmed++; lg.confirmed++; }
      out.mins.push((Math.min(...gs.map(x => x.t)) - startMs(r[1])) / 6e4);
    }
    out.leagues.set(k, lg);
  }
  // other ages (the association publishes scores): how much parents report anyway, last 30 days
  const lgOf = new Map(pack.g.map(r => [r[0], r[2]]));
  const { results: recent } = await DB.prepare('SELECT game, COUNT(*) n FROM reports WHERE ts > ? GROUP BY game').bind(now.getTime() - 30 * 864e5).all();
  out.other = { games: 0, reports: 0 };
  for (const r of recent) { const lg = lgOf.get(r.game); if (lg == null || KS_AGES.has(pack.lg[lg][2])) continue; out.other.games++; out.other.reports += r.n; }
  out.list.sort((a, b) => b.first - a.first);
  out.mins.sort((a, b) => a - b);
  out.median = out.mins.length ? Math.round(out.mins[Math.floor(out.mins.length / 2)]) : null;
  return out;
}
/** A parent's contact as a link: e-mail opens a reply with a subject, a phone opens WhatsApp. */
function contactLink(c) {
  const t = String(c).trim(), em = t.match(/[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}/i), digits = t.replace(/[^\d+]/g, '');
  if (em) return `<a dir="ltr" href="mailto:${encodeURIComponent(em[0])}?subject=${encodeURIComponent('טיפ-אוף: לגבי מה שכתבת')}">${esc(t)}</a>`;
  if (/^(\+?972|0)5\d{8}$/.test(digits)) return `<a dir="ltr" href="https://wa.me/972${digits.replace(/^(\+?972|0)/, '')}">${esc(t)}</a>`;
  return `<b dir="ltr">${esc(t)}</b>`;
}
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
const dm2 = d => `${+d.slice(4, 6)}.${+d.slice(2, 4)}`;
const atIL = ms => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
function ksList(rows) {
  return `<div style="overflow-x:auto"><table><thead><tr><th>משחק</th><th>ליגה</th><th>קבוצות ותוצאה</th><th>מצב</th><th>הורים</th><th>דיווח ראשון</th></tr></thead><tbody>${rows.map(r => `<tr>
<td>${dm2(r.d)}</td><td>${esc(r.league)}</td><td>${esc(r.home)} <b dir="ltr">${r.scores.map(([h, a]) => `${a}–${h}`).join(' / ')}</b> ${esc(r.away)}</td>
<td>${r.status}</td><td>${r.n}</td><td>${atIL(r.first)}</td></tr>`).join('')}</tbody></table></div>`;
}
const dur = m => m == null ? '—' : m < 120 ? `${m} דק׳` : m < 48 * 60 ? `${Math.round(m / 60)} שעות` : `${Math.round(m / 1440)} ימים`;

/* features: label, event types (a device counts if it did any of them) */
const FEATURES = [
  ['ניווט לאולם (Waze / מפות)', ['nav', 'gmaps', 'hero_waze', 'hero_gmaps', 'today_waze', 'today_gmaps']],
  ['שליחה לקבוצת ההורים (כל סוגי השיתוף)', ['share_team', 'share_team_native', 'ng_inv_wa', 'grow_chg_wa', 'share_game', 'hero_share', 'grow_prac_wa', 'team_share', 'round_share', 'share_pick', 'share_pick_copy', 'share_app', 'share_app_wa', 'share_app_native', 'share_app_copy']],
  ['אימונים', ['practice_add', 'practice', 'tp_add']],
  ['אימונים מתמונה', ['pimg_add']],
  ['מתי לצאת', ['leave_set']],
  ['הסעה: לשאול בקבוצה', ['ride_ask']],
  ['שיתפו סטורי', ['story_orange', 'story_dark', 'story_season']],
  ['דיווח תוצאות (קט-סל)', ['report', 'report_ok']],
  ['השחקן שלי', ['pl_setup']],
  ['עדכון LIVE מהאולם', ['live_send', 'live_final']],
  ['אני באולם (תזכורת למדווח)', ['reporter_on']],
  ['שאלו בקבוצת ההורים איך נגמר', ['rep_ask_share']],
  ['הלו״ז של היריבה', ['opp_open']],
  ['קפה ליד האולם', ['hero_cafe', 'today_cafe']],
];
/* where new phones came from: the first-visit source, grouped */
const SRC_GROUP = s => s.startsWith('sh_') ? (s === 'sh_inapp' ? 'אינסטגרם / פייסבוק' : 'קישור מהורה') : ({ ig: 'אינסטגרם / פייסבוק', fb: 'אינסטגרם / פייסבוק', google: 'גוגל', web: 'אתר אחר', none: 'בלי מקור ידוע (קישור שהועתק, הקלדה)' }[s] || 'אחר');
const PUSH_KIND = { change: 'שינוי במשחק', result: 'תוצאה', eve: 'תזכורת ערב', practice: 'תזכורת אימון', report: 'תוצאה מדיווח הורה', live: 'LIVE מהאולם', ks_ask: 'תזכורת לדווח (קט-סל)', rp_pre: 'אני באולם: לפני המשחק', rp_ask: 'אני באולם: איך נגמר', ks_new: 'הודעה: דיווח תוצאות בקט-סל', pimg_new: 'הודעה: אימונים מתמונה', test: 'בדיקה' };

export async function statsPage(env, pack) {
  const DB = env.DB;
  const today = ilDay(), d7 = daysAgo(6);
  const one = (sql, ...b) => DB.prepare(sql).bind(...b).first();
  const all = (sql, ...b) => DB.prepare(sql).bind(...b).all().then(r => r.results);
  const now = Date.now();

  const [dau, wau, tot, withTeam, actions, actions7, topTeams, pushes, changes, allFollows, fb, ever, firstDay, devRows, follNow, perDev, srcAdRows, calRecentRows, offRow] = await Promise.all([
    one("SELECT COUNT(DISTINCT device) c FROM activity WHERE day=? AND type='open'", today),
    one("SELECT COUNT(DISTINCT device) c FROM activity WHERE day>=? AND type='open'", d7),
    one("SELECT COUNT(*) c, SUM(push IS NOT NULL) push FROM devices"),
    one("SELECT COUNT(DISTINCT device) c FROM follows WHERE kind='full'"),
    all('SELECT type, COUNT(DISTINCT device) devices, SUM(n) times FROM activity GROUP BY type ORDER BY devices DESC'),
    all('SELECT type, COUNT(DISTINCT device) devices, SUM(n) times FROM activity WHERE day>=? GROUP BY type', d7),
    all("SELECT team, SUM(kind='full') c, SUM(kind='res') r FROM follows GROUP BY team ORDER BY c DESC, r DESC, team"),
    all('SELECT kind, SUM(sent) sent, SUM(failed) failed, MIN(day) since FROM pushlog GROUP BY kind ORDER BY sent DESC'),
    all('SELECT kind, COUNT(*) c FROM changes WHERE ts>? GROUP BY kind', now - 7 * 864e5),
    all("SELECT device, team, kind FROM follows"),
    all('SELECT rowid id, ts, topic, source, text, contact, teams, platform, diag, done FROM feedback ORDER BY ts DESC LIMIT 60'),
    one('SELECT COUNT(*) c FROM devices'),
    one('SELECT MIN(day) d FROM activity'),
    all('SELECT id, created, push IS NOT NULL p, platform, standalone FROM devices'),
    all("SELECT DISTINCT device FROM follows"),
    // one pass over all activity, per device (the page used to run a lookup per device, which overloaded the database)
    all(`SELECT device, MAX(type='follow') f, MAX(type='cal_fetch') c, MAX(type='pick_tap') pt,
      MAX(type='find_view') fv, MAX(type IN ('find_search','smart_search','club_chip','find_age')) fs, MAX(type='find_results') fr, MAX(type='find_card') fk, MAX(type='push_on') po,
      MAX(type IN ('pick_push','pick_push_ios','pick_push_inapp','pa_on','pa_ios','upd_push','upd_push_ios')) pi, MAX(type IN ('inapp_seen','inapp_sheet')) ia, MAX(type='inapp_sheet') ish, MAX(type IN ('inapp_copy','inapp_chrome')) ib,
      MAX(type IN ('added_cal','cal_sub','pa_cal','moved_cal','hero_cal','upd_cal','ng_upd_cal')) ca, MAX(type IN ('share_pick','share_pick_copy','share_team')) sp,
      MAX(type IN ('find_search','find_age','find_league','club_chip','pick_tap')) st,
      GROUP_CONCAT(CASE WHEN type='open' THEN day END) od FROM activity GROUP BY device`),
    all("SELECT DISTINCT device, type FROM activity WHERE (type >= 'src_' AND type < 'src`') OR (type >= 'ad_' AND type < 'ad`')"),
    all("SELECT DISTINCT device FROM activity WHERE type='cal_fetch' AND day>=?", daysAgo(13)),
    one("SELECT COUNT(DISTINCT device) c FROM activity WHERE type='push_off'"),
  ]);
  const A = (t, list = actions) => list.find(x => x.type === t) || {};
  const PD = new Map(perDev.map(r => [r.device, r]));
  const teamEver = new Set([...follNow.map(r => r.device), ...perDev.filter(r => r.f).map(r => r.device)]);
  const calEver = new Set(perDev.filter(r => r.c).map(r => r.device)), calNow = new Set(calRecentRows.map(r => r.device));
  const opens = new Map(perDev.filter(r => r.od).map(r => [r.device, new Set(r.od.split(','))]));

  // 2) week after week, from launch: new phones by the week they arrived
  const weeks = new Map();
  for (const d of devRows) {
    const f = ilDay(new Date(d.created)), w = weekOf(f);
    if (!weeks.has(w)) weeks.set(w, { n: 0, team: 0, meas: 0, back: 0, conn: 0 });
    const x = weeks.get(w); x.n++;
    if (teamEver.has(d.id)) { x.team++; if (d.p || calEver.has(d.id)) x.conn++; }
    if (addD(f, 7) <= today) { x.meas++; const end = addD(f, 7); if ([...(opens.get(d.id) || [])].some(o => o > f && o <= end)) x.back++; }
  }
  const weekRows = [...weeks].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([w, x]) => ({ w, ...x }));

  // 3) where new phones came from (measured from 25.11)
  const pushDev = new Set(devRows.filter(d => d.p).map(d => d.id));
  const agg = prefix => { const m = new Map();
    for (const r of srcAdRows) { if (!r.type.startsWith(prefix)) continue;
      const x = m.get(r.type) || { src: r.type, n: 0, team: 0, conn: 0, back: 0, started: 0, tapped: 0 }, d = PD.get(r.device) || {};
      x.n++; if (teamEver.has(r.device)) x.team++; if (pushDev.has(r.device) || d.c) x.conn++; if ((opens.get(r.device)?.size || 0) > 1) x.back++; if (d.st) x.started++; if (d.pt) x.tapped++;
      m.set(r.type, x); }
    return [...m.values()].sort((a, b) => b.n - a.n); };
  const srcRows = agg('src_'), adRows = agg('ad_');
  const groups = new Map();
  for (const r of srcRows) { const g = SRC_GROUP(r.src.slice(4)), x = groups.get(g) || { g, n: 0, team: 0, back: 0 }; x.n += r.n; x.team += r.team || 0; x.back += r.back || 0; groups.set(g, x); }
  const srcGroups = [...groups.values()].sort((a, b) => b.n - a.n), srcTotal = srcGroups.reduce((s, x) => s + x.n, 0);
  const ads = adRows.reduce((s, r) => ({ n: s.n + r.n, team: s.team + (r.team || 0), back: s.back + (r.back || 0) }), { n: 0, team: 0, back: 0 });
  const SRC = { sh_team: 'קישור לקבוצה', sh_chg: 'עדכון על משחק שזז', sh_game: 'פרטי משחק', sh_story: 'כרטיס סטורי', sh_prac: 'לוח האימונים', sh_page: 'עמוד של קבוצה', sh_app: 'קישור לאפליקציה', sh_old: 'קישור של הורה (ישן, בלי סוג)', sh_inapp: 'עברו מאינסטגרם/פייסבוק לדפדפן', sh_round: 'סיכום מחזור', sh_pick: 'שליחה לקבוצת ההורים אחרי בחירה', sh_ride: 'שאלה על הסעה', ig: 'אינסטגרם', fb: 'פייסבוק', google: 'גוגל', web: 'אתר אחר', none: 'ישיר' };

  // 4) connected to updates (of the phones that follow a team now)
  const follDevs = new Set(allFollows.filter(f => f.kind === 'full').map(f => f.device));
  const pushSet = pushDev;
  const cTeam = [...follDevs], cPush = cTeam.filter(d => pushSet.has(d)).length, cCal = cTeam.filter(d => calNow.has(d)).length, cAny = cTeam.filter(d => pushSet.has(d) || calNow.has(d)).length;

  // 5) features: since launch and in the last 7 days
  const feats = await Promise.all(FEATURES.map(([label, types]) => one(`SELECT COUNT(DISTINCT device) c, COUNT(DISTINCT CASE WHEN day>=? THEN device END) w, MIN(day) since FROM activity WHERE type IN (${types.map(() => '?').join(',')})`, d7, ...types).then(r => ({ label, ...r }))));

  // the same features, used on 2 days or more (a habit, not one look)
  const feats2 = await Promise.all(FEATURES.map(([, types]) => one(`SELECT COUNT(*) c FROM (SELECT device FROM activity WHERE type IN (${types.map(() => '?').join(',')}) GROUP BY device HAVING COUNT(DISTINCT day) >= 2)`, ...types).catch(() => ({ c: null }))));
  feats.forEach((f, i) => { f.c2 = feats2[i]?.c; });

  // folded details (unchanged sources)
  const sync = JSON.parse(await env.KV.get('sync:status') || 'null');
  const lastOk = JSON.parse(await env.KV.get('sync:last-ok') || 'null');
  const ageOfSlug = new Map((pack?.lg || []).map(l => [l[1], l[2]]));
  const ageName = new Map((pack?.ages || []).map(a => [a[0], a[1] + (a[2] === 'F' ? (a[3] ? ' (נשים)' : ' (בנות)') : '')]));
  const byAge = new Map(), names = new Map();
  for (const f of allFollows) {
    if (f.kind !== 'full') continue;
    const [slug, name] = f.team.split('|');
    const age = ageName.get(ageOfSlug.get(slug)) || 'לא ידוע';
    byAge.set(age, (byAge.get(age) || 0) + 1);
    names.set(name, (names.get(name) || 0) + 1);
  }
  const byClub = groupClubs(names);
  const leagueName = new Map((pack?.lg || []).map(l => [l[1], l[0]]));
  const preads = JSON.parse(await env.KV.get('preads').catch(() => null) || '[]').reverse();
  const errs = JSON.parse(await env.KV.get('errs').catch(() => null) || '[]').filter(e => e.ts > Date.now() - 7 * 864e5);
  const errGroups = (() => { const m = new Map(); for (const e of errs) { const k = e.m + '|' + e.at; const g = m.get(k) || { m: e.m, at: e.at, n: 0, tags: {} }; g.n++; g.tags[e.tag] = (g.tags[e.tag] || 0) + 1; m.set(k, g); } return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 12); })();
  const K = await ksStats(DB, pack).catch(() => null);
  const slow = await DB.prepare(`SELECT day, type, COUNT(DISTINCT device) d, SUM(n) n FROM activity WHERE type IN ('slow_open5','slow_open15','stale_open','stale_reload') AND day >= ? GROUP BY day, type ORDER BY day DESC`)
    .bind(daysAgo(13)).all().then(r => r.results).catch(() => []);

  // by character ("מי אתם?", from 29.12): the last character each phone chose, and how those phones use the app
  const pzRows = await DB.prepare("SELECT device, type, day, n FROM activity WHERE (type >= 'pz_' AND type < 'pz`') OR (type >= 'fa_' AND type < 'fa`') OR (type >= 'od_' AND type < 'od`') OR (type >= 'sv_' AND type < 'sv`')")
    .all().then(r => r.results).catch(() => []);
  const PZN = { l: 'ההורה שמסיע', f: 'האוהד/ת השרוף/ה', p: 'שחקנ/ית' };
  const OD = { od_morning: 'בוקר', od_noon: 'צהריים', od_evening: 'ערב', od_night: 'לילה' };
  const SV = { sv_my: 'המשחקים שלי', sv_team: 'עמוד קבוצה', sv_find: 'חיפוש קבוצה', sv_alerts: 'התראות ויומן', sv_help: 'עזרה', sv_season: 'עונה מלאה ותוצאות', sv_who: 'מי אתם?', sv_table: 'טבלת הליגה', sv_more: '"עוד על הקבוצה"', sv_results: 'תוצאות' };
  const pzOf = new Map(); let pzLater = 0, pzViewed = 0, pzFirst = null;
  for (const r of pzRows) {
    if (!r.type.startsWith('pz_')) continue;
    if (!pzFirst || r.day < pzFirst) pzFirst = r.day;
    if (r.type === 'pz_later') { pzLater++; continue; }
    if (r.type === 'pz_view') { pzViewed++; continue; }
    const m = r.type === 'pz_skip' ? 'l' : (r.type.match(/^pz_(?:a_|h_)?([lfp])$/) || [])[1];
    if (!m) continue;
    const cur = pzOf.get(r.device);
    if (!cur || r.day >= cur.day) pzOf.set(r.device, { p: m, day: r.day, skip: r.type === 'pz_skip' || (cur && cur.skip && r.day === cur.day) });
  }
  const pzAgg = new Map(Object.keys(PZN).map(k => [k, { k, name: PZN[k], n: 0, skip: 0, f: 0, back: 0, week: 0, weekN: 0, push: 0, ad: 0, par: 0, fa: new Map(), od: new Map(), sv: new Map(), ft: new Map() }]));
  const pzAd = new Set(srcAdRows.filter(r => r.type.startsWith('ad_')).map(r => r.device)), pzSrc = new Map();
  for (const r of srcAdRows) if (r.type.startsWith('src_')) pzSrc.set(r.device, r.type.slice(4));
  for (const [d, x] of pzOf) {
    const a = pzAgg.get(x.p), od = opens.get(d) || new Set(); a.n++; if (x.skip) a.skip++; if (follDevs.has(d)) a.f++; if (od.size >= 2) a.back++; if (pushDev.has(d)) a.push++;
    if (addD(x.day, 7) <= today) { a.weekN++; if ([...od].some(o => o >= addD(x.day, 7))) a.week++; }
    if (pzAd.has(d)) a.ad++; else if (SRC_GROUP(pzSrc.get(d) || 'none') === 'קישור מהורה') a.par++;
  }
  if (pzOf.size) {
    const ftTypes = [...new Set(FEATURES.flatMap(([, t]) => t))], label = new Map(FEATURES.flatMap(([l, t]) => t.map(x => [x, l])));
    const ftRows = await DB.prepare(`SELECT DISTINCT device, type FROM activity WHERE type IN (${ftTypes.map(() => '?').join(',')})`).bind(...ftTypes).all().then(r => r.results).catch(() => []);
    const seen = new Set();
    for (const r of ftRows) { const x = pzOf.get(r.device); if (!x) continue; const l = label.get(r.type), k = r.device + '|' + l; if (seen.has(k)) continue; seen.add(k); const a = pzAgg.get(x.p); a.ft.set(l, (a.ft.get(l) || 0) + 1); }
  }
  for (const r of pzRows) {
    const x = pzOf.get(r.device); if (!x) continue; const a = pzAgg.get(x.p);
    if (r.type.startsWith('fa_')) a.fa.set(r.type, (a.fa.get(r.type) || 0) + 1);
    else if (r.type.startsWith('od_')) a.od.set(r.type, (a.od.get(r.type) || 0) + (r.n || 1));
    else if (r.type.startsWith('sv_') && r.type !== 'sv_my' && r.type !== 'sv_who') a.sv.set(r.type, (a.sv.get(r.type) || 0) + (r.n || 1));
  }
  const topOf = (m, names) => { const e = [...m].sort((a, b) => b[1] - a[1])[0]; return e ? (names ? names[e[0]] || e[0] : e[0].slice(3)) : '—'; };
  const pzStat = [...pzAgg.values()].map(a => ({ ...a, faTop: topOf(a.fa), odTop: topOf(a.od, OD), svTop: topOf(a.sv, SV),
    ft5: [...a.ft].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([l, c]) => `${l.replace(/ \(.*\)$/, '')} (${pct(c, a.n)})`).join(' · ') || '—' }));

  const tile = (n, label, sub = '') => `<div class="t"><b>${typeof n === 'string' ? n : fmt(n)}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const table = (rows, cols, head) => `<table>${head ? `<thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map(r => `<tr>${cols.map(c => `<td>${c(r)}</td>`).join('')}</tr>`).join('') || '<tr><td>אין עדיין נתונים</td></tr>'}</tbody></table>`;
  const sortMap = m => [...m].sort((a, b) => b[1] - a[1]);
  const pc = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  const fold = (title, body) => `<details class="card"><summary>${title}</summary><div class="fd">${body}</div></details>`;
  const launch = firstDay?.d || '2026-11-01';

  const prBody = (() => {
    if (!preads.length) return '<p class="sub">עוד אין קריאות.</p>';
    const ok = preads.filter(r => !r.err), done = ok.filter(r => r.added != null);
    const rows = preads.slice(0, 20).map(r => `<tr><td>${when(r.ts)}</td><td>${r.kind === 'img' ? 'תמונה' : 'הודעה'}</td><td>${r.err ? '<span style="color:var(--bad)">לא נקרא</span>' : `${r.p} אימונים${r.g ? ' · ' + r.g + ' משחקים' : ''}${r.f ? ' · ' + r.f + ' לבדיקה' : ''}`}<div class="sub">${esc(r.title || '')} · ${esc(r.model || '')} · ${(r.ms / 1000).toFixed(1)} שנ׳</div></td><td>${r.added != null ? `נוספו ${r.added}${r.edited ? ' · תוקנו ' + r.edited : ''}${r.removed ? ' · הוסרו ' + r.removed : ''}` : '<span class="sub">לא הוסיפו</span>'}${r.report ? ' · <b>שלחו תמונה / דיווחו</b>' : ''}</td><td>${r.kept ? `<a href="/api/pimg?id=${r.id}&key=${encodeURIComponent(env.ADMIN_KEY || '')}" target="_blank" rel="noopener">תמונה</a>` : ''}</td></tr>`).join('');
    return `<p class="sub">${fmt(preads.length)} קריאות · נקראו ${pc(ok.length, preads.length)} · הוסיפו אחרי בדיקה ${pc(done.length, ok.length)}</p><table>${rows}</table><p class="sub">תמונה נשמרת רק כשההורה הסכים או שלח אותה, ונמחקת אחרי 60 יום.</p>`;
  })();
  const storyBody = (() => {
    const tm = t => A(t).times || 0;
    const by = [['story_by_kid', 'שחקנים'], ['story_by_parent', 'הורים']].map(([t, l]) => `${l}: ${fmt(tm(t))}`).join(' · ');
    const kinds = [['story_share_game', 'תוצאה'], ['story_share_next', 'המשחק הבא'], ['story_share_table', 'הטבלה'], ['story_share_season', 'העונה']].map(([t, l]) => `${l} ${fmt(tm(t))}`).join(' · ');
    const src = srcRows.find(r => r.src === 'src_sh_story');
    return `<div class="tiles">${tile(tm('story_open') + tm('story_open_next'), 'לחצו "לסטורי"')}${tile(tm('story_orange') + tm('story_dark') + tm('story_season'), 'שיתפו כרטיס')}${tile(src ? src.n : 0, 'נכנסו מקישור של סטורי')}</div><p class="sub">מי שיתף: ${by}<br>איזה כרטיס: ${kinds}</p>`;
  })();
  // the team-picking funnel, new phones of the last 14 days, by how they came in (steps "saw results" counted from 23.12)
  const fromD = daysAgo(13), adDev = new Set(srcAdRows.filter(r => r.type.startsWith('ad_')).map(r => r.device)), srcOf = new Map();
  for (const r of srcAdRows) if (r.type.startsWith('src_')) srcOf.set(r.device, r.type.slice(4));
  const FG = ['מודעה', 'קישור מהורה', 'ישיר או אחר'], funnel = new Map(FG.map(g => [g, { g, n: 0, fv: 0, fs: 0, fr: 0, fk: 0, pt: 0, ca: 0, po: 0, sp: 0 }]));
  for (const d of devRows) {
    if (ilDay(new Date(d.created)) < fromD) continue;
    const s = srcOf.get(d.id) || 'none', g = adDev.has(d.id) ? FG[0] : SRC_GROUP(s) === 'קישור מהורה' ? FG[1] : FG[2], x = funnel.get(g), p = PD.get(d.id) || {};
    x.n++; for (const k of ['fv', 'fs', 'fr', 'fk', 'pt', 'ca', 'po', 'sp']) if (p[k]) x[k]++;
  }
  const funnelRows = [...funnel.values()].filter(r => r.n);
  // from Instagram to working alerts: the same new phones, by how they came in and by phone (in-app browser = opened inside Instagram/Facebook)
  const OSN = { ios: 'אייפון', android: 'אנדרואיד' }, alertF = new Map();
  for (const d of devRows) {
    if (ilDay(new Date(d.created)) < fromD) continue;
    // a phone that moved from Instagram to the browser starts fresh there (its own id), so it has a row of its own
    const s = srcOf.get(d.id) || 'none', g = s === 'sh_inapp' ? 'עברו מאינסטגרם לדפדפן' : adDev.has(d.id) ? FG[0] : SRC_GROUP(s) === 'קישור מהורה' ? FG[1] : FG[2], p = PD.get(d.id) || {};
    const key = g + ' · ' + (OSN[d.platform] || 'אחר');
    if (!alertF.has(key)) alertF.set(key, { g: key, o: (FG.includes(g) ? FG.indexOf(g) : 3) * 3 + (d.platform === 'ios' ? 0 : d.platform === 'android' ? 1 : 2), n: 0, ia: 0, f: 0, pi: 0, ish: 0, ib: 0, sa: 0, po: 0 });
    const x = alertF.get(key); x.n++;
    for (const k of ['ia', 'f', 'pi', 'ish', 'ib', 'po']) if (p[k]) x[k]++;
    if (d.standalone) x.sa++;
  }
  const alertRows = [...alertF.values()].sort((a, b) => a.o - b.o);
  const srcDetail = `<h3>לפי סוג הקישור</h3>${table(srcRows, [r => esc(SRC[r.src.slice(4)] || r.src.slice(4)), r => fmt(r.n) + ' נכנסו', r => pc(r.team, r.n) + ' בחרו קבוצה', r => pc(r.back, r.n) + ' חזרו', r => (r.tapped || 0) > (r.team || 0) ? `⚠️ ${fmt(r.tapped - r.team)} לחצו על קבוצה והיא לא נשמרה` : ''])}
<h3>לפי מודעה (מ־29.11)</h3>${table(adRows, [r => { const [, s, ...ct] = r.src.split('_'); return esc(s) + ' · מודעה ' + esc((ct.join('_') || '—').toUpperCase()); }, r => fmt(r.n) + ' נכנסו', r => pc(r.team, r.n) + ' בחרו קבוצה', r => pc(r.back, r.n) + ' חזרו'])}`;
  const ksBody = K ? `<p class="sub">משחקי קט-סל ששוחקו העונה (האיגוד לא מפרסם להם תוצאה). "אושר" = שני הורים או יותר על אותה תוצאה.</p>
<div class="tiles">${tile(K.played, 'משחקים ששוחקו')}${tile(K.reported, 'דווחו', pc(K.reported, K.played))}${tile(K.confirmed, 'אושרו', pc(K.confirmed, K.played))}${tile(dur(K.median), 'עד הדיווח הראשון', 'חציון')}${tile(K.followers, 'הורים שעוקבים')}</div>
${K.list.length ? ksList(K.list.slice(0, 30)) : ''}` : '<p class="sub">אין נתונים.</p>';
  const slowBody = slow.length ? (() => { const days = [...new Set(slow.map(r => r.day))]; const g = (d, t) => { const r = slow.find(x => x.day === d && x.type === t); return r ? `${r.n} (${r.d} מכשירים)` : '—'; };
    return `<p class="sub">כמה פעמים האפליקציה לקחה יותר מ־5 שניות להיפתח. אם זה קורה לכולם באותו יום, הבעיה בשרת.</p><table><thead><tr><th>יום</th><th>5–15 שניות</th><th>יותר מ־15</th><th>נפתחה מהטלפון</th><th>התרעננה לבד</th></tr></thead><tbody>${days.map(d => `<tr><td>${dmy(d)}</td><td>${g(d, 'slow_open5')}</td><td>${g(d, 'slow_open15')}</td><td>${g(d, 'stale_open')}</td><td>${g(d, 'stale_reload')}</td></tr>`).join('')}</tbody></table>`; })() : '<p class="sub">לא היו פתיחות איטיות.</p>';
  const syncBody = `${sync ? `<p><span class="st ${sync.ok ? 'ok' : 'bad'}">${sync.ok ? 'תקין' : 'נכשל'}</span> ריצה אחרונה ${when(sync.at)} (${esc(sync.source)})${sync.ok ? ` · ${fmt(sync.games)} משחקים · ${fmt(sync.changes)} שינויים · ${fmt(sync.pushed)} התראות` : `<br><span class="sub">${esc(sync.error)}</span>`}</p>` : '<p>עוד לא רץ סנכרון.</p>'}
${sync?.histAt ? `<p class="sub">משחקים קודמים בעונה: ${fmt(sync.histRows)} שורות מ־${fmt(sync.histLeagues)} ליגות, עודכן ${when(sync.histAt)}${sync.histFailed ? ` · ${fmt(sync.histFailed)} ליגות לא נטענו` : ''}</p>` : ''}
${lastOk && !sync?.ok ? `<p class="sub">סנכרון תקין אחרון: ${when(lastOk.at)}.</p>` : ''}
<h3>שינויים שזוהו בלוח (7 ימים)</h3>${table(changes, [r => ({ moved: 'שעה או תאריך', venue: 'אולם', 'moved+venue': 'מועד ואולם', removed: 'ירד מהלוח', result: 'תוצאות שנכנסו' }[r.kind] || r.kind), r => fmt(r.c)])}`;
  const teamsBody = (() => {
    const cols = [r => esc(r.team.split('|')[1]) + `<div class="sub">${esc(leagueName.get(r.team.split('|')[0]) || '')}</div>`, r => fmt(r.c) + ' עוקבים'];
    return `<p class="sub">${fmt(topTeams.filter(r => r.c >= 5).length)} קבוצות עם 5 הורים ומעלה · ${fmt(topTeams.filter(r => r.c >= 3).length)} עם 3 ומעלה</p>${table(topTeams, cols)}`;
  })();

  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>טיפ-אוף · נתונים</title><style>
:root{--bg:#EEF0F4;--s:#fff;--i:#141A2B;--m:#5A6276;--l:#D9DDE6;--a:#1C3358;--b:#DF5419;--ok:#1F8A4C;--bad:#B4372A}
@media (prefers-color-scheme:dark){:root{--bg:#0D111A;--s:#161C29;--i:#E8EBF2;--m:#9AA2B5;--l:#283044;--a:#6E8FD0;--b:#F26B2F;--ok:#4CC17E;--bad:#EE6E5F}}
body{margin:0;background:var(--bg);color:var(--i);font:15px/1.5 system-ui,"Segoe UI",Arial,sans-serif}
main{max-width:900px;margin:0 auto;padding:20px max(16px,env(safe-area-inset-left)) 40px;display:flex;flex-direction:column;gap:14px}
h1{margin:0;font-size:26px}h2{margin:0 0 4px;font-size:18px}h3{margin:14px 0 4px;font-size:15px}.q{color:var(--m);font-weight:600;font-size:13px;display:block}
.sub{color:var(--m);font-size:13px}p{margin:4px 0}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:8px}
.t{background:var(--bg);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column}
.t b{font-size:28px;font-variant-numeric:tabular-nums}.t span{font-size:13px}.t small{color:var(--m);font-size:12px}
.card{background:var(--s);border:1px solid var(--l);border-radius:14px;padding:16px;overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px;margin-top:6px}th{font-size:12px;color:var(--m);font-weight:600;text-align:right;padding:4px 8px}td{padding:7px 8px;border-top:1px solid var(--l);font-variant-numeric:tabular-nums}
td:not(:first-child),th:not(:first-child){text-align:left;white-space:nowrap}td:first-child{min-width:120px}
.st{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:600;font-size:13px}.ok{background:color-mix(in srgb,var(--ok) 15%,transparent);color:var(--ok)}.bad{background:color-mix(in srgb,var(--bad) 15%,transparent);color:var(--bad)}
.bar{display:inline-block;height:8px;border-radius:4px;background:var(--a);vertical-align:middle;margin-inline-start:6px}
details.card{padding:0}details.card summary{cursor:pointer;font-weight:600;padding:14px 16px}.fd{padding:0 16px 16px}
.more{margin:10px 0 -4px;font-size:15px;color:var(--m)}
.fbl{display:flex;flex-direction:column}.fbi.done{opacity:.55}.fbdone{font:inherit;font-size:13px;background:none;border:1px solid var(--l);border-radius:8px;padding:4px 10px;cursor:pointer;color:inherit;margin-top:6px}.fbi{border-top:1px solid var(--l);padding:12px 0}.fbi:first-child{border-top:0;padding-top:0}.fbh{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.fbi p{margin:6px 0;white-space:pre-wrap}
@media (max-width:520px){table{font-size:13px}td,th{padding:6px 3px}.bar{display:none}td:first-child{min-width:90px}.ft td:nth-child(3),.ft th:nth-child(3){display:none}th{white-space:normal!important}.wk td:first-child{min-width:0}.card{padding:14px 12px}}
</style></head><body><main>
<div><h1>טיפ-אוף · נתונים</h1><div class="sub">עודכן ${when(now)} · הכול מאז שהאפליקציה עלתה (${dmy(launch)}.${launch.slice(0, 4)}), אלא אם כתוב אחרת. "הורה" = מכשיר אחד.</div></div>

<section class="card"><h2>כמה הורים יש לנו?</h2>
<div class="tiles">${tile(ever?.c, 'נכנסו לאפליקציה')}${tile(teamEver.size, 'בחרו קבוצה', pc(teamEver.size, ever?.c) + ' ממי שנכנס')}${tile(withTeam?.c, 'עוקבים היום אחרי קבוצה')}${tile(dau?.c, 'פעילים היום')}${tile(wau?.c, 'פעילים ב־7 ימים')}</div></section>

<section class="card"><h2>שבוע אחרי שבוע</h2>
<p class="sub">הורים חדשים לפי השבוע שבו נכנסו לראשונה. ככה רואים אם שינוי שעשינו עזר.</p>
<div class="wk">${table(weekRows, [r => dmy(r.w), r => fmt(r.n), r => pc(r.team, r.n), r => r.meas ? pc(r.back, r.meas) : '<span class="sub">מוקדם</span>', r => pc(r.conn, r.team)],
  ['שבוע של', 'חדשים', 'בחרו קבוצה', 'חזרו תוך שבוע', 'חיברו עדכונים*'])}</div>
<p class="sub">* יומן או התראות, מתוך מי שבחר קבוצה.</p></section>

<section class="card"><h2>מאיפה מגיעים?</h2>
<p class="sub">הורים חדשים מאז 25.11 (מאז שזה נמדד), לפי איך שנכנסו בפעם הראשונה.</p>
${table(srcGroups, [r => esc(r.g), r => fmt(r.n), r => pc(r.n, srcTotal), r => pc(r.team, r.n), r => pc(r.back, r.n)], ['', 'נכנסו', 'מהכלל', 'בחרו קבוצה', 'חזרו ביום אחר'])}
<p class="sub" style="margin-top:8px">מתוכם הגיעו ממודעה (מ־29.11): <b>${fmt(ads.n)}</b> · בחרו קבוצה ${pc(ads.team, ads.n)} · חזרו ${pc(ads.back, ads.n)}</p></section>

<section class="card"><h2>בחירת קבוצה, שלב אחרי שלב</h2>
<p class="sub">הורים חדשים ב־14 הימים האחרונים, לפי איך שנכנסו. כל עמודה: כמה מהם הגיעו לשלב הזה. "ראו תוצאות" נמדד מ־23.12.</p>
${table(funnelRows, [r => esc(r.g), r => fmt(r.n), r => pc(r.fv, r.n), r => pc(r.fs, r.n), r => pc(r.fr, r.n), r => pc(r.fk, r.n), r => pc(r.pt, r.n), r => pc(r.ca, r.n), r => pc(r.po, r.n), r => pc(r.sp, r.n)], ['', 'נכנסו', 'מסך הבחירה', 'חיפשו', 'ראו תוצאות', 'לחצו על כרטיס', 'לחצו עקבו', 'יומן', 'הפעילו התראות', 'שיתפו'])}
<p class="sub" style="margin-top:8px">מי שנכנס מקישור של הורה מקבל את הקבוצה מוכנה, ולכן הרבה מהם לא עוברים במסך הבחירה.</p></section>

<section class="card"><h2>מאינסטגרם עד התראות, שלב אחרי שלב</h2>
<p class="sub">אותם הורים חדשים (14 ימים), לפי איך שנכנסו ולפי הטלפון. "בתוך אפליקציה" = נפתח בתוך אינסטגרם או פייסבוק. מי שעבר משם לדפדפן נספר שוב, בשורה "עברו מאינסטגרם לדפדפן". נמדד מ־23.12.</p>
${table(alertRows, [r => esc(r.g), r => fmt(r.n), r => pc(r.ia, r.n), r => pc(r.f, r.n), r => pc(r.pi, r.n), r => pc(r.ish, r.n), r => pc(r.ib, r.n), r => pc(r.sa, r.n), r => pc(r.po, r.n)], ['', 'נכנסו', 'בתוך אפליקציה', 'בחרו קבוצה', 'לחצו "הפעלת התראות"', 'מסך "פתחו בדפדפן"', 'העתיקו או פתחו בדפדפן', 'פתחו מהאייקון', 'התראות פועלות'])}</section>

<section class="card"><h2>ההורים מחוברים לעדכונים?</h2>
<p class="sub">מתוך ${fmt(cTeam.length)} הורים שעוקבים היום אחרי קבוצה</p>
<div class="tiles">${tile(cAny, 'מחוברים לעדכונים', pc(cAny, cTeam.length) + ' · יומן או התראות')}${tile(cCal, 'יומן שמתעדכן', pc(cCal, cTeam.length) + ' · נקרא בשבועיים האחרונים')}${tile(cPush, 'התראות פעילות', pc(cPush, cTeam.length))}${tile(offRow?.c, 'כיבו התראות')}</div>
<h3>התראות שנשלחו</h3>
${table(pushes.filter(r => r.kind !== 'test'), [r => esc(PUSH_KIND[r.kind] || r.kind), r => fmt(r.sent) + ' נשלחו', r => { const o = A('push_open_' + r.kind).times || 0; return `${fmt(o)} נלחצו (${pc(o, r.sent)})`; }])}
<p class="sub">לחיצות נספרות מ־22.11.</p></section>

<section class="card"><h2>במה משתמשים?</h2>
<p class="sub">כמה הורים השתמשו בכל אפשרות (מכשירים שונים)</p>
<div class="ft">${table(feats.sort((a, b) => (b.c || 0) - (a.c || 0)), [r => esc(r.label) + (r.since ? `<div class="sub">מ־${dmy(r.since)}</div>` : ''), r => fmt(r.c) + `<span class="bar" style="width:${Math.round(60 * (r.c || 0) / Math.max(1, ...feats.map(f => f.c || 0)))}px"></span>`, r => pc(r.c, teamEver.size), r => r.c2 == null ? '—' : fmt(r.c2), r => fmt(r.w)],
  ['', 'מאז שעלה', 'ממי שבחר קבוצה', 'השתמשו ב־2 ימים או יותר', 'ב־7 ימים'])}</div></section>

<section class="card"><h2>לפי דמות</h2>
<p class="sub">הדמות שכל טלפון בחר במסך "מי אתם?" (האחרונה, אם שינה)${pzFirst ? `, מ־${dmy(pzFirst)}` : ''}. "דלגו" נספר כהורה שמסיע.</p>
${table(pzStat, [r => esc(r.name), r => fmt(r.n) + (r.skip ? `<div class="sub">${fmt(r.skip)} דילגו</div>` : ''), r => pc(r.f, r.n), r => pc(r.back, r.n), r => r.weekN ? pc(r.week, r.weekN) : '—', r => pc(r.push, r.n), r => `${pc(r.ad, r.n)} מודעה<div class="sub">${pc(r.par, r.n)} קישור מהורה</div>`],
  ['', 'בחרו', 'עוקבים היום', 'פתחו ב־2 ימים ומעלה', 'חזרו אחרי שבוע', 'התראות פעילות', 'מאיפה הגיעו'])}
<h3>מה כל דמות עושה</h3>
${table(pzStat, [r => esc(r.name), r => esc(r.ft5), r => esc(r.faTop), r => esc(r.odTop), r => esc(r.svTop)],
  ['', 'חמשת הפיצ\'רים שלה (כמה מהטלפונים)', 'הלחיצה הראשונה הנפוצה', 'מתי פותחים הכי הרבה', 'מסך נוסף נפוץ'])}
<p class="sub">"חזרו אחרי שבוע" נספר רק למי שבחר דמות לפני שבוע ויותר. "הלחיצה הראשונה" היא הלחיצה הראשונה בכל פתיחה של האפליקציה.</p>
<p class="sub">ראו את המסך: ${fmt(pzViewed)} · ענו "לא עכשיו" (משפחות מלפני השינוי): ${fmt(pzLater)}</p></section>

<section class="card"><h2>מה ההורים כתבו</h2>
${fb.length ? `<div class="fbl">${fb.map(f => {
  const teams = JSON.parse(f.teams || '[]').map(k => k.split('|')[1]).join(', ');
  return `<div class="fbi${f.done ? ' done' : ''}"><div class="fbh"><span class="st ${f.topic === 'idea' ? 'ok' : 'bad'}">${esc(TOPIC[f.topic] || f.topic)}</span><span class="sub">${when(f.ts)}${f.source === 'my' ? ' · מתחתית "המשחקים שלי"' : ''} · ${esc(f.platform || '')}</span></div>
  <p>${esc(f.text)}</p>${f.contact ? `<div class="sub">לחזור אל: ${contactLink(f.contact)}</div>` : ''}<div class="sub"><button class="fbdone" data-id="${f.id}" data-on="${f.done ? 0 : 1}">${f.done ? `טופל ${when(f.done)} · לבטל` : 'לסמן שטופל'}</button></div>${teams ? `<div class="sub">עוקבים אחרי: ${esc(teams)}</div>` : ''}${f.diag ? `<div class="sub">פרטים טכניים: ${esc(Object.entries(JSON.parse(f.diag)).map(([k, v]) => (DIAG[k] || k) + ': ' + v).join(' · '))}</div>` : ''}</div>`;
}).join('')}</div>` : '<p class="sub">עוד אין הודעות.</p>'}
</section>

<h2 class="more">פירוט וכלים (לפתוח כשצריך)</h2>
${fold('מקורות: לפי סוג קישור ולפי מודעה', srcDetail)}
${fold('אימונים מתמונה: כל הקריאות', prBody)}
${fold('סטורי: פירוט', storyBody)}
${fold('קט-סל: דיווחי תוצאות', ksBody)}
${fold(`סנכרון מול אתר האיגוד <span class="st ${sync?.ok ? 'ok' : 'bad'}">${sync?.ok ? 'תקין' : 'לבדוק'}</span>`, syncBody)}
${fold(`שגיאות באפליקציה, 7 ימים (${fmt(errs.length)})`, errGroups.length ? table(errGroups, [g => fmt(g.n) + ' פעמים', g => esc(g.m), g => esc(g.at), g => esc(Object.entries(g.tags).map(([k, v]) => k + ' ' + v).join(' · '))]) : '<p class="sub">אין שגיאות.</p>')}
${fold('פתיחות איטיות, 14 ימים', slowBody)}
${fold(`הקבוצות שעוקבים אחריהן (${fmt(topTeams.length)})`, teamsBody)}
${fold('לפי מועדון ולפי גיל', `<h3>לפי מועדון</h3><p class="sub">שמות שונים של אותו מועדון נספרים יחד</p>${table(sortMap(byClub).slice(0, 30), [r => esc(r[0]), r => fmt(r[1])])}<h3>לפי גיל</h3>${table(sortMap(byAge), [r => esc(r[0]), r => fmt(r[1])])}`)}
${fold('כל הפעולות באפליקציה', table(actions, [r => esc(ACTIONS[r.type] || r.type), r => fmt(r.devices) + ' מכשירים', r => fmt(r.times) + ' פעמים', r => fmt(A(r.type, actions7).devices || 0) + ' ב־7 ימים'], ['', 'מאז שעלה', '', '']))}
</main>
<script>
document.addEventListener('click', async e => {
  const b = e.target.closest('.fbdone'); if (!b) return;
  b.disabled = true;
  const key = new URLSearchParams(location.search).get('key');
  const r = await fetch('/api/feedback-done?key=' + encodeURIComponent(key) + '&id=' + b.dataset.id + '&on=' + b.dataset.on, { method: 'POST' }).catch(() => null);
  if (r && r.ok) { const on = b.dataset.on === '1'; b.closest('.fbi').classList.toggle('done', on); b.dataset.on = on ? '0' : '1'; b.textContent = on ? 'טופל עכשיו · לבטל' : 'לסמן שטופל'; }
  b.disabled = false;
});
</script></body></html>`;
}
