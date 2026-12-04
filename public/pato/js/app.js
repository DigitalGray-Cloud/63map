// 파토금지 프런트엔드 (빌드 없는 ES 모듈)
import { WD, WD_LONG, LIMITS, parseYmd, ymd, addDays, weekday, isWeekend, seoulToday, datesInRange, daysBetween, fmtDate, fmtShort, aggregate } from './core.js?v=20261204c';

const CFG = Object.assign({ basePath: '', apiBase: '', publicUrl: '', kakaoJsKey: '' }, window.PATO_CONFIG || {});
const API = CFG.apiBase ? `${String(CFG.apiBase).replace(/\/$/, '')}/api` : `${String(CFG.basePath || '').replace(/\/$/, '')}/api`;
const BASE = String(CFG.basePath || '').replace(/\/$/, '');
const main = document.getElementById('main');
const shareSlot = document.getElementById('share-slot');
const POLL_MS = 15000;

// ── 작은 도구들 ──────────────────────────────────────────
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}
// replaceChildren은 null을 'null' 글자로 바꾸므로 거르고 넣음
function fill(el, ...kids) { el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false)); }
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const sess = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch {} },
  del(k) { try { sessionStorage.removeItem(k); } catch {} },
};
let uid = 0;
const nextId = (p = 'x') => `${p}-${++uid}`;

const ICON = {
  talk: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7l-1 3.6c-.1.4.3.7.6.5l4.3-2.8c.5.1.9.1 1.4.1 5.5 0 10-3.6 10-8S17.5 3 12 3z"/></svg>',
  link: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>',
};
const icon = (name) => { const s = document.createElement('span'); s.innerHTML = ICON[name]; return s.firstChild; };

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

