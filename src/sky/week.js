// Plaque centers measured on an 800 × 307 preview of each panorama.
export const week = {
  mon: { label: '월요일 · 파스텔 장난감 마을', sky: '#c8eee2', ground: '#fce8d0', positions: {
    HEALTH:[260,107], MAP:[360,107], NEXUS:[458,107], STOCK:[560,107], SURVEY:[273,197], GAME:[400,197], GOAT:[527,197],
  } },
  tue: { label: '화요일 · 요정 놀이공원', sky: '#ead5f3', ground: '#ffdace', positions: {
    STOCK:[255,98], NEXUS:[350,98], GOAT:[451,98], HEALTH:[546,98], GAME:[293,194], MAP:[415,194], SURVEY:[532,194],
  } },
  wed: { label: '수요일 · 스노우볼 마을', sky: '#cfddf6', ground: '#eef7ff', positions: {
    NEXUS:[245,107], GOAT:[350,107], STOCK:[459,107], MAP:[569,107], HEALTH:[257,200], SURVEY:[391,200], GAME:[530,200],
  } },
  thu: { label: '목요일 · 꽃정원 요정 행성', sky: '#fde1e8', ground: '#e0edcc', positions: {
    GOAT:[259,106], HEALTH:[354,106], NEXUS:[450,106], STOCK:[545,106], MAP:[261,207], GAME:[406,207], SURVEY:[555,207],
  } },
  fri: { label: '금요일 · 구름 왕국', sky: '#cce6ff', ground: '#ebe2fa' },
  sat: { label: '토요일 · 마카롱 디저트 행성', sky: '#ecdbef', ground: '#ffedcf', positions: {
    SURVEY:[255,99], STOCK:[345,99], MAP:[445,99], HEALTH:[537,99], GOAT:[269,202], NEXUS:[389,202], GAME:[527,202],
  } },
  sun: { label: '일요일 · 진주 보석함', sky: '#d9cdf7', ground: '#f1d9f2', positions: {
    MAP:[252,101], SURVEY:[345,101], GOAT:[445,101], NEXUS:[553,101], STOCK:[236,198], GAME:[398,198], HEALTH:[570,198],
  } },
}

const formatter = new Intl.DateTimeFormat('en-US', { timeZone:'Asia/Seoul', weekday:'short' })
export function seoulDay(date = new Date()) {
  return formatter.format(date).toLowerCase()
}
