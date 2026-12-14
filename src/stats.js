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

/** The "what to improve" numbers, all from data already stored. Exported for tests. */
export function insights({ today, newRows, openRows, evRows, follows, devices, practiced, pack, pushNow }) {
  const opens = new Map();
  for (const r of openRows) { if (!opens.has(r.device)) opens.set(r.device, new Set()); opens.get(r.device).add(r.day); }
  const first = new Map();
  for (const r of newRows) if (!first.has(r.device) || r.day < first.get(r.device)) first.set(r.device, r.day);
  const ev = new Map(); // type -> Map(device -> Set(days))
  for (const r of evRows) { if (!ev.has(r.type)) ev.set(r.type, new Map()); const m = ev.get(r.type); if (!m.has(r.device)) m.set(r.device, new Set()); m.get(r.device).add(r.day); }
  const evDevs = t => ev.get(t) || new Map();

  // 1) came back within 7 days of the first visit, by week of the first visit
  const weeks = new Map();
  for (const [dev, f] of first) {
    const w = weekOf(f); if (!weeks.has(w)) weeks.set(w, { n: 0, measured: 0, back: 0 });
    const x = weeks.get(w); x.n++;
    if (addD(f, 7) > today) continue; // too early to tell
    x.measured++;
    const end = addD(f, 7);
    if ([...(opens.get(dev) || [])].some(d => d > f && d <= end)) x.back++;
  }
  const cohorts = [...weeks].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 6).map(([w, x]) => ({ w, ...x }));
  const meas = cohorts.reduce((a, c) => a + c.measured, 0), back = cohorts.reduce((a, c) => a + c.back, 0);

  // 2) funnel for devices that arrived in the last 30 days
  const d30 = addD(today, -29), since = Date.parse(d30 + 'T00:00:00+02:00');
  const withTeam = new Set(follows.map(f => f.device));
  const base = devices.filter(d => d.created >= since);
  const funnel = [
    ['נכנסו לאפליקציה', base.length],
    ['בחרו קבוצה', base.filter(d => withTeam.has(d.id)).length],
    ['הפעילו התראות', base.filter(d => d.p).length],
    ['פתחו מהמסך הבית', base.filter(d => d.s).length],
    ['הוסיפו אימון', base.filter(d => practiced.has(d.id)).length],
  ];
  // team picking, step by step (counted from 21.11.2026 evening, when new parents started landing straight on 'find a team')
  const pickSince = Date.parse('2026-11-21T19:20:00+02:00'), pb = devices.filter(d => d.created >= pickSince), has = t => pb.filter(d => evDevs(t).has(d.id)).length;
  const pick = [
    ['נכנסו לאפליקציה', pb.length],
    ['דילגו ("רק להסתכל קודם")', has('onboard_skip')],
    ['הגיעו למסך מציאת קבוצה', has('find_view')],
    ['חיפשו בשם', has('find_search')],
    ['בחרו גיל', has('find_age')],
    ['בחרו ליגה', has('find_league')],
    ['בחרו קבוצה', pb.filter(d => withTeam.has(d.id)).length],
  ];

  // 3) game days: did the family open the app on a day their team played (last 14 days, up to today)
  const d14 = addD(today, -13), created = new Map(devices.map(d => [d.id, d.created]));
  const playDays = new Map(); // team key -> Set(days)
  if (pack) {
    const keyOf = ti => pack.lg[pack.tm[ti][1]][1] + '|' + pack.tm[ti][0];
    for (const g of pack.g) {
      const day = '20' + g[1].slice(0, 2) + '-' + g[1].slice(2, 4) + '-' + g[1].slice(4, 6);
      if (day < d14 || day > today) continue;
      for (const ti of [g[3], g[4]]) { const k = keyOf(ti); if (!playDays.has(k)) playDays.set(k, new Set()); playDays.get(k).add(day); }
    }
  }
  const pairs = new Set();
  for (const f of follows) for (const day of playDays.get(f.team) || []) {
    const c = created.get(f.device); if (c && Date.parse(day + 'T23:59:59+02:00') < c) continue; // device did not exist yet
    pairs.add(f.device + '|' + day);
  }
  let gOpen = 0, gGo = 0;
  const navD = evDevs('nav'), calD = evDevs('calendar'), gmD = evDevs('gmaps');
  for (const pr of pairs) {
    const [dev, day] = pr.split('|');
    if (opens.get(dev)?.has(day)) gOpen++;
    if (navD.get(dev)?.has(day) || calD.get(dev)?.has(day) || gmD.get(dev)?.has(day)) gGo++;
  }

  // 4) turned notifications off (30 days)
  const off = evDevs('push_off').size;

  // 5) where new devices came from: a parent's team link on their first day
  const new30 = [...first].filter(([, f]) => f >= d30);
  const inv = evDevs('invite_open');
  const viaLink = new30.filter(([dev, f]) => inv.get(dev)?.has(f)).length;
  const joined = evDevs('invite_follow').size;

  // new features
  const adultSlugs = new Set((pack?.lg || []).filter(l => (pack.ages.find(a => a[0] === l[2]) || [])[3]).map(l => l[1]));
  const adultDevs = new Set(follows.filter(f => adultSlugs.has(f.team.split('|')[0])).map(f => f.device)).size;

  // the four numbers of the week (top card): pick a team, come back, connected to updates, came from a parent's link
  const d7 = addD(today, -6), d14b = addD(today, -13), t7 = Date.parse(d7 + 'T00:00:00+02:00'), t14 = Date.parse(d14b + 'T00:00:00+02:00');
  const new7 = devices.filter(d => d.created >= t7), newPrev = devices.filter(d => d.created >= t14 && d.created < t7);
  const calRecent = new Set([...evDevs('cal_fetch')].filter(([, days]) => [...days].some(x => x >= d14b)).map(([dev]) => dev));
  const teamDevs = devices.filter(d => withTeam.has(d.id));
  const firstDay = new Map([...first]);
  const linkShare = (from, to) => { const xs = [...firstDay].filter(([, f]) => f >= from && f <= to); return xs.length ? share(xs.filter(([dev, f]) => inv.get(dev)?.has(f)).length, xs.length) : null; };
  const measured = cohorts.filter(c => c.measured > 0);
  const kpi = {
    pick: share(new7.filter(d => withTeam.has(d.id)).length, new7.length), pickPrev: share(newPrev.filter(d => withTeam.has(d.id)).length, newPrev.length), pickN: new7.length,
    back: measured[0] ? share(measured[0].back, measured[0].measured) : null, backPrev: measured[1] ? share(measured[1].back, measured[1].measured) : null, backWeek: measured[0]?.w,
    conn: share(teamDevs.filter(d => d.p || calRecent.has(d.id)).length, teamDevs.length),
    link: linkShare(d7, today), linkPrev: linkShare(d14b, addD(d7, -1)),
  };
  return { kpi, cohorts, retention: share(back, meas), retMeasured: meas, funnel, pick,
    game: { days: pairs.size, open: share(gOpen, pairs.size), go: share(gGo, pairs.size) },
    push: { off, pct: share(off, pushNow + off) },
    source: { n: new30.length, link: viaLink, pct: share(viaLink, new30.length), joined },
    features: { adultDevs, clash: evDevs('clash_seen').size } };
}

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