async function api(method, path, body, roomId) {
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const tok = roomId && store.get(`pato:admin:${roomId}`);
  if (tok) headers['x-pato-admin'] = tok;
  let res;
  try {
    res = await fetch(`${API}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, cache: 'no-store' });
  } catch {
    throw { code: 'network', message: '인터넷 연결을 확인해 주세요. 저장되지 않았어요.' };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { status: res.status, code: data.code || 'server', message: data.message || '잠시 문제가 생겼어요. 다시 시도해 주세요.', ...data };
  return data;
}

// ── 다이얼로그 (네이티브 <dialog>: 포커스 가둠·복귀) ─────────────
function openDialog(build) {
  return new Promise((resolve) => {
    const opener = document.activeElement;
    const titleId = nextId('dlg');
    const dlg = h('dialog', { 'aria-labelledby': titleId });
    let done = false;
    const close = (v) => {
      if (done) return; done = true;
      dlg.close(); dlg.remove();
      if (opener && opener.isConnected && opener.focus) opener.focus();
      resolve(v);
    };
    dlg.append(build(close, titleId));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(undefined); });
    document.body.append(dlg);
    dlg.showModal();
    const f = dlg.querySelector('[data-autofocus]');
    if (f) f.focus();
  });
}
function confirmDlg({ title, body, ok = '확인', cancel = '취소', danger = false }) {
  return openDialog((close, tid) => h('div', { class: 'dlg' },
    h('h2', { id: tid, text: title }),
    (Array.isArray(body) ? body : [body]).map((b) => (typeof b === 'string' ? h('p', { text: b }) : b)),
    h('div', { class: 'acts' },
      h('button', { class: 'btn', type: 'button', onclick: () => close(false) }, cancel),
      h('button', { class: `btn ${danger ? 'btn-primary' : 'btn-ink'}`, type: 'button', 'data-autofocus': true, onclick: () => close(true) }, ok)),
  )).then((v) => v === true);
}

// ── 파토맨 반응 스티커 ─────────────────────────────────────
const svgCache = new Map();
let mascotN = 0;
let activeSlot = null;
const MASCOT_IDS = ['date-lock', 'motion', 'shackle', 'legs', 'arms', 'calendar', 'expression'];
async function mascot(slot, name) {
  if (!slot) return;
  let txt = svgCache.get(name);
  if (!txt) {
    try { const r = await fetch(`${BASE}/brand/${name}.svg`); if (!r.ok) return; txt = await r.text(); svgCache.set(name, txt); } catch { return; }
  }
  if (!slot.isConnected) return;
  // 인스턴스마다 ID 격리 (같은 문서 안에서 SVG ID 충돌 방지)
  const n = ++mascotN;
  let s = txt;
  for (const id of MASCOT_IDS) s = s.split(`id="${id}"`).join(`id="${id}-m${n}"`).split(`#${id}{`).join(`#${id}-m${n}{`);
  s = s.replace(/<title>[\s\S]*?<\/title>/, '').replace('role="img"', 'aria-hidden="true" focusable="false"');
  // 같은 화면에서 동시에 두 마리가 움직이지 않게: 이전 것은 정지
  if (activeSlot && activeSlot !== slot) activeSlot.querySelector('style')?.remove();
  slot.innerHTML = s;
  activeSlot = slot;
}
const mascotSlot = (lg) => h('span', { class: `mascot${lg ? ' mascot-lg' : ''}`, 'aria-hidden': 'true' });

// ── 월간 파토맨: 'YYYY-MM-DD' 문자열의 월만 읽음(시차 영향 없음) ──
const monthOf = (d) => Number(String(parseYmd(d) != null ? d : seoulToday()).slice(5, 7));
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function seasonSrc(month, confirmedJump) {
  const mm = String(month).padStart(2, '0');
  return `${BASE}/brand/monthly/${mm}${confirmedJump && month === 12 ? '-confirmed' : ''}.svg`;
}
// 스티커는 <img>로 불러 내부 ID·CSS를 격리. 자산이 없으면 기본 파토맨으로 복귀
function setSeason(slot, month, { cls = '', jump = false } = {}) {
  if (!slot) return;
  const img = h('img', { src: seasonSrc(month, jump), alt: '', class: cls, decoding: 'async', draggable: 'false' });
  img.addEventListener('error', () => { img.onerror = null; if (!img.src.endsWith('/brand/date-lock.svg')) img.src = `${BASE}/brand/date-lock.svg`; }, { once: true });
  slot.classList.add('season');
  slot.replaceChildren(img);
}

// ── 마감 시각(서울) · 캘린더 파일 ──
const seoulLocal = (iso) => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 16); // 'YYYY-MM-DDTHH:MM'
const fmtDeadline = (iso) => { const l = seoulLocal(iso); return `${fmtShort(l.slice(0, 10))} ${l.slice(11)}`; };
// '오후 7시', '저녁 7시 30분', '19:00' 같은 자유 입력에서 시각 추출. 못 읽으면 종일 일정
function parseTime(s) {
  const m = String(s || '').match(/(오전|오후|저녁|밤|아침|낮|점심|새벽)?\s*(\d{1,2})\s*(?::\s*(\d{2})|시\s*(?:(\d{1,2})\s*분|(반))?)/);
  if (!m) return null;
  let hh = +m[2]; const mm = m[3] ? +m[3] : m[4] ? +m[4] : m[5] ? 30 : 0;
  if ((['오후', '저녁', '밤'].includes(m[1]) && hh < 12) || (['낮', '점심'].includes(m[1]) && hh < 6) || (!m[1] && !m[3] && hh < 8)) hh += 12;
  return hh < 24 && mm < 60 ? [hh, mm] : null;
}
function downloadIcs(S) {
  const r = S.room, url = roomUrl(S);
  const esc = (t) => String(t).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  const tm = parseTime(r.finalTime);
  const d = r.finalDate.replace(/-/g, '');
  const utc = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const st = tm && Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6), tm[0] - 9, tm[1]);
  const when = tm ? [`DTSTART:${utc(st)}`, `DTEND:${utc(st + 2 * 3600e3)}`] : [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(r.finalDate, 1).replace(/-/g, '')}`];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//63Map//pato//KO', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${S.id}-${r.revision}@pato.63map.com`, `DTSTAMP:${utc(Date.now())}`, ...when, `SUMMARY:${esc(r.title)}`,
    r.place ? `LOCATION:${esc(r.place)}` : null,
    `DESCRIPTION:${esc([r.finalTime ? `시간: ${r.finalTime}` : '', r.memo || '', url].filter(Boolean).join('\n'))}`, `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean);
  const a = h('a', { href: URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })), download: `${r.title.replace(/[\\/:*?"<>|]/g, '')}.ics` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('캘린더 파일을 받았어요. 열면 내 캘린더에 추가돼요.');
}

// ── 라우터 ───────────────────────────────────────────────
let pollTimer = null;
function route() {
  clearInterval(pollTimer); pollTimer = null;
  currentRoom = null;
  fill(shareSlot, );
  const path = location.pathname.slice(BASE.length) || '/';
  const m = path.match(/^\/r\/([A-Za-z0-9]{8,24})\/?$/);
  if (m) return roomPage(m[1]);
  return homePage();
}
window.addEventListener('popstate', route);
function go(path) { history.pushState(null, '', BASE + path); route(); window.scrollTo(0, 0); }

// ═════════════════════════ 홈 ═════════════════════════
function homePage() {
  document.title = '파토금지 | 언제 한번, 이번엔 날짜까지';
  const today = seoulToday();
  const f = { members: [] };
  const errs = h('div', { tabindex: '-1' });

  const title = h('input', { class: 'input', id: 'f-title', name: 'title', maxlength: String(LIMITS.title), placeholder: '예: 금요일 저녁 모임', autocomplete: 'off', required: true });
  const titleCount = h('span', { class: 'counter', 'aria-hidden': 'true', text: `0/${LIMITS.title}` });
  title.addEventListener('input', () => { titleCount.textContent = `${[...title.value].length}/${LIMITS.title}`; });
  const start = h('input', { class: 'input', id: 'f-start', type: 'date', value: today, min: today });
  const end = h('input', { class: 'input', id: 'f-end', type: 'date', value: addDays(today, 20), min: today });
  const customEnd = h('input', { type: 'checkbox', id: 'f-custom', role: 'switch' });
  const weekends = h('input', { type: 'checkbox', id: 'f-weekends', role: 'switch' });
  const endField = h('div', { class: 'field', hidden: true }, h('label', { for: 'f-end', text: '종료일' }), end);
  const periodSum = h('div', { class: 'period-sum', 'aria-live': 'polite' });
  const memberIn = h('input', { class: 'input', id: 'f-member', maxlength: String(LIMITS.name), placeholder: '이름 입력 후 추가', autocomplete: 'off', enterkeyhint: 'done' });
  const chips = h('div', { class: 'chips', role: 'list', 'aria-label': '미리 넣은 멤버' });
  const mail = h('input', { class: 'input', id: 'f-email', type: 'email', inputmode: 'email', autocomplete: 'email', placeholder: 'name@example.com', maxlength: String(LIMITS.email) });
  const mailOk = h('input', { type: 'checkbox', id: 'f-consent' });
  const mailConsent = h('label', { class: 'check', for: 'f-consent', hidden: true }, mailOk, h('span', { text: '날짜가 확정되면 이 주소로 안내 메일 1통 받기에 동의해요.' }));
  mail.addEventListener('input', () => { mailConsent.hidden = !mail.value.trim(); });
  const deadline = h('input', { class: 'input', id: 'f-deadline', type: 'datetime-local', min: seoulLocal(new Date().toISOString()) });

  function endVal() { return customEnd.checked ? end.value : (parseYmd(start.value) != null ? addDays(start.value, 20) : ''); }
  function updateSum() {
    endField.hidden = !customEnd.checked;
    const s = start.value, e = endVal();
    fill(periodSum, );
    if (parseYmd(s) == null || parseYmd(e) == null || e < s) { periodSum.append('기간을 확인해 주세요.'); return; }
    const n = datesInRange(s, e, weekends.checked).length;
    periodSum.append(h('span', { text: `${fmtShort(s)} ~ ${fmtShort(e)}` }), h('span', { class: 'tag', text: customEnd.checked ? '직접 지정' : '자동 3주' }),
      h('span', { class: 'tag', text: weekends.checked ? `주말 포함 ${n}일` : `평일 ${n}일` }));
  }
  [start, end].forEach((el) => el.addEventListener('change', updateSum));
  [customEnd, weekends].forEach((el) => el.addEventListener('change', () => { if (customEnd.checked && end.value < start.value) end.value = addDays(start.value, 20); updateSum(); }));
  customEnd.addEventListener('change', () => { end.classList.toggle('attn', customEnd.checked); if (customEnd.checked) end.focus(); });
  end.addEventListener('change', () => end.classList.remove('attn'));
  start.addEventListener('input', updateSum);
  // 개설 폼: 고른 시작일의 달 파토맨(FIG.01 자리)
  const figMini = h('span', { class: 'fig-season' }), figBig = h('span', { class: 'fig-season' });
  let shownMonth = 0;
  const syncSeason = () => { const m = monthOf(start.value); if (m === shownMonth) return; shownMonth = m; setSeason(figMini, m); setSeason(figBig, m); };
  ['input', 'change'].forEach((t) => start.addEventListener(t, syncSeason));
  syncSeason();

  function renderChips() {
    fill(chips, ...f.members.map((n, i) => h('span', { class: 'chip', role: 'listitem' }, n,
      h('button', { type: 'button', 'aria-label': `${n} 빼기`, onclick: () => { f.members.splice(i, 1); renderChips(); memberIn.focus(); } }, '×'))));
  }
  function addMember() {
    const n = memberIn.value.replace(/\s+/g, ' ').trim();
    if (!n) return;
    if (f.members.includes(n)) { toast(`‘${n}’은(는) 이미 있어요.`); return; }
    if (f.members.length >= LIMITS.maxMembers) { toast('멤버가 너무 많아요.'); return; }
    f.members.push(n); memberIn.value = ''; renderChips(); memberIn.focus();
  }
  memberIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addMember(); } });

  const submit = h('button', { class: 'btn btn-primary btn-block btn-lg', type: 'submit' }, '약속방 만들기');
  const form = h('form', { class: 'card form-card', novalidate: true },
    h('div', { class: 'form-head' }, h('h2', { text: '약속방 만들기' }), h('span', { text: 'FORM 01' })),
    errs,
    h('div', { class: 'field' }, h('label', { for: 'f-title' }, '약속 이름', titleCount), title),
    h('div', { class: 'field' }, h('label', { for: 'f-start', text: '시작일' }), start),
    h('div', { class: 'field' }, periodSum,
      h('div', { class: 'grid2 sw2' },
        h('label', { class: 'switch', for: 'f-custom' }, h('span', {}, '종료일 지정', h('br'), h('span', { class: 'opt', text: '끄면 3주' })), customEnd),
        h('label', { class: 'switch', for: 'f-weekends' }, h('span', {}, '주말 포함'), weekends))),
    endField,
    h('details', { class: 'more' }, h('summary', {}, '투표 마감 · 멤버 · 알림 메일 ', h('span', { class: 'opt', text: '(선택)' })),
    h('div', { class: 'field' },
      h('label', { for: 'f-deadline' }, '투표 마감 시각 ', h('span', { class: 'opt', text: '(선택)' })), deadline,
      h('p', { class: 'hint', text: '이 시각이 지나면 1차(못 가는 날)가 자동으로 마감되고 선호 투표로 넘어가요.' })),
    h('div', { class: 'field' },
      h('label', { for: 'f-member' }, '멤버 ', h('span', { class: 'opt', text: '(선택 · 나중에 각자 이름을 써도 돼요)' })),
      h('div', { class: 'row' }, h('div', { class: 'grow' }, memberIn), h('button', { class: 'btn', type: 'button', onclick: addMember }, '추가')),
      chips),
    h('div', { class: 'field' },
      h('label', { for: 'f-email' }, '확정 알림 메일 ', h('span', { class: 'opt', text: '(선택 · 방장만)' })),
      mail, mailConsent,
      h('p', { class: 'hint', text: '날짜를 확정하면 이 주소로 메일이 가요. 다른 사람에게는 보이지 않고, 확정 30일 뒤 지워져요.' }))),
    submit,
  );
  updateSum();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (memberIn.value.trim()) addMember();
    const problems = [];
    const t = title.value.trim();
    [title, start, end].forEach((el) => el.removeAttribute('aria-invalid'));
    if (!t) problems.push(['f-title', '약속 이름을 입력해 주세요.']);
    if (parseYmd(start.value) == null) problems.push(['f-start', '시작일을 골라 주세요.']);
    else if (start.value < today) problems.push(['f-start', '시작일은 오늘 이후로 골라 주세요.']);
    const ev = endVal();
    if (customEnd.checked && (parseYmd(ev) == null || ev < start.value)) problems.push(['f-end', '종료일이 시작일보다 빨라요.']);
    else if (customEnd.checked && daysBetween(start.value, ev) + 1 > LIMITS.maxDays) problems.push(['f-end', `기간은 최대 ${LIMITS.maxDays}일까지예요.`]);
    else if (!problems.length && datesInRange(start.value, ev, weekends.checked).length === 0) problems.push(['f-weekends', '이 기간에는 평일이 없어요. 주말 포함을 켜 주세요.']);
    const em = mail.value.trim();
    if (deadline.value && seoulLocal(new Date().toISOString()) >= deadline.value) problems.push(['f-deadline', '마감 시각은 지금 이후로 정해 주세요.']);
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) problems.push(['f-email', '이메일 주소를 확인해 주세요.']);
    else if (em && !mailOk.checked) problems.push(['f-consent', '메일을 받으려면 동의에 체크해 주세요.']);
    if (problems.length) return showErrors(problems);
    submit.disabled = true; submit.textContent = '만드는 중…';
    try {
      const res = await api('POST', '/rooms', { title: t, start: start.value, end: customEnd.checked ? ev : undefined, weekends: weekends.checked, members: f.members, email: mail.value.trim() || undefined, consent: mailOk.checked, deadline: deadline.value || undefined });
      store.set(`pato:admin:${res.id}`, res.adminToken);
      sess.set(`pato:fresh:${res.id}`, res.adminToken);
      go(`/r/${res.id}`);
    } catch (err) {
      const map = { title: 'f-title', start: 'f-start', end: customEnd.checked ? 'f-end' : 'f-start', email: 'f-email', consent: 'f-consent', deadline: 'f-deadline' };
      showErrors([[map[err.field] || 'f-title', err.message]]);
      submit.disabled = false; submit.textContent = '약속방 만들기';
    }
  });
  function showErrors(list) {
    for (const [id] of list) { const el = document.getElementById(id); el?.setAttribute('aria-invalid', 'true'); const dt = el?.closest('details'); if (dt) dt.open = true; }
    fill(errs, h('div', { class: 'errsum', role: 'alert' }, h('h3', { text: `확인할 것 ${list.length}개` }),
      h('ul', {}, list.map(([id, msg]) => h('li', {}, h('a', { href: `#${id}`, onclick: (ev) => { ev.preventDefault(); document.getElementById(id)?.focus(); } }, msg))))));
    errs.focus();
  }

  fill(main, 
    h('section', { class: 'hero' },
      h('div', {},
        h('div', { class: 'hero-top' },
          h('div', {},
            h('p', { class: 'kicker', text: '약속 편집부 / 창간호' }),
            h('h1', { class: 'display' }, '언제 한번,', h('br'), h('em', { text: '이번엔 날짜까지.' })),
            h('p', { class: 'lede', text: '못 가는 날만 모으면, 만나는 날이 남아요.' })),
          h('div', { class: 'fig-mini', 'aria-hidden': 'true' }, figMini)),
        form,
        h('ol', { class: 'steps' },
          h('li', {}, h('b', { text: '01' }), h('div', {}, h('h3', { text: '못 가는 날 찍기' }), h('p', { text: '링크를 받은 사람마다 안 되는 날만 눌러요.' }))),
          h('li', {}, h('b', { text: '02' }), h('div', {}, h('h3', { text: '남은 날 중 고르기' }), h('p', { text: '마감하면 남은 날에 선호표를 모아요.' }))),
          h('li', {}, h('b', { text: '03' }), h('div', {}, h('h3', { text: '날짜 잠그기' }), h('p', { text: '방장이 확정하면 그날로 잠가요.' }))))),
      h('figure', { class: 'figure' },
        h('span', { class: 'sr-only', text: '약속을 지키는 파토맨: 달력 모양 자물쇠 캐릭터' }), figBig,
        h('figcaption', { text: 'FIG. 01 / 파토맨' }))),
  );
}

