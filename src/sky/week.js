// Plaque centers measured on an 800 × 307 preview of each panorama.
export const week = {
  mon: { label: '월요일 · 파스텔 장난감 마을', sky: '#c8eee2', ground: '#fce8d0', positions: {
    HEALTH:[310,126], MAP:[375,124], NEXUS:[435,124], STOCK:[501,126], SURVEY:[315,186], GAME:[400,184], GOAT:[484,187],
  } },
  tue: { label: '화요일 · 요정 놀이공원', sky: '#ead5f3', ground: '#ffdace', positions: {
    STOCK:[300,120], NEXUS:[363,120], GOAT:[432,122], HEALTH:[497,119], GAME:[326,184], MAP:[409,182], SURVEY:[494,183],
  } },
  wed: { label: '수요일 · 스노우볼 마을', sky: '#cfddf6', ground: '#eef7ff', positions: {
    NEXUS:[298,128], GOAT:[367,129], STOCK:[438,129], MAP:[509,129], HEALTH:[305,185], SURVEY:[394,190], GAME:[483,187],
  } },
  thu: { label: '목요일 · 꽃정원 요정 행성', sky: '#fde1e8', ground: '#e0edcc', positions: {
    GOAT:[301,126], HEALTH:[367,120], NEXUS:[434,122], STOCK:[498,127], MAP:[304,193], GAME:[404,194], SURVEY:[506,192],
  } },
  fri: { label: '금요일 · 구름 왕국', sky: '#cce6ff', ground: '#ebe2fa', positions: {
    NEXUS:[287,129], GOAT:[344,121], MAP:[396,109], HEALTH:[453,123], STOCK:[521,134], GAME:[344,196], SURVEY:[477,172], 'COMING SOON':[540,198],
  } },
  sat: { label: '토요일 · 마카롱 디저트 행성', sky: '#ecdbef', ground: '#ffedcf', positions: {
    SURVEY:[310,123], STOCK:[366,123], MAP:[426,122], HEALTH:[486,125], GOAT:[316,185], NEXUS:[391,186], GAME:[479,186],
  } },
  sun: { label: '일요일 · 진주 보석함', sky: '#d9cdf7', ground: '#f1d9f2', positions: {
    MAP:[300,126], SURVEY:[364,127], GOAT:[428,127], NEXUS:[493,128], STOCK:[287,187], GAME:[394,191], HEALTH:[504,186],
  } },
}

const formatter = new Intl.DateTimeFormat('en-US', { timeZone:'Asia/Seoul', weekday:'short' })
export function seoulDay(date = new Date()) {
  return formatter.format(date).toLowerCase()
}
