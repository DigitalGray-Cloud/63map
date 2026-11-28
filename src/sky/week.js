// Plaque centers measured on an 800 × 307 preview of each panorama.
export const week = {
  mon: { label: '월요일 · 파스텔 장난감 마을', sky: '#c8eee2', ground: '#fce8d0', positions: {
    HEALTH:[310,124], MAP:[373,124], NEXUS:[437,124], STOCK:[499,124], SURVEY:[320,182], GAME:[400,182], GOAT:[481,182],
  } },
  tue: { label: '화요일 · 요정 놀이공원', sky: '#ead5f3', ground: '#ffdace', positions: {
    STOCK:[304,118], NEXUS:[367,118], GOAT:[433,118], HEALTH:[496,118], GAME:[329,181], MAP:[411,181], SURVEY:[488,181],
  } },
  wed: { label: '수요일 · 스노우볼 마을', sky: '#cfddf6', ground: '#eef7ff', positions: {
    NEXUS:[299,124], GOAT:[366,124], STOCK:[437,124], MAP:[509,124], HEALTH:[308,183], SURVEY:[393,183], GAME:[483,183],
  } },
  thu: { label: '목요일 · 꽃정원 요정 행성', sky: '#fde1e8', ground: '#e0edcc', positions: {
    GOAT:[304,122], HEALTH:[368,122], NEXUS:[435,122], STOCK:[498,122], MAP:[307,191], GAME:[406,191], SURVEY:[506,191],
  } },
  fri: { label: '금요일 · 구름 왕국', sky: '#cce6ff', ground: '#ebe2fa' },
  sat: { label: '토요일 · 마카롱 디저트 행성', sky: '#ecdbef', ground: '#ffedcf', positions: {
    SURVEY:[310,120], STOCK:[365,120], MAP:[428,120], HEALTH:[486,120], GOAT:[319,185], NEXUS:[393,185], GAME:[480,185],
  } },
  sun: { label: '일요일 · 진주 보석함', sky: '#d9cdf7', ground: '#f1d9f2', positions: {
    MAP:[312,122], SURVEY:[367,122], GOAT:[427,122], NEXUS:[492,122], STOCK:[300,181], GAME:[398,181], HEALTH:[505,181],
  } },
}

const formatter = new Intl.DateTimeFormat('en-US', { timeZone:'Asia/Seoul', weekday:'short' })
export function seoulDay(date = new Date()) {
  return formatter.format(date).toLowerCase()
}