// ═════════════════════════ 약속방 ═════════════════════════
function roomPage(id) {
  const S = {
    id, room: null, agg: null, isAdmin: false, today: seoulToday(), notification: null,
    me: store.get(`pato:me:${id}`), draft: null, pref: null, els: {}, stage: null, snap: '',
  };
  // 관리 복구 링크(#admin=...)로 들어오면 이 브라우저에 보관하고 주소에서 지움
  const hm = location.hash.match(/^#admin=([A-Za-z0-9_-]{20,100})$/);
  if (hm) { store.set(`pato:admin:${id}`, hm[1]); history.replaceState(null, '', location.pathname); toast('이 브라우저에 방장 권한을 복구했어요.'); }

  fill(main, h('p', { class: 'empty', role: 'status', text: '약속방 여는 중…' }));
  buildShare(S);
  if (CFG.kakaoJsKey) loadKakao();

  const load = async (initial) => {
    let data;
    try { data = await api('GET', `/rooms/${id}`, undefined, id); } catch (e) {
      if (initial) {
        if (e.status === 404) return notFound();
        fill(main, h('div', { class: 'empty' }, h('p', { text: e.message }), h('button', { class: 'btn', type: 'button', onclick: () => load(true) }, '다시 불러오기')));
      }
      return false;
    }
    const snap = JSON.stringify([data.room, data.isAdmin, data.notification]);
    const changed = snap !== S.snap;
    S.snap = snap;
    const prevStage = S.room?.stage;
    S.room = data.room; S.isAdmin = data.isAdmin; S.today = data.today || S.today; S.notification = data.notification || null;
    S.agg = aggregate(S.room);
    if (S.me && !S.room.members.some((m) => m.id === S.me)) { S.me = null; store.del(`pato:me:${id}`); }
    if (initial || prevStage !== S.room.stage) { syncDrafts(S, true); renderRoom(S); if (!initial) toast(stageToast(S.room.stage)); return true; }
    if (changed) { syncDrafts(S, false); refreshParts(S); }
    return true;
  };
  S.reload = () => load(false);
  load(true).then((ok) => {
    if (!ok || !S.room) return;
    const fresh = sess.get(`pato:fresh:${id}`);
    if (fresh) { sess.del(`pato:fresh:${id}`); showAdminLink(S, fresh); }
  });

  pollTimer = setInterval(() => { if (document.visibilityState === 'visible') load(false); }, POLL_MS);
}
const stageToast = (st) => (st === 'preference' ? '1차가 마감됐어요. 이제 선호 투표예요.' : st === 'collecting' ? '1차가 다시 열렸어요.' : '약속이 확정됐어요!');

// 포커스 복귀·재방문 시 즉시 최신 집계
let currentRoom = null;
function onWake() { if (document.visibilityState === 'visible' && currentRoom?.reload) currentRoom.reload(); }
document.addEventListener('visibilitychange', onWake);
window.addEventListener('focus', onWake);
window.addEventListener('beforeunload', (e) => {
  if (currentRoom && (currentRoom.draft?.dirty || currentRoom.pref?.dirty)) { e.preventDefault(); e.returnValue = ''; }
});

function notFound() {
  document.title = '파토금지 | 약속방을 찾을 수 없어요';
  fill(shareSlot, );
  fill(main, h('div', { class: 'empty' },
    h('img', { src: `${BASE}/brand/date-lock.svg`, alt: '', width: '160', height: '150' }),
    h('h1', { class: 'room-title', text: '약속방을 찾을 수 없어요' }),
    h('p', { text: '주소가 정확한지 확인해 주세요. 링크가 잘렸을 수도 있어요.' }),
    h('a', { class: 'btn btn-primary', href: `${BASE}/`, onclick: (e) => { e.preventDefault(); go('/'); } }, '새 약속방 만들기')));
}

// ── 초안(편집 중인 응답) 동기화 ──
const emptyDraft = () => ({ memberId: null, name: '', rev: null, status: 'responded', set: new Set(), dirty: false });
function draftFrom(m) { return { memberId: m.id, name: m.name, rev: m.rev, status: m.status === 'absent' ? 'absent' : 'responded', wasStatus: m.status, set: new Set(m.unavailable), dirty: false }; }
function syncDrafts(S, reset) {
  currentRoom = S;
  const byId = new Map(S.room.members.map((m) => [m.id, m]));
  // 1차 초안
  if (reset || !S.draft) {
    const mine = S.me && byId.get(S.me);
    S.draft = mine ? draftFrom(mine) : emptyDraft();
  } else if (S.draft.memberId) {
    const m = byId.get(S.draft.memberId);
    if (!m) { toast(`‘${S.draft.name}’님의 응답이 다른 화면에서 삭제됐어요.`); S.draft = emptyDraft(); }
    else if (!S.draft.dirty) S.draft = draftFrom(m);
  }
  // 2차 초안
  const voters = S.room.members.filter((m) => m.status === 'responded');
  if (reset || !S.pref) {
    const mine = S.me && voters.find((m) => m.id === S.me);
    S.pref = mine ? { memberId: mine.id, rev: mine.rev, set: new Set(mine.preferences), dirty: false } : null;
  } else if (S.pref) {
    const m = byId.get(S.pref.memberId);
    if (!m || m.status !== 'responded') { S.pref = null; }
    else if (!S.pref.dirty) S.pref = { memberId: m.id, rev: m.rev, set: new Set(m.preferences), dirty: false };
  }
}

// ── 공유 버튼: 세 단계 모두 마스트헤드의 같은 자리 ──
function buildShare(S) {
  const invite = h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => inviteKakao(S) }, icon('talk'), '카톡으로 초대');
  const copy = h('button', { class: 'btn btn-sm', type: 'button', 'aria-label': '링크 복사', onclick: () => copyLink(roomUrl(S)) }, icon('link'), h('span', { class: 'btn-label-long', text: '링크 ' }), '복사');
  fill(shareSlot, invite, copy);
}
const publicBase = () => (CFG.publicUrl ? String(CFG.publicUrl).replace(/\/$/, '') : `${location.origin}${BASE}`);
const roomUrl = (S) => `${publicBase()}/r/${S.id}`;
let kakaoLoading = null;
function loadKakao() {
  if (kakaoLoading) return kakaoLoading;
  kakaoLoading = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js';
    s.crossOrigin = 'anonymous';
    s.onload = () => { try { if (!window.Kakao.isInitialized()) window.Kakao.init(CFG.kakaoJsKey); resolve(true); } catch { resolve(false); } };
    s.onerror = () => resolve(false);
    document.head.append(s);
  });
  return kakaoLoading;
}
async function inviteKakao(S) {
  const url = roomUrl(S);
  const r = S.room;
  const confirmed = r?.stage === 'confirmed';
  const title = `[파토금지] ${r?.title || '약속방'}`;
  const desc = confirmed
    ? `확정: ${[`${fmtDate(r.finalDate)}(${WD[weekday(r.finalDate)]})`, r.finalTime, r.place].filter(Boolean).join(' · ')}`
    : `안 되는 날만 찍어 주세요.${r?.stage === 'collecting' && r.deadline ? ` (${fmtDeadline(r.deadline)} 마감)` : ''}`;
  // 사용자 탭 이벤트 안에서 공식 공유 API 호출 (SDK가 미리 로드·초기화된 경우)
  if (CFG.kakaoJsKey && window.Kakao?.isInitialized?.() && window.Kakao.Share) {
    try {
      window.Kakao.Share.sendDefault({
        objectType: 'feed',
        content: { title, description: desc, imageUrl: `${publicBase()}/brand/share-poster.png`, imageWidth: 1200, imageHeight: 630, link: { mobileWebUrl: url, webUrl: url } },
        buttons: [{ title: confirmed ? '날짜 확인하기' : '안 되는 날 찍기', link: { mobileWebUrl: url, webUrl: url } }],
      });
      return;
    } catch { /* 아래로 대체 */ }
  }
  const touch = matchMedia('(pointer: coarse)').matches;
  if (navigator.share && touch) {
    try { await navigator.share({ title, text: desc, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  await copyLink(url, '링크를 복사했어요. 카톡 채팅방에 붙여 넣어 주세요.');
}
async function copyLink(url, msg = '링크를 복사했어요.') {
  try { await navigator.clipboard.writeText(url); toast(msg); return; } catch { /* 직접 복사로 대체 */ }
  openDialog((close, tid) => {
    const inp = h('input', { class: 'input', readonly: true, value: url, 'aria-label': '약속방 링크', 'data-autofocus': true, onfocus: (e) => e.target.select() });
    return h('div', { class: 'dlg' }, h('h2', { id: tid, text: '링크를 직접 복사해 주세요' }),
      h('p', { text: '자동 복사가 막혀 있어요. 아래 주소를 길게 눌러 복사해 주세요.' }), inp,
      h('div', { class: 'acts' }, h('button', { class: 'btn btn-ink', type: 'button', onclick: () => close() }, '닫기')));
  });
}

function showAdminLink(S, token) {
  const link = `${roomUrl(S)}#admin=${token}`;
  openDialog((close, tid) => {
    const inp = h('input', { class: 'input', readonly: true, value: link, 'aria-label': '관리 링크', onfocus: (e) => e.target.select() });
    return h('div', { class: 'dlg' },
      h('h2', { id: tid, text: '약속방이 만들어졌어요' }),
      h('p', { text: '이 브라우저에는 방장 권한이 저장돼 있어요. 다른 기기에서 날짜를 확정하려면 아래 관리 링크를 따로 보관해 두세요.' }),
      h('p', { class: 'notice warn' }, h('strong', { text: '관리 링크는 지금 한 번만 보여 드려요.' }), '친구에게는 이 링크 말고 ‘카톡으로 초대’나 ‘링크 복사’로 참가 링크를 보내 주세요.'),
      h('div', { class: 'copybox' }, inp, h('button', { class: 'btn', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(link); toast('관리 링크를 복사했어요. 안전한 곳에 보관하세요.'); } catch { inp.focus(); } } }, '복사')),
      h('div', { class: 'acts' }, h('button', { class: 'btn btn-primary', type: 'button', 'data-autofocus': true, onclick: () => close() }, '확인했어요')));
  });
}

// ── 방 렌더링 ──
function renderRoom(S) {
  const r = S.room;
  document.title = `${r.title} | 파토금지`;
  S.els = {};
  const stageIdx = { collecting: 0, preference: 1, confirmed: 2 }[r.stage];
  const steps = ['1 못 가는 날', '2 선호 투표', '3 확정'];
  const periodLabel = `${fmtShort(r.start)} ~ ${fmtShort(r.end)} · ${r.weekends ? '주말 포함' : '평일만'}`;
  const helloSlot = mascotSlot(true);
  const heads = { collecting: '못 가는 날만 찍어 주세요.', preference: '남은 날 중 언제가 제일 좋아요?', confirmed: '약속이 확정됐어요.' };

  const head = h('section', { class: 'room-head' },
    h('h1', { class: 'room-title', text: r.title }),
    h('div', { class: 'head-row' },
    h('ol', { class: 'stepper', 'aria-label': '진행 단계' }, steps.map((s, i) => h('li', { class: i < stageIdx ? 'done' : '', 'aria-current': i === stageIdx ? 'step' : null, text: s }))),
    h('button', { class: 'period-btn', type: 'button', disabled: r.stage === 'confirmed', 'aria-label': `약속 기간 ${periodLabel}${r.stage === 'confirmed' ? '' : ', 눌러서 수정'}`, onclick: () => editPeriod(S) },
      h('span', { text: periodLabel }), r.stage !== 'confirmed' ? h('span', { class: 'pen', 'aria-hidden': 'true', text: '수정' }) : null),
    r.stage === 'collecting' && r.deadline ? h('span', { class: 'deadline', title: '이 시각에 1차가 자동 마감돼요' }, `⏰ ${fmtDeadline(r.deadline)} 마감`) : null),
    r.stage !== 'confirmed' ? h('div', { class: 'say' }, h('h2', { text: heads[r.stage] })) : null,
    r.stage !== 'confirmed' ? helloSlot : null,
  );

  const primary = r.stage === 'collecting' ? buildCollecting(S) : r.stage === 'preference' ? buildPreference(S) : buildConfirmed(S);
  const side = h('aside', { class: 'side', 'aria-label': '집계와 명단' });
  S.els.side = side;
  S.els.rosterBox = h('section', { class: 'roster-top', 'aria-labelledby': 'roster-h' });
  fill(main, head, S.els.rosterBox, h('div', { class: 'layout' }, h('div', {}, primary), side));
  renderSide(S);

  // 방 첫 입장 인사 (세션당 1회)
  if (r.stage !== 'confirmed') {
    const k = `pato:hello:${S.id}`;
    const month = monthOf(r.start);
    if (!sess.get(k)) {
      sess.set(k, '1'); mascot(helloSlot, 'hello');
      setTimeout(() => { if (helloSlot.isConnected) setSeason(helloSlot, month, { cls: 'float' }); }, reduceMotion() ? 0 : 1100);
    } else setSeason(helloSlot, month, { cls: 'float' });
  }
  S.renderedRev = r.revision;
}
function refreshParts(S) {
  if (S.room.stage === 'collecting' && S.els.cal) { renderCalendar(S); renderSavebar(S); renderWho(S); }
  if (S.room.stage === 'preference' && S.els.voters) { renderVoters(S); renderPrefCal(S); }
  if (S.room.stage === 'confirmed') { if (S.renderedRev !== S.room.revision) renderRoom(S); return; }
  renderSide(S);
}

// ── 달력 ──
function buildCalendar(S, { mode, selected = new Set(), blocked = new Set(), onToggle, label }) {
  const r = S.room, agg = S.agg;
  const cols = r.weekends ? 7 : 5;
  const order = r.weekends ? [1, 2, 3, 4, 5, 6, 0] : [1, 2, 3, 4, 5];
  const grid = h('div', { class: `cal c${cols}`, role: 'group', 'aria-label': label });
  for (const d of order) grid.append(h('div', { class: `wd${d === 0 ? ' sun' : ''}`, 'aria-hidden': 'true', text: WD[d] }));
  let t = parseYmd(r.start);
  t -= ((new Date(t).getUTCDay() + 6) % 7) * 864e5; // 그 주 월요일부터
  const endT = parseYmd(r.end);
  let lastMonth = null;
  while (t <= endT) {
    const week = order.map((d) => ymd(t + ((d + 6) % 7) * 864e5));
    const inWeek = week.filter((ds) => ds >= r.start && ds <= r.end);
    const firstMonth = inWeek[0]?.slice(0, 7);
    if (firstMonth && firstMonth !== lastMonth) {
      const [y, m] = firstMonth.split('-').map(Number);
      grid.append(h('div', { class: `month${m === 12 ? ' dec' : ''}`, 'aria-hidden': 'true' }, h('b', { text: `${m}월` }), h('span', { text: `${y}` })));
      lastMonth = firstMonth;
    }
    for (const ds of week) {
      if (ds < r.start || ds > r.end) { grid.append(h('div', { class: 'void', 'aria-hidden': 'true' })); continue; }
      grid.append(dayCell(S, ds, { mode, selected, blocked, onToggle }));
      const mo = ds.slice(0, 7);
      if (mo !== lastMonth) lastMonth = mo;
    }
    t += 7 * 864e5;
  }
  return grid;
}
function dayCell(S, ds, { mode, selected, blocked, onToggle }) {
  const st = S.agg.map.get(ds);
  const [, m, d] = ds.split('-').map(Number);
  const isSel = selected.has(ds);
  const isBlocked = blocked.has(ds);
  const isFinal = S.room.finalDate === ds;
  const readonly = mode === 'readonly';
  let small = '';
  const parts = [`${m}월 ${d}일 ${WD_LONG[weekday(ds)]}`];
  if (mode === 'unav') {
    small = isSel ? '× 불가' : st.unavailableCount ? `불가 ${st.unavailableCount}` : '';
    parts.push(`불가 ${st.unavailableCount}명`);
    if (isSel) parts.push('내가 불가로 선택함');
  } else if (mode === 'pref') {
    small = isBlocked ? '불가' : isSel ? '★ 선택' : st.prefCount ? `★${st.prefCount}` : '';
    parts.push(`선호 ${st.prefCount}표`, `가능 ${st.available}명`);
    if (isBlocked) parts.push('안 된다고 한 날이라 고를 수 없음');
  } else {
    small = isFinal ? '확정' : st.unavailableCount ? `불가 ${st.unavailableCount}` : '';
    if (isFinal) parts.push('확정된 날짜');
  }
  const cls = ['day', `mode-${mode}`];
  if (ds === S.today) cls.push('today');
  if (isBlocked) cls.push('blocked');
  if (isFinal) cls.push('final');
  if (readonly) cls.push('readonly');
  const label = d === 1 ? `${m}/${d}` : String(d);
  if (readonly) {
    return h('div', { class: cls.join(' '), role: 'img', 'aria-label': parts.join(', ') }, h('span', { class: 'n', text: label }), h('span', { class: 's', text: small }));
  }
  return h('button', {
    class: cls.join(' '), type: 'button', 'data-date': ds,
    'aria-pressed': isBlocked ? null : String(isSel), 'aria-disabled': isBlocked ? 'true' : null, 'aria-label': parts.join(', '),
    onclick: () => onToggle(ds),
  }, h('span', { class: 'n', 'aria-hidden': 'true', text: label }), h('span', { class: 's', 'aria-hidden': 'true', text: small }));
}
function swapKeepFocus(container, build) {
  const ae = document.activeElement;
  const focusDate = ae && container.contains(ae) ? ae.getAttribute('data-date') : null;
  fill(container, build());
  if (focusDate) container.querySelector(`[data-date="${focusDate}"]`)?.focus();
}
function firstPick(S, slot) {
  const k = `pato:pick:${S.id}`;
  if (sess.get(k)) return;
  sess.set(k, '1');
  mascot(slot, 'pick');
}
const legend = (items) => h('ul', { class: 'legend', 'aria-hidden': 'true' }, items.map(([style, txt]) => h('li', {}, h('i', { style }), txt)));

// ═════════ 1차: 못 가는 날 ═════════
function buildCollecting(S) {
  const E = S.els;
  E.who = h('div');
  E.cal = h('div');
  E.cnt = h('span', { class: 'cnt', 'aria-live': 'polite' });
  E.pickSlot = mascotSlot();
  E.sum = h('div', { class: 'sum' });
  E.saveBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => saveResponse(S, 'responded') });
  E.status = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const one = S.agg.dates.length === 1;
  E.one = one;
  // 하루짜리 번개: 달력 없이 돼요/안돼요 한 번에 저장
  const quick = one
    ? h('div', { class: 'quick q2', role: 'group', 'aria-label': `${fmtShort(S.agg.dates[0])} 되는지 고르기` },
      E.yes = h('button', { class: 'btn btn-go btn-lg', type: 'button', onclick: () => { S.draft.set.clear(); S.draft.status = 'responded'; S.draft.dirty = true; saveResponse(S, 'responded'); } }, '돼요'),
      E.no = h('button', { class: 'btn btn-no btn-lg', type: 'button', onclick: () => { S.draft.set = new Set(S.agg.dates); S.draft.status = 'responded'; S.draft.dirty = true; saveResponse(S, 'responded'); } }, '안돼요'))
    : h('div', { class: 'quick', role: 'group', 'aria-label': '한 번에 고르기' },
      h('button', { class: 'btn btn-go', type: 'button', onclick: () => { S.draft.set.clear(); S.draft.status = 'responded'; touchDraft(S); } }, '다 돼요'),
      h('button', { class: 'btn btn-warn', type: 'button', onclick: () => { S.draft.set = new Set(S.agg.dates); S.draft.status = 'responded'; touchDraft(S); firstPick(S, E.pickSlot); } }, '다 안돼요'),
      h('button', { class: 'btn btn-absent', type: 'button', onclick: () => markAbsent(S) }, '이번 모임 불참'));
  const card = h('section', { class: `card${one ? ' one-day' : ''}`, 'aria-label': '내 응답' },
    E.who, quick,
    h('div', { class: `cal-head${monthOf(S.room.start) === 12 ? ' snow' : ''}`, hidden: one }, h('h3', { id: 'cal-title', text: '못 가는 날' }), E.pickSlot, E.cnt),
    one ? null : h('div', { class: monthOf(S.room.start) === 12 ? 'snowy' : '' }, E.cal),
    one ? null : legend([['background:var(--orange)', '내가 못 가는 날'], ['background:var(--card)', '숫자 = 못 가는 사람 수']]),
    one ? E.status : null,
    one ? null : h('div', { class: 'savebar' }, h('div', { class: 'sum-wrap' }, E.status, E.sum), E.saveBtn));
  renderWho(S); renderCalendar(S); renderSavebar(S);
  return card;
}
function touchDraft(S) { S.draft.dirty = true; renderCalendar(S); renderSavebar(S); }
function renderWho(S) {
  const d = S.draft, E = S.els;
  const active = document.activeElement;
  if (E.nameInput && active === E.nameInput && !d.memberId) return; // 입력 중이면 건드리지 않음
  if (d.memberId) {
    const isMe = d.memberId === S.me;
    fill(E.who, h('div', { class: 'whoami' },
      h('span', {}, h('span', { text: `${d.name}님` }), ' ', h('span', { class: 'lock', text: isMe ? '(내 응답 · 이름은 잠겨요)' : '(대신 고치는 중 · 이름은 잠겨요)' })),
      h('span', { style: 'margin-left:auto;display:flex;gap:4px;flex-wrap:wrap' },
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => cancelEdit(S) }, d.dirty ? '편집 취소' : '다른 이름으로'),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => deleteMember(S, d.memberId) }, '삭제'))),
      d.status === 'absent' ? h('p', { class: 'notice', style: 'margin-top:10px' }, '이번 모임 ', h('strong', { style: 'display:inline', text: '불참' }), '으로 저장돼 있어요. 날짜를 고르고 저장하면 참여로 바뀌어요.') : null);
    E.nameInput = null;
  } else {
    const inp = E.nameInput || h('input', { class: 'input', id: 'who-name', maxlength: String(LIMITS.name), placeholder: '내 이름 (예: 하나)', autocomplete: 'off', enterkeyhint: 'done' });
    inp.oninput = () => { inp.removeAttribute('aria-invalid'); E.nameErr.textContent = ''; };
    E.nameInput = inp;
    E.nameErr = E.nameErr || h('p', { class: 'err', id: 'who-err', 'aria-live': 'assertive' });
    inp.setAttribute('aria-describedby', 'who-err who-hint');
    fill(E.who, h('div', { class: 'field', style: 'margin:0' },
      h('label', { for: 'who-name', text: '내 이름' }), inp, E.nameErr,
      h('p', { class: 'hint', id: 'who-hint', text: S.room.members.length ? '이미 명단에 있으면 위 명단에서 이름을 눌러 주세요.' : E.one ? '첫 응답이에요! 이름을 쓰고 돼요·안돼요를 눌러 주세요.' : '첫 응답이에요! 이름을 쓰고 못 가는 날을 눌러 주세요.' })));
  }
}
function renderCalendar(S) {
  const d = S.draft;
  swapKeepFocus(S.els.cal, () => buildCalendar(S, {
    mode: 'unav', selected: d.status === 'absent' && !d.dirty ? new Set() : d.set, label: '못 가는 날 달력. 누르면 불가로 표시돼요.',
    onToggle: (ds) => {
      if (d.set.has(ds)) d.set.delete(ds); else d.set.add(ds);
      d.status = 'responded';
      firstPick(S, S.els.pickSlot);
      touchDraft(S);
    },
  }));
  S.els.cnt.textContent = `불가 ${d.status === 'absent' && !d.dirty ? 0 : d.set.size}일`;
  S.els.cal.firstChild?.classList.toggle('all-ok', d.status === 'responded' && d.set.size === 0 && (d.dirty || !!d.memberId));
}
function renderSavebar(S) {
  const d = S.draft, E = S.els;
  const n = d.set.size;
  fill(E.sum, d.status === 'absent' && !d.dirty ? '불참으로 저장됨' : n === 0 ? '못 가는 날 없음 · 다 돼요' : `못 가는 날 ${n}일 선택`);
  E.saveBtn.textContent = d.memberId ? '수정 완료' : '저장';
  if (E.one) {
    const saved = d.memberId && !d.dirty && d.status === 'responded';
    E.yes.setAttribute('aria-pressed', String(saved && d.set.size === 0));
    E.no.setAttribute('aria-pressed', String(saved && d.set.size > 0));
  }
}
function setStatus(S, kind, text, mascotName) {
  const el = S.els.status;
  if (!el) return;
  el.className = `status ${kind === 'bad' ? 'bad' : 'ok'}`;
  const slot = mascotName ? mascotSlot() : null;
  fill(el, kind === 'busy' ? h('span', { class: 'spin', 'aria-hidden': 'true' }) : null, slot, h('span', { text }));
  if (slot) mascot(slot, mascotName);
}
function busy(S, on) {
  for (const b of [S.els.saveBtn]) if (b) { b.disabled = on; b.setAttribute('aria-busy', String(on)); }
}

