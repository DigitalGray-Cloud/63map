// 여의도(63빌딩) 날씨를 기상청 초단기실황·초단기예보에서 가져와 10분 동안 엣지에 보관한다.
const origins = new Set(['https://63map.com','https://www.63map.com','https://map63-database.web.app','https://map63-database.firebaseapp.com','https://63map.pages.dev'])
const grid = {nx:58, ny:126}
const base = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/'
const TTL = 600

// KST 기준 발표 시각: 실황은 매시 정각 자료가 40분쯤, 예보는 매시 30분 자료가 45분쯤 올라온다.
export function baseTimes(now) {
  const kst = new Date(now + 9 * 3600_000)
  const stamp = d => [d.toISOString().slice(0,10).replaceAll('-',''), d.toISOString().slice(11,13)]
  const back = (minutes, ready) => new Date(kst.getTime() - (kst.getUTCMinutes() < ready ? 3600_000 : 0) - minutes)
  const [ncstDate, ncstHour] = stamp(back(0, 40))
  const [fcstDate, fcstHour] = stamp(back(0, 45))
  return {ncst:{date:ncstDate,time:ncstHour+'00'}, fcst:{date:fcstDate,time:fcstHour+'30'}}
}

async function kma(env, op, {date,time}) {
  const key = env.KMA_API_KEY.includes('%') ? env.KMA_API_KEY : encodeURIComponent(env.KMA_API_KEY)
  const url = `${base}${op}?serviceKey=${key}&pageNo=1&numOfRows=100&dataType=JSON&base_date=${date}&base_time=${time}&nx=${grid.nx}&ny=${grid.ny}`
  const res = await fetch(url, {signal:AbortSignal.timeout(4000)})
  const body = await res.json()
  if (body?.response?.header?.resultCode !== '00') throw new Error('KMA '+op+' '+body?.response?.header?.resultCode)
  return body.response.body.items.item
}

export async function readWeather(env, now = Date.now()) {
  const times = baseTimes(now)
  const [ncst, fcst] = await Promise.all([kma(env,'getUltraSrtNcst',times.ncst), kma(env,'getUltraSrtFcst',times.fcst)])
  const value = (items, category) => items.find(item => item.category === category)
  const pty = Number(value(ncst,'PTY')?.obsrValue ?? 0)
  const rn1 = parseFloat(value(ncst,'RN1')?.obsrValue) || 0
  // 예보 중 가장 가까운 시각의 하늘 상태(1 맑음, 3 구름많음, 4 흐림).
  const sky = fcst.filter(item => item.category === 'SKY').sort((a,b) => (a.fcstDate+a.fcstTime).localeCompare(b.fcstDate+b.fcstTime))[0]
  return {pty, rn1, sky:Number(sky?.fcstValue ?? 0), observed:times.ncst.date+times.ncst.time, at:now}
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin')
    const allowed = origin && (origins.has(origin) || (env.LOCAL_DEV==='1' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)))
    const headers = {'Cache-Control':'public, max-age=300', 'Vary':'Origin', ...(allowed ? {'Access-Control-Allow-Origin':origin} : {})}
    if (request.method === 'OPTIONS') return new Response(null, {status:204, headers:{...headers,'Access-Control-Allow-Methods':'GET'}})
    if (request.method !== 'GET') return new Response(null, {status:405, headers})
    if (!env.KMA_API_KEY) return Response.json({error:'not-configured'}, {status:503, headers})
    const cacheKey = new Request(new URL('/weather-v1', request.url).toString())
    const cache = caches.default
    let data = await cache.match(cacheKey).then(r => r?.json()).catch(() => null)
    if (!data) {
      try { data = await readWeather(env) }
      catch { return Response.json({error:'unavailable'}, {status:502, headers}) }
      ctx.waitUntil(cache.put(cacheKey, Response.json(data, {headers:{'Cache-Control':`public, max-age=${TTL}`}})))
    }
    return Response.json(data, {headers})
  }
}
