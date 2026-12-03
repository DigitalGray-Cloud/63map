// 서울(여의도) 일출·일몰 시각 계산(일출 방정식, 오차 1~2분).
const rad = Math.PI / 180
export function sunTimes(now = Date.now(), lat = 37.52, lon = 126.94) {
  const kstNoon = Math.floor((now + 9 * 3600_000) / 86_400_000) * 86_400_000 + 3 * 3600_000
  const n = Math.round(kstNoon / 86_400_000 + 2440587.5 - 2451545 + 0.0008)
  const j = n - lon / 360
  const m = (357.5291 + 0.98560028 * j) % 360
  const c = 1.9148 * Math.sin(m * rad) + 0.02 * Math.sin(2 * m * rad) + 0.0003 * Math.sin(3 * m * rad)
  const l = (m + c + 180 + 102.9372) % 360
  const transit = 2451545 + j + 0.0053 * Math.sin(m * rad) - 0.0069 * Math.sin(2 * l * rad)
  const dec = Math.asin(Math.sin(l * rad) * Math.sin(23.4397 * rad))
  const w = Math.acos((Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec))) / rad
  const ms = jd => (jd - 2440587.5) * 86_400_000
  return {sunrise: ms(transit - w / 360), sunset: ms(transit + w / 360)}
}