async function saveResponse(S, status) {
  const d = S.draft, E = S.els;
  let name = d.name;
  if (!d.memberId) {
    name = (E.nameInput?.value || '').replace(/\s+/g, ' ').trim();
    if (!name) {
      E.nameInput.setAttribute('aria-invalid', 'true');
      E.nameErr.textContent = status === 'absent' ? '누가 불참하는지 이름을 먼저 입력해 주세요.' : '이름을 먼저 입력해 주세요.';
      E.nameInput.focus();
      setStatus(S, 'bad', '저장하지 못했어요: 이름이 비어 있어요.');
      return;
    }
  }
  busy(S, true);
  setStatus(S, 'busy', '저장 중…');
  try {
    const res = await api('POST', `/rooms/${S.id}/responses`, { memberId: d.memberId || undefined, rev: d.rev, name, status, unavailable: status === 'absent' ? [] : [...d.set] }, S.id);
    if (!S.me || S.me === d.memberId || !d.memberId) { S.me = res.memberId; store.set(`pato:me:${S.id}`, res.memberId); }
    await S.reload();
    const m = S.room.members.find((x) => x.id === res.memberId);
    if (m) S.draft = draftFrom(m);
    if (S.room.stage === 'collecting') { renderWho(S); renderCalendar(S); renderSavebar(S); renderSide(S); }
    setStatus(S, 'ok', status === 'absent' ? `‘${name}’님을 불참으로 저장했어요. 명단에는 남아요.` : '저장했어요! 다른 사람 화면에도 곧 보여요.', 'saved');
  } catch (e) {
    if (e.code === 'name_taken') {
      setStatus(S, 'bad', e.message);
      if (e.memberId) S.els.status.append(h('button', { class: 'btn btn-sm', type: 'button', onclick: () => startEdit(S, e.memberId) }, '그 이름 응답 고치기'));
    } else if (e.code === 'conflict' || e.code === 'member_gone' || e.code === 'out_of_range') {
      const keep = new Set(d.set);
      await S.reload();
      if (S.draft.memberId && S.room.stage === 'collecting') {
        const m = S.room.members.find((x) => x.id === S.draft.memberId);
        if (m) { S.draft.rev = m.rev; S.draft.set = new Set([...keep].filter((x) => S.agg.dates.includes(x))); S.draft.dirty = true; renderCalendar(S); renderSavebar(S); }
      }
      setStatus(S, 'bad', `${e.message} 내 선택은 남겨 뒀어요. 확인하고 다시 저장해 주세요.`);
    } else if (e.code === 'stage' || e.code === 'confirmed') {
      await S.reload();
      toast(e.message);
    } else {
      setStatus(S, 'bad', `저장하지 못했어요. ${e.message}`);
    }
  } finally { busy(S, false); }
}
async function markAbsent(S) {
  const d = S.draft;
  const name = d.memberId ? d.name : (S.els.nameInput?.value || '').trim();
  if (!name) return saveResponse(S, 'absent');
  const ok = await confirmDlg({ title: '이번 모임 불참', body: [`‘${name}’님을 이번 모임 불참으로 저장할까요?`, '명단에는 남고, 날짜 집계와 선호 투표에서만 빠져요. 나중에 다시 바꿀 수 있어요.'], ok: '불참으로 저장' });
  if (ok) saveResponse(S, 'absent');
}
async function startEdit(S, memberId) {
  const m = S.room.members.find((x) => x.id === memberId);
  if (!m) return;
  if (S.draft.dirty && S.draft.memberId !== memberId) {
    if (!(await confirmDlg({ title: '편집 중인 내용이 있어요', body: '저장하지 않은 선택은 사라져요. 다른 사람으로 바꿀까요?', ok: '바꾸기' }))) return;
  }
  if (m.id !== S.me && m.status !== 'pending') {
    if (!(await confirmDlg({ title: '다른 사람 응답 고치기', body: [`‘${m.name}’님의 응답을 대신 고칠까요?`, '파토금지는 누구나 서로의 응답을 고칠 수 있어요. 본인에게 확인한 내용만 바꿔 주세요.'], ok: `${m.name}님 응답 고치기` }))) return;
  }
  S.draft = draftFrom(m);
  renderWho(S); renderCalendar(S); renderSavebar(S); renderSide(S);
  setStatus(S, 'ok', m.status === 'pending' ? `‘${m.name}’님, 못 가는 날을 눌러 주세요.` : `‘${m.name}’님 응답을 고치는 중이에요.`);
  S.els.cal.querySelector('.day')?.focus({ preventScroll: true });
  S.els.who.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
async function cancelEdit(S) {
  if (S.draft.dirty) {
    const m = S.room.members.find((x) => x.id === S.draft.memberId);
    if (m) { S.draft = draftFrom(m); renderWho(S); renderCalendar(S); renderSavebar(S); setStatus(S, 'ok', '편집을 취소하고 저장된 응답으로 되돌렸어요.'); return; }
  }
  S.draft = emptyDraft();
  renderWho(S); renderCalendar(S); renderSavebar(S); renderSide(S);
  setStatus(S, 'ok', '새 이름으로 응답할 수 있어요.');
  S.els.nameInput?.focus();
}
async function deleteMember(S, memberId) {
  const m = S.room.members.find((x) => x.id === memberId);
  if (!m) return;
  const ok = await confirmDlg({ title: '응답 삭제', body: [`‘${m.name}’님의 응답을 삭제할까요?`, '명단에서도 빠지고 되돌릴 수 없어요.'], ok: '삭제', danger: true });
  if (!ok) return;
  try {
    await api('DELETE', `/rooms/${S.id}/members/${memberId}`, { rev: m.rev }, S.id);
    if (S.me === memberId) { S.me = null; store.del(`pato:me:${S.id}`); }
    if (S.draft?.memberId === memberId) S.draft = emptyDraft();
    if (S.pref?.memberId === memberId) S.pref = null;
    await S.reload();
    if (S.room.stage === 'collecting') { renderWho(S); renderCalendar(S); renderSavebar(S); } else if (S.room.stage === 'preference') { renderVoters(S); renderPrefCal(S); }
    renderSide(S);
    toast(`‘${m.name}’님의 응답을 삭제했어요.`);
  } catch (e) { toast(e.message); await S.reload(); }
}

// ═════════ 2차: 선호 투표 ═════════
function buildPreference(S) {
  const E = S.els;
  E.voters = h('div');
  E.prefArea = h('div');
  E.status = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const card = h('section', { class: 'card', 'aria-label': '선호 투표' },
    h('div', { class: 'sec-title' }, h('h3', { id: 'voters-title', text: '누가 투표하나요?' }), h('small', { text: 'ROUND 02' })),
    E.voters, E.prefArea);
  renderVoters(S); renderPrefCal(S);
  return card;
}
function renderVoters(S) {
  const voters = S.room.members.filter((m) => m.status === 'responded');
  const absent = S.room.members.filter((m) => m.status === 'absent').length;
  if (!voters.length) {
    fill(S.els.voters, h('p', { class: 'notice' }, '1차에 응답한 사람이 없어요. 1차로 돌아가 못 가는 날을 먼저 받아 주세요.'));
    return;
  }
  fill(S.els.voters, 
    h('ul', { class: 'roster', 'aria-labelledby': 'voters-title' }, voters.map((m) => h('li', {},
      h('button', {
        class: `person${m.preferences.length ? ' voted' : ''}${m.id === S.me ? ' me' : ''}`, type: 'button', 'aria-pressed': String(S.pref?.memberId === m.id),
        onclick: () => pickVoter(S, m.id),
      }, m.name, h('small', { text: m.preferences.length ? `✓ ${m.preferences.length}개` : '아직' }))))),
    h('p', { class: 'roster-sum', text: `투표 ${S.agg.prefVoters}/${voters.length}명${absent ? ` · 불참 ${absent}명은 투표에서 빠져요` : ''}` }));
}
async function pickVoter(S, memberId) {
  if (S.pref?.memberId === memberId) return;
  if (S.pref?.dirty && !(await confirmDlg({ title: '저장하지 않은 표가 있어요', body: '다른 사람으로 바꾸면 지금 고른 날이 사라져요.', ok: '바꾸기' }))) return;
  const m = S.room.members.find((x) => x.id === memberId);
  if (!m) return;
  if (S.me && m.id !== S.me && !(await confirmDlg({ title: '대신 투표하기', body: `‘${m.name}’님 대신 선호 날짜를 고를까요?`, ok: `${m.name}님으로 투표` }))) return;
  S.pref = { memberId: m.id, rev: m.rev, set: new Set(m.preferences), dirty: false };
  renderVoters(S); renderPrefCal(S);
  S.els.prefArea.querySelector('.day:not(.blocked)')?.focus({ preventScroll: true });
  S.els.prefArea.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function renderPrefCal(S) {
  const E = S.els;
  const p = S.pref;
  const m = p && S.room.members.find((x) => x.id === p.memberId);
  if (!m) { fill(E.prefArea, h('p', { class: 'notice', style: 'margin-top:14px' }, '위에서 이름을 누르면 그 사람의 달력이 열려요. 안 된다고 한 날은 빼고 보여 드려요.'), E.status); E.prefCal = null; return; }
  if (!E.prefCal || !E.prefArea.contains(E.prefCal)) {
    E.prefCal = h('div');
    E.pickSlot = mascotSlot();
    E.cnt = h('span', { class: 'cnt', 'aria-live': 'polite' });
    E.prefTitle = h('h3', { id: 'pref-title' });
    E.sum = h('div', { class: 'sum' });
    E.saveBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => savePrefs(S) });
    fill(E.prefArea, 
      h('div', { class: `cal-head${monthOf(S.room.start) === 12 ? ' snow' : ''}`, style: 'margin-top:16px' }, E.prefTitle, E.pickSlot, E.cnt),
      h('div', { class: monthOf(S.room.start) === 12 ? 'snowy' : '' }, E.prefCal),
      legend([['background:var(--lime)', '좋은 날(★)'], ['background:repeating-linear-gradient(-45deg,var(--muted-cell) 0 3px,transparent 3px 6px)', '안 된다고 한 날'], ['background:var(--card)', '★숫자 = 추천 표수']]),
      h('div', { class: 'savebar' }, h('div', { class: 'sum-wrap' }, E.status, E.sum), E.saveBtn));
  }
  E.prefTitle.textContent = `${m.name}님이 좋은 날`;
  const blocked = new Set(m.unavailable);
  swapKeepFocus(E.prefCal, () => buildCalendar(S, {
    mode: 'pref', selected: p.set, blocked, label: `${m.name}님 선호 날짜 달력. 여러 날을 고를 수 있어요.`,
    onToggle: (ds) => {
      if (blocked.has(ds)) { toast('안 된다고 한 날이라 고를 수 없어요.'); return; }
      if (p.set.has(ds)) p.set.delete(ds); else p.set.add(ds);
      p.dirty = true;
      firstPick(S, E.pickSlot);
      renderPrefCal(S);
    },
  }));
  E.cnt.textContent = `★ ${p.set.size}개`;
  E.sum.textContent = p.set.size ? `좋은 날 ${p.set.size}개 선택` : '아직 고르지 않았어요';
  E.saveBtn.textContent = `선호 ${p.set.size}개 저장`;
}
async function savePrefs(S) {
  const p = S.pref;
  if (!p) return;
  S.els.saveBtn.disabled = true;
  setStatus(S, 'busy', '저장 중…');
  try {
    const res = await api('PUT', `/rooms/${S.id}/members/${p.memberId}/preferences`, { rev: p.rev, dates: [...p.set] }, S.id);
    if (!S.me) { S.me = p.memberId; store.set(`pato:me:${S.id}`, p.memberId); }
    p.dirty = false;
    await S.reload();
    const m = S.room.members.find((x) => x.id === p.memberId);
    if (m) S.pref = { memberId: m.id, rev: m.rev, set: new Set(m.preferences), dirty: false };
    if (S.room.stage === 'preference') { renderVoters(S); renderPrefCal(S); renderSide(S); }
    setStatus(S, 'ok', res.count ? `선호 ${res.count}개를 저장했어요. 추천표는 확정이 아니에요.` : '선호표를 비웠어요.', 'saved');
  } catch (e) {
    if (e.code === 'conflict') {
      const keep = new Set(p.set);
      await S.reload();
      const m = S.room.members.find((x) => x.id === p.memberId);
      if (m && S.pref) { S.pref.rev = m.rev; S.pref.set = keep; S.pref.dirty = true; renderPrefCal(S); }
      setStatus(S, 'bad', `${e.message} 고른 날은 남겨 뒀어요. 다시 저장해 주세요.`);
    } else if (e.code === 'stage' || e.code === 'confirmed') { await S.reload(); toast(e.message); }
    else setStatus(S, 'bad', `저장하지 못했어요. ${e.message}`);
  } finally { if (S.els.saveBtn) S.els.saveBtn.disabled = false; }
}