/* the four numbers of the week, with the change from last week and what to do when one is low */
function kpiCard(k, prev) {
  const conn0 = prev ? prev.conn : null;
  const items = [
    ['בוחרים קבוצה', k.pick, k.pickPrev, 50, `מהמכשירים החדשים ב־7 ימים (${fmt(k.pickN)})`, 'מסך הבחירה, וקישור ישיר לקבוצה מהמועדונים'],
    ['חוזרים אחרי שבוע', k.back, k.backPrev, 30, k.backWeek ? `מי שהצטרף בשבוע ${k.backWeek.slice(8, 10)}.${k.backWeek.slice(5, 7)}` : 'עוד מוקדם', 'יותר הורים מחוברים ליומן או להתראות'],
    ['מחוברים לעדכונים', k.conn, conn0, 30, 'מבין מי שבחר קבוצה: התראות או יומן', 'נוסח ותזמון ההצעה לחבר יומן'],
    ['הגיעו מקישור של הורה', k.link, k.linkPrev, 20, 'מהמכשירים החדשים ב־7 ימים', 'להבליט את "שלחו לקבוצת ההורים"'],
  ];
  const cell = ([label, v, p, goal, sub, fix]) => {
    const d = v != null && p != null ? v - p : null;
    const arrow = d == null || d === 0 ? '' : `<span class="kd ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
    const ok = v != null && v >= goal;
    return `<div class="kpi${ok ? ' ok' : ''}"><div class="kl">${label}</div><div class="kv">${v == null ? '—' : v + '%'} ${arrow}</div>
<div class="ks">${sub}${p != null ? ` · לפני שבוע ${p}%` : ''}</div><div class="kg">יעד ${goal}%${!ok && v != null ? ` · אם נמוך: ${fix}` : ''}</div></div>`;
  };
  return `<h2 style="margin:6px 0 -6px">4 המספרים של השבוע</h2><div class="kpis">${items.map(cell).join('')}</div>`;
}

export async function statsPage(env, pack) {
  const DB = env.DB;
  const today = ilDay(), d7 = daysAgo(6), d30 = daysAgo(29);
  const one = (sql, ...b) => DB.prepare(sql).bind(...b).first();
  const all = (sql, ...b) => DB.prepare(sql).bind(...b).all().then(r => r.results);
  const now = Date.now();

  const [dau, wau, mau, tot, withTeam, returning, series, newSeries, actions, topTeams, pushes, changes, allFollows, fb, fbCount] = await Promise.all([
    one("SELECT COUNT(DISTINCT device) c FROM activity WHERE day=? AND type='open'", today),
    one("SELECT COUNT(DISTINCT device) c FROM activity WHERE day>=? AND type='open'", d7),
    one("SELECT COUNT(DISTINCT device) c FROM activity WHERE day>=? AND type='open'", d30),
    one("SELECT COUNT(*) c, SUM(standalone) home, SUM(push IS NOT NULL) push, SUM(platform='ios') ios, SUM(platform='android') android FROM devices"),
    one("SELECT COUNT(DISTINCT device) c FROM follows WHERE kind='full'"),
    one('SELECT COUNT(*) c FROM devices WHERE created < ? AND last_seen > ?', now - 7 * 864e5, now - 7 * 864e5),
    all("SELECT day, COUNT(DISTINCT device) c FROM activity WHERE day>=? AND type='open' GROUP BY day ORDER BY day", d30),
    all("SELECT day, COUNT(*) c FROM activity WHERE day>=? AND type='new' GROUP BY day ORDER BY day", d30),
    all('SELECT type, COUNT(DISTINCT device) devices, SUM(n) times FROM activity WHERE day>=? GROUP BY type ORDER BY devices DESC', d30),
    all("SELECT team, SUM(kind='full') c, SUM(kind='res') r FROM follows GROUP BY team ORDER BY c DESC, r DESC, team"),
    all('SELECT kind, SUM(sent) sent, SUM(failed) failed FROM pushlog WHERE day>=? GROUP BY kind', d30),
    all('SELECT kind, COUNT(*) c FROM changes WHERE ts>? GROUP BY kind', now - 7 * 864e5),
    all("SELECT team, kind FROM follows"),
    all('SELECT rowid id, ts, topic, source, text, contact, teams, platform, diag, done FROM feedback ORDER BY ts DESC LIMIT 60'),
    one('SELECT COUNT(*) c FROM feedback WHERE ts>?', now - 30 * 864e5),
  ]);
  /* since launch: every device that ever opened, and every one that ever chose a team (still following, or changed its teams at some point) */
  const [ever, everTeam, firstDay] = await Promise.all([
    one('SELECT COUNT(*) c FROM devices'),
    one("SELECT COUNT(*) c FROM (SELECT device FROM follows UNION SELECT device FROM activity WHERE type='follow')"),
    one('SELECT MIN(day) d FROM activity'),
  ]);
  const [newRows, openRows, evRows, followRows, devRows, pracRows] = await Promise.all([
    all("SELECT day, device FROM activity WHERE type='new' AND day>=?", daysAgo(55)),
    all("SELECT day, device FROM activity WHERE type='open' AND day>=?", daysAgo(55)),
    all("SELECT day, device, type FROM activity WHERE day>=? AND type IN ('cal_fetch','invite_open','invite_follow','push_off','nav','calendar','gmaps','clash_seen','welcome_go','onboard_skip','find_view','find_search','find_age','find_league')", d30),
    all("SELECT device, team FROM follows WHERE kind='full'"),
    all('SELECT id, created, push IS NOT NULL p, standalone s FROM devices'),
    all('SELECT device FROM practices'),
  ]);
  const I = insights({ today, newRows, openRows, evRows, follows: followRows, devices: devRows, practiced: new Set(pracRows.map(r => r.device)), pack, pushNow: tot?.push || 0 });
  // keep one snapshot a day, to compare "connected to updates" with a week ago
  const kpiPrev = JSON.parse(await env.KV.get('kpi:' + addD(today, -7)) || 'null');
  if (!(await env.KV.get('kpi:' + today))) await env.KV.put('kpi:' + today, JSON.stringify(I.kpi), { expirationTtl: 60 * 864e2 });
  const sync = JSON.parse(await env.KV.get('sync:status') || 'null');
  const lastOk = JSON.parse(await env.KV.get('sync:last-ok') || 'null');

  // by age group and by club, from the league slug in each team key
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

  // 30-day bars
  const days = [...Array(30)].map((_, i) => daysAgo(29 - i));
  const sMap = new Map(series.map(r => [r.day, r.c])), nMap = new Map(newSeries.map(r => [r.day, r.c]));
  const max = Math.max(1, ...days.map(d => sMap.get(d) || 0));
  const W = 600, H = 150, bw = W / 30;
  const bars = days.map((d, i) => {
    const v = sMap.get(d) || 0, nv = nMap.get(d) || 0, h = v / max * (H - 24), nh = nv / max * (H - 24);
    return `<g><title>${d}: ${v} פעילים, ${nv} חדשים</title><rect x="${W - (i + 1) * bw + 2}" y="${H - 18 - h}" width="${bw - 4}" height="${h}" fill="var(--a)" rx="2"/>`
      + `<rect x="${W - (i + 1) * bw + 2}" y="${H - 18 - nh}" width="${bw - 4}" height="${nh}" fill="var(--b)" rx="2"/>`
      + ((29 - i) % 7 === 0 ? `<text x="${W - (i + 0.5) * bw}" y="${H - 4}" font-size="10" text-anchor="middle" fill="var(--m)">${+d.slice(8)}.${+d.slice(5, 7)}</text>` : '') + '</g>';
  }).join('');

  // where new phones came from (counted from 25.11): which parent share, or Instagram/Facebook/Google
  const srcRows = await DB.prepare(`SELECT a.type src, COUNT(*) n,
      SUM(EXISTS(SELECT 1 FROM follows f WHERE f.device=a.device)) team,
      SUM(EXISTS(SELECT 1 FROM devices d WHERE d.id=a.device AND d.push IS NOT NULL) OR EXISTS(SELECT 1 FROM activity c WHERE c.device=a.device AND c.type='cal_fetch')) conn,
      SUM((SELECT COUNT(DISTINCT o.day) FROM activity o WHERE o.device=a.device AND o.type='open')>1) back,
      SUM(EXISTS(SELECT 1 FROM activity s WHERE s.device=a.device AND s.type IN ('find_search','find_age','find_league','club_chip','pick_tap'))) started,
      SUM(EXISTS(SELECT 1 FROM activity s WHERE s.device=a.device AND s.type='pick_tap')) tapped
    FROM (SELECT DISTINCT device, type FROM activity WHERE type LIKE 'src!_%' ESCAPE '!') a GROUP BY a.type ORDER BY n DESC`).all().then(r => r.results).catch(() => []);
  // the same, per ad (utm_source + utm_content), from the first visit of a new phone
  const adRows = await DB.prepare(`SELECT a.type src, COUNT(*) n,
      SUM(EXISTS(SELECT 1 FROM follows f WHERE f.device=a.device)) team,
      SUM(EXISTS(SELECT 1 FROM devices d WHERE d.id=a.device AND d.push IS NOT NULL) OR EXISTS(SELECT 1 FROM activity c WHERE c.device=a.device AND c.type='cal_fetch')) conn,
      SUM((SELECT COUNT(DISTINCT o.day) FROM activity o WHERE o.device=a.device AND o.type='open')>1) back,
      SUM(EXISTS(SELECT 1 FROM activity s WHERE s.device=a.device AND s.type IN ('find_search','find_age','find_league','club_chip','pick_tap'))) started,
      SUM(EXISTS(SELECT 1 FROM activity s WHERE s.device=a.device AND s.type='pick_tap')) tapped
    FROM (SELECT DISTINCT device, type FROM activity WHERE type LIKE 'ad!_%' ESCAPE '!') a GROUP BY a.type ORDER BY n DESC`).all().then(r => r.results).catch(() => []);
  const SRC = { sh_team: 'קישור לקבוצה', sh_chg: 'עדכון על משחק שזז', sh_game: 'פרטי משחק', sh_story: 'כרטיס סטורי', sh_prac: 'לוח האימונים', sh_page: 'עמוד של קבוצה', sh_app: 'קישור לאפליקציה', sh_old: 'קישור של הורה (ישן, בלי סוג)', sh_inapp: 'עברו מאינסטגרם/פייסבוק לדפדפן', sh_round: 'סיכום מחזור', sh_pick: 'שליחה לקבוצת ההורים אחרי בחירה', sh_ride: 'שאלה על הסעה בקבוצת ההורים', ig: 'אינסטגרם', fb: 'פייסבוק', google: 'גוגל', web: 'אתר אחר', none: 'ללא מקור (כניסה ישירה או וואטסאפ)' };
  const SHARED = { sh_team: ['share_team', 'share_team_native', 'ng_inv_wa'], sh_chg: ['grow_chg_wa'], sh_game: ['share_game', 'hero_share'], sh_story: ['story_orange', 'story_dark', 'story_season'], sh_prac: ['grow_prac_wa'], sh_page: ['team_share'], sh_round: ['round_share'], sh_pick: ['share_pick', 'share_pick_copy'], sh_ride: ['ride_ask'], sh_app: ['share_app', 'share_app_wa', 'share_app_fb', 'share_app_tg', 'share_app_native', 'share_app_copy'] };
  // errors reported by parents' phones in the last 7 days, grouped (browser tag: ig / fb / web, ios / and / pc)
  const preads = JSON.parse(await env.KV.get('preads').catch(() => null) || '[]').reverse();
  const prCard = (() => {
    if (!preads.length) return '';
    const ok = preads.filter(r => !r.err), done = ok.filter(r => r.added != null), pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
    const when = ts => new Date(ts).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
    const rows = preads.slice(0, 20).map(r => `<tr><td>${when(r.ts)}</td><td>${r.kind === 'img' ? 'תמונה' : 'הודעה'}</td><td>${r.err ? '<span style="color:#B91C1C">לא נקרא</span>' : `${r.p} אימונים${r.g ? ' · ' + r.g + ' משחקים' : ''}${r.f ? ' · ' + r.f + ' לבדיקה' : ''}`}<div class="sub">${esc(r.title || '')} · ${esc(r.model || '')} · ${(r.ms / 1000).toFixed(1)} שנ׳</div></td><td>${r.added != null ? `נוספו ${r.added}${r.edited ? ' · תוקנו ' + r.edited : ''}${r.removed ? ' · הוסרו ' + r.removed : ''}` : '<span class="sub">לא הוסיפו</span>'}${r.report ? ' · <b>דיווחו שגיאה</b>' : ''}</td><td>${r.kept ? `<a href="/api/pimg?id=${r.id}&key=${encodeURIComponent(env.ADMIN_KEY || '')}" target="_blank" rel="noopener">תמונה</a>` : ''}</td></tr>`).join('');
    return `<div class="card"><h2>לו״ז אימונים מתמונה</h2><p class="sub">${fmt(preads.length)} קריאות · נקראו ${pct(ok.length, preads.length)} · הוסיפו אחרי בדיקה ${pct(done.length, ok.length)} · תוקנה לפחות שורה אחת ב־${pct(done.filter(r => r.edited || r.removed).length, done.length)} מההוספות</p><div style="overflow-x:auto"><table>${rows}</table></div><p class="sub">תמונה נשמרת רק כשההורה הסכים או דיווח על שגיאה, ונמחקת אחרי 60 יום.</p></div>`;
  })();
  const storyCard = () => {
    const A = t => (actions.find(x => x.type === t) || {}), tm = t => A(t).times || 0, dv = t => A(t).devices || 0;
    const opens = tm('story_open') + tm('story_open_next'), shares = tm('story_orange') + tm('story_dark'), src = srcRows.find(r => r.src === 'src_sh_story');
    if (!opens && !shares && !src) return '';
    const by = [['story_by_kid', 'שחקנים'], ['story_by_parent', 'הורים']].filter(([t]) => tm(t)).map(([t, l]) => `${l}: ${fmt(tm(t))}`).join(' · ');
    const kinds = [['story_share_game', 'תוצאה'], ['story_share_next', 'המשחק הבא'], ['story_share_table', 'הטבלה'], ['story_share_season', 'העונה']].filter(([t]) => tm(t)).map(([t, l]) => `${l} ${fmt(tm(t))}`).join(' · ');
    return `<div class="card"><h2>סטורי (30 ימים)</h2><div class="tiles">${tile(opens, 'לחצו "לסטורי"', fmt(dv('story_open') + dv('story_open_next')) + ' מכשירים')}${tile(shares, 'שיתפו כרטיס')}${tile(src ? src.n : 0, 'נכנסו מקישור של סטורי', src ? `${fmt(src.team)} בחרו קבוצה` : 'מכשירים חדשים')}</div>
      <p class="sub">${by ? 'מי שיתף: ' + by : 'מי שיתף (שחקן או הורה) יופיע אחרי שהגרסה החדשה תעלה'}${kinds ? '<br>איזה כרטיס: ' + kinds : ''}</p></div>`;
  };
  const errs = JSON.parse(await env.KV.get('errs').catch(() => null) || '[]').filter(e => e.ts > Date.now() - 7 * 864e5);
  const errGroups = (() => { const m = new Map(); for (const e of errs) { const k = e.m + '|' + e.at; const g = m.get(k) || { m: e.m, at: e.at, n: 0, tags: {} }; g.n++; g.tags[e.tag] = (g.tags[e.tag] || 0) + 1; m.set(k, g); } return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 12); })();
  // referral codes from shared round summaries: who brought new phones (a code = the sharing phone, no name)
  const refRows = await DB.prepare(`SELECT a.type ref, COUNT(*) n, SUM(EXISTS(SELECT 1 FROM follows f WHERE f.device=a.device)) team
    FROM (SELECT DISTINCT device, type FROM activity WHERE type LIKE 'ref!_%' ESCAPE '!') a GROUP BY a.type ORDER BY n DESC LIMIT 15`).all().then(r => r.results).catch(() => []);
  const K = await ksStats(DB, pack).catch(() => null);
  const slow = await DB.prepare(`SELECT day, type, COUNT(DISTINCT device) d, SUM(n) n FROM activity WHERE type IN ('slow_open5','slow_open15','stale_open','stale_reload') AND day >= ? GROUP BY day, type ORDER BY day DESC`)
    .bind(new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)).all().then(r => r.results).catch(() => []);
  const tile = (n, label, sub = '') => `<div class="t"><b>${fmt(n)}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const opened = kind => (actions.find(x => x.type === 'push_open_' + kind) || {}).times || 0;
  const table = (rows, cols) => `<table><tbody>${rows.map(r => `<tr>${cols.map(c => `<td>${c(r)}</td>`).join('')}</tr>`).join('') || '<tr><td>אין עדיין נתונים</td></tr>'}</tbody></table>`;
  const sortMap = m => [...m].sort((a, b) => b[1] - a[1]);
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';

  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>טיפ-אוף · נתוני שימוש</title><style>
:root{--bg:#EEF0F4;--s:#fff;--i:#141A2B;--m:#5A6276;--l:#D9DDE6;--a:#1C3358;--b:#DF5419;--ok:#1F8A4C;--bad:#B4372A}
@media (prefers-color-scheme:dark){:root{--bg:#0D111A;--s:#161C29;--i:#E8EBF2;--m:#9AA2B5;--l:#283044;--a:#6E8FD0;--b:#F26B2F;--ok:#4CC17E;--bad:#EE6E5F}}
body{margin:0;background:var(--bg);color:var(--i);font:15px/1.5 system-ui,"Segoe UI",Arial,sans-serif}
main{max-width:900px;margin:0 auto;padding:20px max(16px,env(safe-area-inset-left)) 40px;display:flex;flex-direction:column;gap:18px}
h1{margin:0;font-size:26px}h2{margin:0 0 8px;font-size:17px}
.sub{color:var(--m);font-size:13px}.nf{display:flex;flex-direction:column;gap:2px;padding:6px 0;border-top:1px solid var(--l,#e5e7eb)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.kpi{background:#fff;border:1px solid #e3e6ea;border-radius:14px;padding:14px;border-top:4px solid #d9822b}.kpi.ok{border-top-color:#2e9e5b}.kl{font-weight:700}.kv{font-size:30px;font-weight:800;margin:4px 0}.kd{font-size:14px;font-weight:700}.kd.up{color:#2e9e5b}.kd.down{color:#c0392b}.ks,.kg{font-size:13px;color:#667}.kg{margin-top:4px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.t{background:var(--s);border:1px solid var(--l);border-radius:14px;padding:12px 14px;display:flex;flex-direction:column}
.t b{font-size:28px;font-variant-numeric:tabular-nums}.t span{font-size:13px}.t small{color:var(--m);font-size:12px}
.card{background:var(--s);border:1px solid var(--l);border-radius:14px;padding:14px;overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px}td{padding:6px 8px;border-top:1px solid var(--l);font-variant-numeric:tabular-nums}tr:first-child td{border-top:0}
td:not(:first-child){text-align:left;white-space:nowrap}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.st{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:600;font-size:13px}.ok{background:color-mix(in srgb,var(--ok) 15%,transparent);color:var(--ok)}.bad{background:color-mix(in srgb,var(--bad) 15%,transparent);color:var(--bad)}
.lg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-inline:8px 4px}
svg{width:100%;height:auto;display:block}
.ins{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.in b.big{font-size:30px;font-variant-numeric:tabular-nums;display:block;line-height:1.2}.in p{margin:4px 0}.in .fix{color:var(--m);font-size:13px;border-top:1px solid var(--l);margin-top:8px;padding-top:8px}
.fn{display:flex;flex-direction:column;gap:6px}.fn div{display:grid;grid-template-columns:120px 1fr 70px;gap:8px;align-items:center;font-size:14px}.fn i{display:block;height:14px;border-radius:4px;background:var(--a);min-width:2px}.fn em{font-style:normal;text-align:left;font-variant-numeric:tabular-nums}
details summary{cursor:pointer;font-weight:600}
.fbl{display:flex;flex-direction:column}.fbi.done{opacity:.55}.fbdone{font:inherit;font-size:13px;background:none;border:1px solid var(--l);border-radius:8px;padding:4px 10px;cursor:pointer;color:inherit;margin-top:6px}.fbi{border-top:1px solid var(--l);padding:12px 0}.fbi:first-child{border-top:0;padding-top:0}.fbh{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.fbi p{margin:6px 0;white-space:pre-wrap}
</style></head><body><main>
<div><h1>טיפ-אוף · נתוני שימוש</h1><div class="sub">עודכן ${when(now)}. "משתמש" = מכשיר אחד (טלפון או מחשב). הורה עם שני מכשירים נספר פעמיים. בסך הכל ${fmt(tot?.c)} מכשירים, ${fmt(withTeam?.c)} מהם עם קבוצה.</div></div>

<h2 style="margin:0">מאז שהאפליקציה עלתה${firstDay?.d ? ` (${firstDay.d.split('-').reverse().slice(0, 2).map(Number).join('.')}.${firstDay.d.slice(0, 4)})` : ''}</h2>
<div class="tiles">
${tile(ever?.c, 'נכנסו לאפליקציה', 'מכשירים שונים')}${tile(everTeam?.c, 'בחרו קבוצה', ever?.c ? Math.round(100 * (everTeam?.c || 0) / ever.c) + '% מכל מי שנכנס' : '')}${tile(withTeam?.c, 'עדיין עם קבוצה', 'עוקבים היום אחרי קבוצה')}
</div>
<h2 style="margin:0">לאחרונה</h2>
<div class="tiles">
${tile(dau?.c, 'פעילים היום')}${tile(wau?.c, 'פעילים ב־7 ימים')}${tile(mau?.c, 'פעילים ב־30 ימים')}
${tile(fbCount?.c, 'הודעות מהורים', '30 ימים אחרונים. הרשימה למטה')}
</div>

${kpiCard(I.kpi, kpiPrev)}

<h2 style="margin:6px 0 -6px">מה לשפר</h2>
<div class="ins">
<div class="card in"><h2>1. חוזרים אחרי שבוע</h2>
<b class="big">${I.retention == null ? '—' : I.retention + '%'}</b>
<p>מתוך ${fmt(I.retMeasured)} מכשירים שנכנסו לראשונה, חזרו תוך 7 ימים</p>
${table(I.cohorts, [c => 'שבוע ' + dmy(c.w), c => fmt(c.n) + ' חדשים', c => c.measured ? `${fmt(c.back)} חזרו (${share(c.back, c.measured)}%)` : 'מוקדם למדוד'])}
<div class="fix">אם נמוך: ההורה לא הבין מה הוא מרוויח בכניסה הראשונה, או שלא הפעיל התראות שיחזירו אותו.</div></div>

<div class="card in"><h2>2. איפה הורים חדשים נעצרים</h2>
<p class="sub">מכשירים שנכנסו ב־30 הימים האחרונים</p>
<div class="fn">${I.funnel.map(([l, n]) => `<div><span>${l}</span><i style="width:${I.funnel[0][1] ? Math.max(1, n / I.funnel[0][1] * 100) : 0}%"></i><em>${fmt(n)}${I.funnel[0][1] && n !== I.funnel[0][1] ? ` (${share(n, I.funnel[0][1])}%)` : ''}</em></div>`).join('')}</div>
<h3 style="margin-top:16px">בחירת קבוצה, שלב אחרי שלב</h3><p class="sub">מכשירים חדשים מאז 21.11 בערב (מאז הורים חדשים נוחתים ישר במציאת קבוצה). מי שחיפש בשם לא חייב לבחור גיל וליגה.</p>
<div class="fn">${I.pick.map(([l, n]) => `<div><span>${l}</span><i style="width:${I.pick[0][1] ? Math.max(1, n / I.pick[0][1] * 100) : 0}%"></i><em>${fmt(n)}${I.pick[0][1] && n !== I.pick[0][1] ? ` (${share(n, I.pick[0][1])}%)` : ''}</em></div>`).join('')}</div>
<div class="fix">הירידה הגדולה ביותר בין שני שלבים היא המקום הראשון לשפר.</div></div>

<div class="card in"><h2>3. ימי משחק</h2>
<b class="big">${I.game.open == null ? '—' : I.game.open + '%'}</b>
<p>מתוך ${fmt(I.game.days)} ימי משחק של קבוצות במעקב ב־14 הימים האחרונים, באלה המשפחה פתחה את האפליקציה</p>
<p class="sub">באותם ימים לחצו ניווט או יומן: ${I.game.go == null ? '—' : I.game.go + '%'}</p>
<div class="fix">אם נמוך: האפליקציה עוד לא הרגל ביום משחק. כדאי לבדוק את תזכורת הערב ואת ההתראות.</div></div>

<div class="card in"><h2>4. כיבו התראות</h2>
<b class="big">${fmt(I.push.off)}</b>
<p>מכשירים שכיבו התראות ב־30 ימים${I.push.pct != null ? ` (${I.push.pct}% ממי שהיו לו התראות)` : ''}. התראות פעילות עכשיו: ${fmt(tot?.push)} (${pct(tot?.push, withTeam?.c)} ממי שבחר קבוצה)</p>
<div class="fix">אם עולה: ההתראות מעצבנות או מיותרות. כדאי לבדוק אילו נשלחות הכי הרבה (למטה).</div></div>

<div class="card in"><h2>5. מאיפה מגיעים</h2>
<b class="big">${I.source.pct == null ? '—' : I.source.pct + '%'}</b>
<p>מהמכשירים החדשים ב־30 ימים (${fmt(I.source.n)}) הגיעו מקישור שהורה אחר שלח</p>
<p class="sub">הצטרפו לקבוצה דרך קישור: ${fmt(I.source.joined)} מכשירים</p>
<p class="sub" style="margin-top:12px"><b>ההודעה "פתחו בכרום/בספארי"</b> (בתוך אינסטגרם/פייסבוק, 30 ימים): ראו ${fmt((actions.find(x => x.type === 'inapp_seen') || {}).devices || 0)} · לחצו "פתיחה בכרום" ${fmt((actions.find(x => x.type === 'inapp_chrome') || {}).devices || 0)} · העתיקו קישור לספארי ${fmt((actions.find(x => x.type === 'inapp_copy') || {}).devices || 0)} · סגרו ${fmt((actions.find(x => x.type === 'inapp_x') || {}).devices || 0)}</p>
<h3 style="margin-top:16px">מי הביא משתמשים (קודי הפניה מסיכום מחזור)</h3><p class="sub">כל קוד = טלפון ששיתף, בלי שם. נספר כל מכשיר חדש שנכנס מהקישור שלו.</p>
${refRows.length ? table(refRows, [r => esc(r.ref.slice(4)), r => fmt(r.n) + ' מכשירים חדשים', r => `${share(r.team, r.n)}% בחרו קבוצה`]) : '<p class="sub">עוד אין נתונים.</p>'}
<h3 style="margin-top:16px">לפי מודעה (UTM, מ־29.11)</h3><p class="sub">מכשירים חדשים שנכנסו מקישור עם utm_source. השורה = מקור · utm_content.</p>
${adRows.length ? table(adRows, [r => { const [, src, ...ct] = r.src.split('_'); return esc(src) + ' · מודעה ' + esc((ct.join('_') || '—').toUpperCase()); }, r => fmt(r.n) + ' נכנסו', r => `${share(r.started, r.n)}% התחילו לבחור`, r => `${share(r.team, r.n)}% בחרו קבוצה`, r => { const left = Math.max(0, (r.started || 0) - (r.team || 0)); return left ? `${fmt(left)} התחילו ולא סיימו` : ''; }, r => (r.tapped || 0) > (r.team || 0) ? `⚠️ ${fmt(r.tapped - r.team)} לחצו על קבוצה והיא לא נשמרה` : '', r => `${share(r.conn, r.n)}% חיברו עדכונים`, r => `${share(r.back, r.n)}% חזרו ביום אחר`]) : '<p class="sub">עוד אין נתונים. יופיעו כשייכנסו מכשירים מהמודעות.</p>'}
<h3 style="margin-top:16px">לפי סוג השיתוף (מ־25.11)</h3><p class="sub">כל מכשיר חדש נספר פעם אחת, לפי הקישור שדרכו נכנס. "שיתפו" = כמה פעמים הורים שלחו את סוג השיתוף הזה (30 ימים).</p>
${srcRows.length ? table(srcRows, [r => esc(SRC[r.src.slice(4)] || r.src.slice(4)), r => { const ev = SHARED[r.src.slice(4)]; return ev ? fmt(ev.reduce((a, t) => a + ((actions.find(x => x.type === t) || {}).times || 0), 0)) + ' שיתפו' : ''; }, r => fmt(r.n) + ' נכנסו', r => `${share(r.started, r.n)}% התחילו לבחור`, r => `${share(r.team, r.n)}% בחרו קבוצה`, r => { const left = Math.max(0, (r.started || 0) - (r.team || 0)); return left ? `${fmt(left)} התחילו ולא סיימו` : ''; }, r => (r.tapped || 0) > (r.team || 0) ? `⚠️ ${fmt(r.tapped - r.team)} לחצו על קבוצה והיא לא נשמרה` : '', r => `${share(r.conn, r.n)}% חיברו עדכונים`, r => `${share(r.back, r.n)}% חזרו ביום אחר`]) : '<p class="sub">עוד אין נתונים. יופיעו כשייכנסו מכשירים חדשים.</p>'}
<div class="fix">אם נמוך: הורים לא מעבירים את האפליקציה הלאה. ההזמנה צריכה להיות בולטת יותר, או שהשיווק עושה את רוב העבודה.</div></div>

<div class="card in"><h2>פיצ'רים חדשים</h2>
<p>עוקבים אחרי קבוצת בוגרים: <b>${fmt(I.features.adultDevs)}</b> מכשירים</p>
<p>ראו אזהרה "באותה שעה" (30 ימים): <b>${fmt(I.features.clash)}</b> מכשירים</p></div>
</div>

${K ? `<div class="card"><h2>קט-סל: ההורים מדווחים תוצאות?</h2>
<p class="sub">משחקי קט-סל ששוחקו העונה (האיגוד לא מפרסם להם תוצאה). "אושר" = שני הורים או יותר על אותה תוצאה.</p>
<div class="tiles">${tile(K.played, 'משחקים ששוחקו')}${tile(K.reported, 'דווחו', pct(K.reported, K.played) + ' מהמשחקים')}${tile(K.confirmed, 'אושרו', pct(K.confirmed, K.played) + ' מהמשחקים')}${tile(K.disputes, 'מחלוקות', 'שתי תוצאות שונות, אותו מספר הורים')}
<div class="t"><b>${dur(K.median)}</b><span>עד הדיווח הראשון</span><small>חציון, מתחילת המשחק</small></div>${tile(K.followers, 'הורים שעוקבים אחרי קט-סל')}</div>
<p class="sub" style="margin-top:10px">בשאר הגילאים (האיגוד מפרסם תוצאות), ב־30 הימים האחרונים: ${fmt(K.other.games)} משחקים קיבלו דיווח הורה (${fmt(K.other.reports)} דיווחים ואישורים). אם המספר נשאר קרוב לאפס, אפשר להוריד שם את הכפתור.</p>
${K.list.length ? `<h3 style="margin:16px 0 6px;font-size:15px">משחקים שדווחו</h3>${ksList(K.list.slice(0, 20))}${K.list.length > 20 ? `<details><summary>הצגת כל המשחקים (${K.list.length})</summary>${ksList(K.list.slice(20))}</details>` : ''}` : ''}
${K.played ? `<details style="margin-top:12px"><summary>לפי ליגה (15 הליגות עם הכי הרבה דיווחים)</summary>${table([...K.leagues.values()].sort((a, b) => b.reported - a.reported || b.played - a.played).slice(0, 15), [r => esc(r.name), r => fmt(r.played) + ' שוחקו', r => fmt(r.reported) + ' דווחו (' + pct(r.reported, r.played) + ')', r => fmt(r.confirmed) + ' אושרו'])}</details>` : ''}</div>` : ''}

<div class="card"><h2>פתיחות איטיות, 14 ימים</h2>
<p class="sub">כמה פעמים האפליקציה לקחה יותר מ־5 שניות להיפתח. אם זה קורה לכולם באותו יום, הבעיה בשרת. אם להורה אחד, ברשת שלו. "נפתחה מהטלפון": לא הייתה תשובה מהאינטרנט תוך 4 שניות, והלו״ז נפתח מהעותק השמור והתעדכן אחר כך.</p>
${slow.length ? (() => { const days = [...new Set(slow.map(r => r.day))]; const g = (d, t) => { const r = slow.find(x => x.day === d && x.type === t); return r ? `${r.n} (${r.d} מכשירים)` : '—'; };
  return `<div style="overflow-x:auto"><table><thead><tr><th>יום</th><th>5–15 שניות</th><th>יותר מ־15 שניות</th><th>נפתחה מהטלפון</th><th>התרעננה לבד</th></tr></thead><tbody>${days.map(d => `<tr><td>${d.slice(8)}.${+d.slice(5, 7)}</td><td>${g(d, 'slow_open5')}</td><td>${g(d, 'slow_open15')}</td><td>${g(d, 'stale_open')}</td><td>${g(d, 'stale_reload')}</td></tr>`).join('')}</tbody></table></div>`; })() : '<p class="sub">לא היו פתיחות איטיות.</p>'}</div>

<div class="card"><h2>פעילים בכל יום, 30 ימים</h2><div class="sub lg"><i style="background:var(--a)"></i>פעילים<i style="background:var(--b)"></i>חדשים</div>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="פעילים יומיים">${bars}</svg></div>

<div class="cols">
${storyCard()}${prCard}<div class="card"><h2>שגיאות באפליקציה (7 ימים)</h2><p class="sub">תקלות שקרו בטלפונים של הורים. ig = בתוך אינסטגרם, fb = בתוך פייסבוק, web = דפדפן רגיל.</p>${errGroups.length ? table(errGroups, [g => fmt(g.n) + ' פעמים', g => esc(g.m), g => esc(g.at), g => esc(Object.entries(g.tags).map(([k, v]) => k + ' ' + v).join(' · '))]) : '<p class="sub">אין שגיאות.</p>'}</div>
<div class="card"><details><summary>כל הפעולות באפליקציה (30 ימים)</summary>${table(actions, [r => esc(ACTIONS[r.type] || r.type), r => fmt(r.devices) + ' מכשירים', r => fmt(r.times) + ' פעמים'])}</details></div>
<div class="card"><h2>התראות (30 ימים)</h2>${table(pushes, [r => ({ change: 'שינוי במשחק', result: 'תוצאה', eve: 'תזכורת ערב', practice: 'תזכורת אימון', report: 'תוצאה מדיווח הורה', live: 'LIVE מהאולם', ks_ask: 'תזכורת לדווח (קט-סל)', ks_new: 'הודעה: דיווח תוצאות בקט-סל', pimg_new: 'הודעה: אימונים מתמונה', test: 'בדיקה' }[r.kind] || r.kind), r => fmt(r.sent) + ' נשלחו', r => { const o = opened(r.kind); return o ? `${fmt(o)} נלחצו (${Math.round(100 * o / Math.max(1, r.sent))}%)` : '0 נלחצו'; }, r => r.failed ? fmt(r.failed) + ' נכשלו' : ''])}<p class="sub">לחיצות נספרות מ־22.11, כך שעד סוף החודש האחוז נמוך מהאמיתי.</p></div>
</div>

<div class="cols">
<div class="card"><h2>הקבוצות שעוקבים אחריהן (${fmt(topTeams.length)})</h2>${(() => {
  const anyRes = topTeams.some(r => r.r > 0);
  const cols = [r => esc(r.team.split('|')[1]) + `<div class="sub">${esc(leagueName.get(r.team.split('|')[0]) || '')}</div>`, r => fmt(r.c) + ' עוקבים', ...(anyRes ? [r => r.r ? fmt(r.r) + ' רק תוצאות' : ''] : [])];
  const n5 = topTeams.filter(r => r.c >= 5).length, n3 = topTeams.filter(r => r.c >= 3).length;
  return `<div class="sub" style="margin:-4px 0 10px">${fmt(n5)} קבוצות עם 5 הורים ומעלה · ${fmt(n3)} עם 3 ומעלה. כשיש הרבה קבוצות עם 5+, אפשר לבנות הסעות מלאות.</div>` + table(topTeams.slice(0, 15), cols) + (topTeams.length > 15 ? `<details style="margin-top:8px"><summary>הצגת כל הקבוצות (${fmt(topTeams.length)})</summary>${table(topTeams.slice(15), cols)}</details>` : '');
})()}</div>
<div class="card"><h2>לפי מועדון</h2><p class="sub">שמות שונים של אותו מועדון נספרים יחד</p>${table(sortMap(byClub).slice(0, 12), [r => esc(r[0]), r => fmt(r[1])])}
<h2 style="margin-top:14px">לפי גיל</h2>${table(sortMap(byAge), [r => esc(r[0]), r => fmt(r[1])])}</div>
</div>

<div class="card"><h2>מה ההורים כתבו</h2>
${fb.length ? `<div class="fbl">${fb.map(f => {
  const teams = JSON.parse(f.teams || '[]').map(k => k.split('|')[1]).join(', ');
  return `<div class="fbi${f.done ? ' done' : ''}"><div class="fbh"><span class="st ${f.topic === 'idea' ? 'ok' : 'bad'}">${esc(TOPIC[f.topic] || f.topic)}</span><span class="sub">${when(f.ts)}${f.source === 'my' ? ' · מתחתית "המשחקים שלי"' : ''} · ${esc(f.platform || '')}</span></div>
  <p>${esc(f.text)}</p>${f.contact ? `<div class="sub">לחזור אל: ${contactLink(f.contact)}</div>` : ''}<div class="sub"><button class="fbdone" data-id="${f.id}" data-on="${f.done ? 0 : 1}">${f.done ? `טופל ${when(f.done)} · לבטל` : 'לסמן שטופל'}</button></div>${teams ? `<div class="sub">עוקבים אחרי: ${esc(teams)}</div>` : ''}${f.diag ? `<div class="sub">פרטים טכניים: ${esc(Object.entries(JSON.parse(f.diag)).map(([k, v]) => (DIAG[k] || k) + ': ' + v).join(' · '))}</div>` : ''}</div>`;
}).join('')}</div>` : '<p class="sub">עוד אין הודעות.</p>'}
</div>

<div class="card"><h2>סנכרון מול אתר האיגוד</h2>
${sync ? `<p><span class="st ${sync.ok ? 'ok' : 'bad'}">${sync.ok ? 'תקין' : 'נכשל'}</span> ריצה אחרונה ${when(sync.at)} (${esc(sync.source)})${sync.ok ? ` · ${fmt(sync.games)} משחקים · ${fmt(sync.changes)} שינויים · ${fmt(sync.pushed)} התראות` : `<br><span class="sub">${esc(sync.error)}</span>`}</p>` : '<p>עוד לא רץ סנכרון.</p>'}
${sync?.histAt ? `<p class="sub">משחקים קודמים בעונה (מקבצי האקסל של האיגוד): ${fmt(sync.histRows)} שורות מ־${fmt(sync.histLeagues)} ליגות${sync.histEmpty ? ` (ועוד ${fmt(sync.histEmpty)} ליגות שעדיין אין בהן משחקים)` : ''}, עודכן ${when(sync.histAt)}${sync.histFailed ? ` · ${fmt(sync.histFailed)} ליגות לא נטענו` : ''}</p>` : ''}
${sync?.histError ? `<p class="sub">${esc(sync.histError)}</p>` : ''}
<h2 style="margin-top:14px">שינויים שזוהו בלוח (7 ימים)</h2>${table(changes, [r => ({ moved: 'שעה או תאריך', venue: 'אולם', 'moved+venue': 'מועד ואולם', removed: 'ירד מהלוח', result: 'תוצאות שנכנסו' }[r.kind] || r.kind), r => fmt(r.c)])}
${lastOk && !sync?.ok ? `<p class="sub">סנכרון תקין אחרון: ${when(lastOk.at)}. האפליקציה ממשיכה להציג את הנתונים ממנו.</p>` : ''}
</div>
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
