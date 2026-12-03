// 파토금지 공용 로직: 브라우저와 Pages Functions가 같은 코드를 씁니다.
// 날짜는 항상 'YYYY-MM-DD' 문자열(서울 기준 달력 날짜)로 다루고,
// 계산은 UTC 자정 타임스탬프로만 해서 시간대 때문에 하루 밀리지 않게 합니다.

export const WD = ['일', '월', '화', '수', '목', '금', '토'];
export const WD_LONG = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const DAY = 864e5;

export const LIMITS = { title: 60, name: 20, maxDays: 92, maxMembers: 60, time: 30, email: 254 };

export function parseYmd(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  const dt = new Date(t);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return t;
}
export const ymd = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (s, n) => ymd(parseYmd(s) + n * DAY);
export const weekday = (s) => new Date(parseYmd(s)).getUTCDay();
export const isWeekend = (s) => { const d = weekday(s); return d === 0 || d === 6; };
/** 서울(UTC+9, 서머타임 없음) 기준 오늘 */
export const seoulToday = (now = Date.now()) => ymd(now + 9 * 3600e3);
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / DAY);

export function datesInRange(start, end, weekends) {
  const s = parseYmd(start), e = parseYmd(end);
  if (s == null || e == null || e < s) return [];
  const out = [];
  for (let t = s; t <= e; t += DAY) {
    const d = new Date(t).getUTCDay();
    if (!weekends && (d === 0 || d === 6)) continue;
    out.push(ymd(t));
  }
  return out;
}

export function fmtDate(s, { year = false } = {}) {
  const [y, m, d] = s.split('-').map(Number);
  return `${year ? y + '년 ' : ''}${m}월 ${d}일`;
}
export const fmtShort = (s) => { const [, m, d] = s.split('-').map(Number); return `${m}/${d}(${WD[weekday(s)]})`; };

/**
 * 집계. 응답(responded)한 사람만 분모에 넣고, 불참(absent)·미응답(pending)은 뺍니다.
 * 후보 순서: 불가 인원 적은 순 → 선호표 많은 순 → 빠른 날짜 순.
 */
export function aggregate(room) {
  const dates = datesInRange(room.start, room.end, room.weekends);
  const members = room.members || [];
  const responders = members.filter((m) => m.status === 'responded');
  const byDate = dates.map((date) => {
    const unav = responders.filter((m) => m.unavailable.includes(date));
    const prefs = responders.filter((m) => m.preferences.includes(date) && !m.unavailable.includes(date));
    return {
      date,
      unavailableCount: unav.length,
      unavailableNames: unav.map((m) => m.name),
      available: responders.length - unav.length,
      prefCount: prefs.length,
    };
  });
  const ranked = responders.length
    ? [...byDate].sort((a, b) => a.unavailableCount - b.unavailableCount || b.prefCount - a.prefCount || (a.date < b.date ? -1 : 1))
    : [];
  const allAvailable = responders.length > 0 && byDate.some((d) => d.unavailableCount === 0);
  return {
    dates,
    byDate,
    map: new Map(byDate.map((d) => [d.date, d])),
    ranked,
    responderCount: responders.length,
    pendingCount: members.filter((m) => m.status === 'pending').length,
    absentCount: members.filter((m) => m.status === 'absent').length,
    noAllAvailable: responders.length > 0 && !allAvailable,
    prefVoters: responders.filter((m) => m.preferences.length > 0).length,
  };
}