// ═════════ 3차: 확정 ═════════
function buildConfirmed(S) {
  const r = S.room;
  const st = S.agg.map.get(r.finalDate);
  S.els.lockSlot = h('span', { class: 'mascot mascot-xl', 'aria-hidden': 'true' });
  const [, m, d] = r.finalDate.split('-').map(Number);
  const wrap = h('div', {},
    h('section', { class: 'final', 'aria-labelledby': 'final-h' },
      h('p', { class: 'kicker', text: 'CONFIRMED / 확정' }),
      h('h2', { id: 'final-h', text: '이 날짜, 잠갔습니다.' }),
      h('p', { class: 'final-sub', text: '이 날짜로 확정되었습니다. 이제 날짜는 고를 수 없어요.' }),
      h('div', { class: 'big' }, S.els.lockSlot,
        h('div', {}, h('div', { class: 'date', text: `${m}월 ${d}일` }), h('div', { class: 'dow', text: `${r.finalDate.slice(0, 4)}년 · ${WD_LONG[weekday(r.finalDate)]}` }))),
      h('p', { class: 'time', text: `시간: ${r.finalTime || '시간 미정'}` }),
      r.place ? h('p', { class: 'time', text: `장소: ${r.place}` }) : null,
      r.memo ? h('p', { class: 'final-memo', text: r.memo }) : null,
      h('button', { class: 'btn btn-ink btn-block', type: 'button', style: 'margin-top:14px', onclick: () => downloadIcs(S) }, '내 캘린더에 추가'),
      st ? h('div', { class: 'meta' }, h('span', { text: `참석 가능 ${st.available}/${S.agg.responderCount}명` }), st.unavailableNames.length ? h('span', { text: `못 오는 사람: ${st.unavailableNames.join(', ')}` }) : h('span', { text: '응답자 전원 가능' })) : null),
    h('p', { class: 'small', style: 'margin:14px 2px' }, '이 링크로 다시 들어와도 확정된 날짜가 보여요. 달력과 명단은 보기만 할 수 있어요.'),
    S.isAdmin ? buildMailbox(S) : null,
    h('section', { class: 'card', style: 'margin-top:20px', 'aria-label': '확정 달력' },
      h('div', { class: 'sec-title' }, h('h3', { text: '전체 달력' }), h('small', { text: 'READ ONLY' })),
      buildCalendar(S, { mode: 'readonly', label: '확정된 약속 달력' })));
  const fm = monthOf(r.finalDate);
  const playKey = `pato:locked:${S.id}:${r.revision}`;
  const play = S.justLocked && !sess.get(playKey) && !reduceMotion();
  S.justLocked = false;
  if (play) sess.set(playKey, '1');
  setSeason(S.els.lockSlot, fm, play ? (fm === 12 ? { jump: true } : { cls: 'bow' }) : {});
  return wrap;
}
function buildMailbox(S) {
  const n = S.notification;
  const labels = { pending: '대기', sending: '대기', accepted: '발송 접수', failed: '실패' };
  const box = h('section', { class: 'card mailbox', 'aria-label': '확정 메일 (방장만 보여요)' },
    h('div', { class: 'sec-title' }, h('h3', { text: '확정 메일' }), h('small', { text: '방장만 보여요' })));
  if (n) {
    box.append(h('p', {}, h('span', { class: `pill ${n.status}`, text: labels[n.status] || n.status }), ' ', h('span', { text: n.recipient || '(보관 기간이 지나 주소를 지웠어요)' })));
    if (n.status === 'accepted') box.append(h('p', { class: 'small', text: '메일 서비스가 발송 요청을 받았어요. 실제 도착 여부는 받은편지함(스팸함 포함)에서 확인해 주세요.' }));
    if (n.status === 'pending' && n.error === 'not_configured') box.append(h('p', { class: 'small', text: '아직 메일 발송 설정 전이라 대기 중이에요. 확정은 이미 완료됐어요.' }));
    if (n.status === 'failed') box.append(h('p', { class: 'small', text: '보내지 못했어요. 확정은 그대로 유지돼요. 다시 시도하거나 주소를 바꿔 보세요.' }));
  } else {
    box.append(h('p', { class: 'small', text: '확정 안내 메일을 받지 않기로 했어요. 지금이라도 받으려면 주소를 입력하세요.' }));
  }
  if (!n || n.status === 'failed' || (n.status === 'pending')) {
    const email = h('input', { class: 'input', type: 'email', id: 'mb-email', autocomplete: 'email', inputmode: 'email', placeholder: 'name@example.com' });
    const consent = h('input', { type: 'checkbox', id: 'mb-consent' });
    const err = h('p', { class: 'err', 'aria-live': 'assertive' });
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, n ? '다시 보내기' : '메일 받기');
    btn.addEventListener('click', async () => {
      err.textContent = '';
      const v = email.value.trim();
      if (!n && !v) { err.textContent = '받을 이메일을 입력해 주세요.'; email.focus(); return; }
      if (v && !consent.checked) { err.textContent = '발송 동의에 체크해 주세요.'; consent.focus(); return; }
      btn.disabled = true; btn.textContent = '보내는 중…';
      try {
        const res = await api('POST', `/rooms/${S.id}/notify/retry`, v ? { email: v, consent: true } : {}, S.id);
        toast(res.mail === 'accepted' ? '발송 접수됐어요.' : res.mail === 'failed' ? '이번에도 보내지 못했어요.' : '대기 중이에요.');
        await S.reload(); renderRoom(S);
      } catch (e) { err.textContent = e.message; btn.disabled = false; btn.textContent = n ? '다시 보내기' : '메일 받기'; }
    });
    box.append(
      h('div', { class: 'field', style: 'margin:12px 0 6px' }, h('label', { for: 'mb-email' }, n ? '받을 이메일 ' : '받을 이메일', n ? h('span', { class: 'opt', text: '(바꾸려면 입력, 같은 주소면 비워 두기)' }) : null), email),
      h('label', { class: 'check', for: 'mb-consent' }, consent, h('span', { text: '확정 안내 메일 1통 발송에 동의해요. 주소는 확정 30일 후 지워져요.' })),
      err, btn);
  }
  return box;
}
async function openConfirm(S, date) {
  const st = S.agg.map.get(date);
  const [, m, d] = date.split('-').map(Number);
  const done = await openDialog((close, tid) => {
    const time = h('input', { class: 'input', id: 'cf-time', maxlength: String(LIMITS.time), placeholder: '예: 오후 7시 (비우면 시간 미정)', autocomplete: 'off' });
    const email = h('input', { class: 'input', id: 'cf-email', type: 'email', inputmode: 'email', autocomplete: 'email', placeholder: '선택 · name@example.com' });
    const consent = h('input', { type: 'checkbox', id: 'cf-consent' });
    const place = h('input', { class: 'input', id: 'cf-place', maxlength: '40', placeholder: '예: 강남역 11번 출구 (선택)', autocomplete: 'off' });
    const memo = h('input', { class: 'input', id: 'cf-memo', maxlength: '100', placeholder: '예: 예약자 하나 · 회비 3만 원 (선택)', autocomplete: 'off' });
    const sTime = h('dd', { text: '시간 미정' });
    const saved = S.notification && S.notification.recipient;
    const sMail = h('dd', { text: saved ? `${saved} (방 만들 때 적은 주소)` : '받지 않음' });
    const err = h('div', { 'aria-live': 'assertive' });
    const ok = h('button', { class: 'btn btn-primary', type: 'submit' }, '이 날짜로 잠그기');
    time.addEventListener('input', () => { sTime.textContent = time.value.trim() || '시간 미정'; });
    const upd = () => { sMail.textContent = email.value.trim() ? `${email.value.trim()} · ${consent.checked ? '발송 동의함' : '동의 필요'}` : saved ? `${saved} (방 만들 때 적은 주소)` : '받지 않음'; };
    email.addEventListener('input', upd); consent.addEventListener('change', upd);
    const form = h('form', { class: 'dlg', novalidate: true },
      h('h2', { id: tid, text: '이 날짜로 확정할까요?' }),
      h('dl', { class: 'summary' },
        h('dt', { text: '날짜' }), h('dd', { text: `${m}월 ${d}일 ${WD_LONG[weekday(date)]}` }),
        h('dt', { text: '시간' }), sTime,
        h('dt', { text: '참석 가능' }), h('dd', { text: `${st.available}/${S.agg.responderCount}명${st.unavailableNames.length ? ` (못 옴: ${st.unavailableNames.join(', ')})` : ''}` }),
        h('dt', { text: '알림 메일' }), sMail),
      h('div', { class: 'field' }, h('label', { for: 'cf-time' }, '시간 ', h('span', { class: 'opt', text: '(선택)' })), time),
      h('div', { class: 'field' }, h('label', { for: 'cf-place' }, '장소 ', h('span', { class: 'opt', text: '(선택)' })), place),
      h('div', { class: 'field' }, h('label', { for: 'cf-memo' }, '메모 ', h('span', { class: 'opt', text: '(선택)' })), memo),
      h('div', { class: 'field' }, h('label', { for: 'cf-email' }, saved ? '다른 주소로 받기 ' : '확정 메일 받을 주소 ', h('span', { class: 'opt', text: saved ? '(비워 두면 저장된 주소로)' : '(선택 · 1곳)' })), email,
        h('label', { class: 'check', for: 'cf-consent' }, consent, h('span', { text: '확정 안내 메일 1통 발송에 동의해요. 주소는 다른 사람에게 보이지 않고 30일 후 지워져요.' }))),
      h('p', { class: 'notice warn' }, '확정하면 모두에게 읽기 전용이 되고 되돌릴 수 없어요.'),
      err,
      h('div', { class: 'acts' }, h('button', { class: 'btn', type: 'button', onclick: () => close(false) }, '취소'), ok));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      fill(err, );
      const ev = email.value.trim();
      if (ev && !consent.checked) { fill(err, h('p', { class: 'err', text: '메일을 받으려면 발송 동의에 체크해 주세요.' })); consent.focus(); return; }
      ok.disabled = true; ok.textContent = '잠그는 중…';
      try {
        const res = await api('POST', `/rooms/${S.id}/confirm`, { date, time: time.value.trim(), place: place.value.trim(), memo: memo.value.trim(), email: ev, consent: consent.checked, revision: S.room.revision }, S.id);
        close(res);
      } catch (e2) {
        if (e2.code === 'conflict') { await S.reload(); }
        fill(err, h('p', { class: 'err', text: e2.message }));
        ok.disabled = false; ok.textContent = '이 날짜로 잠그기';
      }
    });
    queueMicrotask(() => time.focus());
    return form;
  });
  if (done && done.ok) {
    S.justLocked = true;
    await S.reload();
    if (S.room.stage === 'confirmed' && S.justLocked) renderRoom(S);
    const mm = { accepted: ' 확정 메일이 발송 접수됐어요.', failed: ' 메일은 보내지 못했어요(확정은 완료).', pending: ' 메일은 대기 중이에요.' }[done.mail] || '';
    toast(`약속을 확정했어요.${mm}`);
  }
}

// ── 사이드: 후보 + 명단 + 단계 버튼 ──
function renderSide(S) {
  const side = S.els.side;
  if (!side) return;
  const r = S.room, agg = S.agg;
  const parts = [];
  if (r.stage !== 'confirmed') {
    const cands = h('section', { class: 'card', 'aria-labelledby': 'cand-h' },
      h('div', { class: 'sec-title' }, h('h3', { id: 'cand-h', text: r.stage === 'preference' ? '추천 순위' : '지금 유력한 날' }), h('small', { text: '확정 아님' })));
    if (!agg.responderCount) {
      cands.append(h('p', { class: 'notice' }, h('strong', { text: '아직 응답이 없어요.' }), '‘카톡으로 초대’로 링크를 보내 첫 응답을 받아 보세요.'));
    } else {
      if (agg.noAllAvailable) cands.append(h('p', { class: 'notice warn' }, h('strong', { text: '전원 가능일 없음' }), '못 가는 사람이 가장 적은 날부터 보여 드려요.'));
      const top = agg.ranked.slice(0, S.isAdmin && r.stage === 'preference' ? 5 : 3);
      cands.append(h('ol', { class: 'cands' }, top.map((c, i) => {
        const [, m, d] = c.date.split('-').map(Number);
        return h('li', { class: `cand${i === 0 ? ' top' : ''}` },
          h('div', { class: 'rk' }, h('b', { text: `${m}/${d}` }), h('span', { text: `${WD[weekday(c.date)]}요일` })),
          h('div', { class: 'info' },
            h('div', { class: 'ln1' }, h('span', { text: `가능 ${c.available}/${agg.responderCount}명` }), c.prefCount ? h('span', { text: `★ 추천 ${c.prefCount}표` }) : null),
            h('div', { class: 'meter', 'aria-hidden': 'true' }, Array.from({ length: Math.min(agg.responderCount, 12) }, (_, k) => h('i', { class: k < Math.round(c.available / agg.responderCount * Math.min(agg.responderCount, 12)) ? 'on' : '' }))),
            h('div', { class: 'who-no', text: c.unavailableNames.length ? `못 옴: ${c.unavailableNames.join(', ')}` : '응답자 전원 가능' }),
            S.isAdmin && r.stage === 'preference' ? h('div', { class: 'act' }, h('button', { class: 'btn btn-sm btn-ink', type: 'button', onclick: () => openConfirm(S, c.date) }, '이 날짜로 확정')) : null));
      })));
      cands.append(h('p', { class: 'roster-sum', text: `응답 ${agg.responderCount}명 기준${agg.absentCount ? ` · 불참 ${agg.absentCount}명 제외` : ''}${agg.pendingCount ? ` · 미응답 ${agg.pendingCount}명` : ''}` }));
    }
    parts.push(cands);
  }

  // 명단: 화면 맨 위 띠
  const roster = S.els.rosterBox;
  fill(roster, h('h3', { id: 'roster-h' }, '명단 ', h('small', { text: `${r.members.length}명` })));
  if (!r.members.length) roster.append(h('p', { class: 'small', text: '아직 아무도 없어요. 첫 번째로 응답해 보세요.' }));
  else {
    const one = S.agg.dates.length === 1;
    roster.append(h('ul', { class: 'roster' }, r.members.map((m) => {
      const txt = m.status === 'absent' ? '불참' : m.status === 'pending' ? '미응답'
        : r.stage === 'preference' ? (m.preferences.length ? `✓ ★${m.preferences.length}` : `불가 ${m.unavailable.length}일`)
          : one ? (m.unavailable.length ? '안돼요' : '돼요') : m.unavailable.length ? `불가 ${m.unavailable.length}일` : '다 돼요';
      const ok = m.status === 'responded' && !m.unavailable.length ? ' ok' : m.status === 'absent' || (one && m.unavailable.length) ? ' no' : '';
      const cls = `person st-${m.status}${ok}${m.id === S.me ? ' me' : ''}${r.stage === 'preference' && m.preferences.length ? ' voted' : ''}`;
      if (r.stage === 'collecting') {
        return h('li', {}, h('button', { class: cls, type: 'button', 'aria-pressed': String(S.draft?.memberId === m.id), 'aria-label': `${m.name}, ${txt}. 눌러서 응답 고치기`, onclick: () => startEdit(S, m.id) }, m.name, h('small', { text: txt })));
      }
      if (r.stage === 'preference' && m.status === 'responded') {
        return h('li', {}, h('button', { class: cls, type: 'button', 'aria-label': `${m.name}, ${txt}. 눌러서 투표하기`, onclick: () => pickVoter(S, m.id) }, m.name, h('small', { text: txt })));
      }
      return h('li', { class: cls, 'aria-label': `${m.name}, ${txt}` }, m.name, h('small', { text: txt }));
    })));
    roster.append(h('p', { class: 'roster-sum', text: `응답 ${agg.responderCount} · 불참 ${agg.absentCount} · 미응답 ${agg.pendingCount}${r.stage === 'collecting' ? ' · 이름을 누르면 고치기' : ''}` }));
  }

  // 휴대폰: 1차에서는 유력한 날·마감 버튼을 명단 띠에 함께(아래로 내릴 필요 없게)
  side.classList.toggle('side-collecting', r.stage === 'collecting');
  if (r.stage === 'collecting') {
    roster.append(h('div', { class: 'mini' },
      h('span', { class: 'mini-h', text: agg.responderCount ? '유력' : '아직 응답 없음' }),
      agg.ranked.slice(0, 3).map((c, i) => h('span', { class: `mini-d${i === 0 ? ' top' : ''}`, title: c.unavailableNames.length ? `못 옴: ${c.unavailableNames.join(', ')}` : '응답자 전원 가능' },
        `${+c.date.slice(5, 7)}/${+c.date.slice(8)} ${c.available}/${agg.responderCount}`)),
      h('button', { class: 'btn btn-sm btn-lime', type: 'button', onclick: () => closeRound(S) }, '1차 마감')));
  }

  // 단계 이동
  if (r.stage === 'collecting') {
    parts.push(h('section', { class: 'card stage-act', 'aria-label': '단계 이동' },
      h('p', { class: 'small', style: 'margin:0', text: r.deadline ? `${fmtDeadline(r.deadline)}에 자동 마감돼요. 먼저 마감해도 돼요.` : '응답이 다 모였나요? 마감은 누구나 할 수 있어요.' }),
      h('button', { class: 'btn btn-lime btn-block', type: 'button', onclick: () => closeRound(S) }, '1차 마감하고 선호 투표 열기')));
  } else if (r.stage === 'preference') {
    parts.push(h('section', { class: 'card stage-act', 'aria-label': '단계 이동' },
      S.isAdmin ? h('p', { class: 'small', style: 'margin:0', text: '방장이에요. 추천 순위에서 ‘이 날짜로 확정’을 누르면 약속을 잠가요.' })
        : h('p', { class: 'small', style: 'margin:0', text: '최종 확정은 방을 만든 사람만 할 수 있어요.' }),
      h('button', { class: 'btn btn-block', type: 'button', onclick: () => reopenRound(S) }, '1차로 돌아가기')));
  }
  fill(side, ...parts);
}

async function closeRound(S) {
  const a = S.agg;
  const body = [`응답 ${a.responderCount}명 · 불참 ${a.absentCount}명 · 미응답 ${a.pendingCount}명`, '마감하면 남은 날 중 좋은 날을 고르는 선호 투표가 시작돼요. 필요하면 다시 1차로 돌아갈 수 있어요.'];
  if (!a.responderCount) body.unshift(h('p', { class: 'notice warn', text: '아직 응답한 사람이 없어요.' }));
  if (S.draft?.dirty) body.unshift(h('p', { class: 'notice warn', text: '저장하지 않은 내 선택이 있어요. 마감하면 사라져요.' }));
  if (!(await confirmDlg({ title: '1차 마감', body, ok: '마감하기' }))) return;
  try { await api('POST', `/rooms/${S.id}/close`, { revision: S.room.revision }, S.id); S.draft.dirty = false; await S.reload(); }
  catch (e) { toast(e.message); await S.reload(); }
}
async function reopenRound(S) {
  const n = S.room.members.reduce((k, m) => k + m.preferences.length, 0);
  const ok = await confirmDlg({ title: '1차로 돌아가기', body: [n ? `지금까지 모인 선호표 ${n}개가 모두 초기화돼요.` : '아직 선호표는 없어요.', '1차 응답(못 가는 날)은 그대로 남아요.'], ok: n ? `선호표 ${n}개 지우고 돌아가기` : '돌아가기', danger: n > 0 });
  if (!ok) return;
  try { const res = await api('POST', `/rooms/${S.id}/reopen`, { revision: S.room.revision }, S.id); if (S.pref) S.pref.dirty = false; await S.reload(); if (res.clearedPreferences) toast(`선호표 ${res.clearedPreferences}개를 초기화했어요.`); }
  catch (e) { toast(e.message); await S.reload(); }
}

async function editPeriod(S) {
  const r = S.room;
  const result = await openDialog((close, tid) => {
    const start = h('input', { class: 'input', type: 'date', id: 'pd-start', value: r.start });
    const end = h('input', { class: 'input', type: 'date', id: 'pd-end', value: r.end });
    const wk = h('input', { type: 'checkbox', id: 'pd-wk', role: 'switch', checked: r.weekends });
    const dl = r.stage === 'collecting' ? h('input', { class: 'input', type: 'datetime-local', id: 'pd-dl', value: r.deadline ? seoulLocal(r.deadline) : '', min: seoulLocal(new Date().toISOString()) }) : null;
    const err = h('div', { 'aria-live': 'assertive' });
    const ok = h('button', { class: 'btn btn-primary', type: 'submit' }, '기간 저장');
    const form = h('form', { class: 'dlg', novalidate: true },
      h('h2', { id: tid, text: '약속 기간 바꾸기' }),
      h('div', { class: 'grid2' },
        h('div', { class: 'field' }, h('label', { for: 'pd-start', text: '시작일' }), start),
        h('div', { class: 'field' }, h('label', { for: 'pd-end', text: '종료일' }), end)),
      h('label', { class: 'switch', for: 'pd-wk' }, h('span', { text: '주말 포함' }), wk),
      dl ? h('div', { class: 'field' }, h('label', { for: 'pd-dl' }, '1차 자동 마감 ', h('span', { class: 'opt', text: '(비우면 마감 없음)' })), dl) : null,
      err,
      h('div', { class: 'acts' }, h('button', { class: 'btn', type: 'button', onclick: () => close(false) }, '취소'), ok));
    const send = async (acknowledge) => api('PATCH', `/rooms/${S.id}`, { start: start.value, end: end.value, weekends: wk.checked, ...(dl ? { deadline: dl.value || null } : {}), revision: S.room.revision, acknowledge }, S.id);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      fill(err, );
      if (parseYmd(start.value) == null || parseYmd(end.value) == null) { err.append(h('p', { class: 'err', text: '날짜를 확인해 주세요.' })); return; }
      if (end.value < start.value) { err.append(h('p', { class: 'err', text: '종료일이 시작일보다 빨라요.' })); end.focus(); return; }
      if (!datesInRange(start.value, end.value, wk.checked).length) { err.append(h('p', { class: 'err', text: '이 기간에는 평일이 없어요. 주말 포함을 켜 주세요.' })); return; }
      ok.disabled = true;
      try { await send(false); close(true); }
      catch (e1) {
        if (e1.code === 'impact') {
          ok.disabled = false;
          err.append(h('div', { class: 'notice warn' }, h('strong', { text: e1.message }), '계속하면 그 표들은 지워져요.',
            h('div', { style: 'margin-top:8px' }, h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: async (ev) => {
              ev.target.disabled = true;
              try { await send(true); close(true); } catch (e2) { fill(err, h('p', { class: 'err', text: e2.message })); if (e2.code === 'conflict') S.reload(); }
            } }, '표 지우고 기간 바꾸기'))));
        } else {
          ok.disabled = false;
          err.append(h('p', { class: 'err', text: e1.message }));
          if (e1.code === 'conflict') S.reload();
        }
      }
    });
    return form;
  });
  if (result) { await S.reload(); renderRoom(S); toast('기간·마감을 저장했어요.'); }
}

route();
