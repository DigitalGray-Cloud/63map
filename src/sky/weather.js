// 하늘섬 날씨 효과: 눈·비·햇살·노을·별.
// 당분간은 눈이 기본이고, 요일 아래 눈/비 버튼을 다시 누르면 여의도 실제 날씨(기상청)로 돌아간다.
import { sunTimes } from './sun.js'

const API = import.meta.env.VITE_WEATHER_API || 'https://map63-weather.digitalgray1.workers.dev'
const DEFAULT_CHOICE = 'snow'
const MODES = ['snow', 'rain', 'sleet', 'sun', 'sunset', 'stars', 'none']
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

const tint = document.createElement('div')
tint.id = 'weather-tint'
const canvas = document.createElement('canvas')
canvas.id = 'weather'
for (const el of [tint, canvas]) el.setAttribute('aria-hidden', 'true')
document.body.append(tint, canvas)
const ctx = canvas.getContext('2d')

const preview = new URL(location.href).searchParams.get('weather')
let choice = MODES.includes(preview) ? preview : DEFAULT_CHOICE
let real = null
let mode = 'none', intensity = 0
let width = 0, height = 0
let flakes = [], drops = [], glass = [], stars = []
let nextGlass = 0, last = 0, frame = 0

// ── 실제 날씨 ─────────────────────────────────────────────
// 기상청 강수형태(PTY): 1 비, 2 비/눈, 3 눈, 4 소나기, 5 빗방울, 6 빗방울눈날림, 7 눈날림. 하늘(SKY): 1 맑음.
function realMode(now = Date.now()) {
  if (!real) return ['none', 0]
  const {pty, rn1, sky} = real
  const wet = rn1 <= 0 ? .35 : rn1 < 3 ? .6 : rn1 < 10 ? .85 : 1
  if (pty === 2 || pty === 6) return ['sleet', wet]
  if (pty === 3 || pty === 7) return ['snow', .8]
  if (pty) return ['rain', wet]
  if (sky !== 1) return ['none', 0]
  const {sunrise, sunset} = sunTimes(now)
  const min = 60_000
  if (now >= sunset - 50 * min && now <= sunset + 40 * min) return ['sunset', 1]
  if (now < sunrise - 30 * min || now > sunset + 40 * min) return ['stars', 1]
  return ['sun', 1]
}
async function loadWeather() {
  try {
    const saved = JSON.parse(localStorage.getItem('sky-weather') || 'null')
    if (saved && Date.now() - saved.at < 15 * 60_000) { real = saved; return apply() }
  } catch { /* storage may be unavailable */ }
  try {
    const response = await fetch(API, {signal: AbortSignal.timeout(6000)})
    if (!response.ok) return
    const data = await response.json()
    real = {pty: data.pty, rn1: data.rn1, sky: data.sky, at: Date.now()}
    try { localStorage.setItem('sky-weather', JSON.stringify(real)) } catch { /* ignore */ }
    apply()
  } catch { /* 날씨를 못 받아도 화면은 그대로 */ }
}

// ── 눈/비 버튼 ───────────────────────────────────────────
const group = document.createElement('div')
group.id = 'weather-options'
group.setAttribute('role', 'group')
group.setAttribute('aria-label', '날씨 효과')
const buttons = [['snow', '❄ 눈'], ['rain', '☂ 비']].map(([key, label]) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.weather = key
  button.textContent = label
  button.title = '다시 누르면 여의도 실제 날씨로 돌아가요'
  button.onclick = () => { choice = choice === key ? null : key; apply() }
  group.append(button)
  return button
})
document.querySelector('#theme').after(group)

// ── 모드 전환 ────────────────────────────────────────────
function apply() {
  const [next, level] = choice ? [choice, choice === 'rain' ? .7 : .8] : realMode()
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.weather === choice))
  if (next === mode && level === intensity) return
  mode = next
  intensity = level
  document.body.dataset.weather = mode
  build()
  cancelAnimationFrame(frame)
  last = 0
  if (mode !== 'none') frame = requestAnimationFrame(tick)
  else ctx.clearRect(0, 0, width, height)
}

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 1.5)
  width = innerWidth
  height = innerHeight
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  build()
  if (reduced.matches && mode !== 'none') draw(0, performance.now())
}
addEventListener('resize', resize)

const rand = (a, b) => a + Math.random() * (b - a)
function build() {
  const area = width * height
  const snowy = mode === 'snow' || mode === 'sleet'
  const rainy = mode === 'rain' || mode === 'sleet'
  flakes = snowy ? Array.from({length: Math.round(area / 5200 * intensity)}, () => makeFlake(true)) : []
  drops = rainy ? Array.from({length: Math.round(area / 4200 * intensity)}, () => makeDrop(true)) : []
  stars = mode === 'stars' ? Array.from({length: Math.round(area / 7000)}, () => ({
    x: Math.random() * width, y: Math.pow(Math.random(), 1.6) * height * .55,
    r: rand(.5, 1.6), phase: rand(0, 6.3), speed: rand(.6, 1.8),
  })) : []
  glass = []
  nextGlass = 0
  // 처음부터 화면에 몇 송이 붙어 있게 한다. 움직임 줄이기면 녹지 않고 그대로 둔다.
  if (snowy) {
    const now = performance.now()
    for (let i = 0; i < 5; i++) {
      const item = makeGlass(now, reduced.matches)
      if (!reduced.matches) item.born = now - rand(300, item.life - 2600)
      glass.push(item)
    }
  }
}
function makeFlake(anywhere) {
  const z = Math.random()
  const near = Math.random() < .03
  return {
    x: Math.random() * width, y: anywhere ? Math.random() * height : -20,
    z, near, r: near ? rand(8, 15) : 1.2 + z * 3.2,
    vy: near ? rand(70, 110) : 16 + z * 42, sway: rand(8, 26), phase: rand(0, 6.3),
  }
}
function makeDrop(anywhere) {
  const z = Math.random()
  return {x: Math.random() * (width + 200) - 100, y: anywhere ? Math.random() * height : rand(-80, -10),
    len: 12 + z * 22, v: 650 + z * 500, a: .3 + z * .4}
}

// 화면(유리)에 달라붙는 눈송이와 물방울.
const sprites = [0, 1, 2].map(variant => {
  const size = 64, c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  g.translate(size / 2, size / 2)
  g.strokeStyle = 'white'
  g.lineCap = 'round'
  g.shadowColor = 'rgba(190,215,255,.9)'
  g.shadowBlur = 4
  for (let i = 0; i < 6; i++) {
    g.save()
    g.rotate(i * Math.PI / 3)
    g.lineWidth = 2.4
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -24); g.stroke()
    g.lineWidth = 1.6
    for (const [at, len] of variant === 0 ? [[-9, 7], [-16, 5]] : variant === 1 ? [[-12, 8]] : [[-7, 5], [-13, 6], [-19, 4]]) {
      g.beginPath(); g.moveTo(0, at); g.lineTo(-len * .8, at - len); g.moveTo(0, at); g.lineTo(len * .8, at - len); g.stroke()
    }
    g.restore()
  }
  g.fillStyle = 'white'
  g.beginPath(); g.arc(0, 0, 3, 0, 7); g.fill()
  return c
})
function makeGlass(now, settled) {
  const snowy = mode === 'snow' || (mode === 'sleet' && Math.random() < .5)
  return {
    snowy, x: rand(.03, .97) * width, y: rand(.04, .9) * height,
    size: snowy ? rand(14, 30) : rand(5, 10), rot: rand(0, 1), sprite: sprites[Math.floor(Math.random() * 3)],
    born: settled ? now - 1000 : now, life: settled ? Infinity : rand(5000, 9000), slide: rand(18, 46),
  }
}
function drawGlass(item, now) {
  const age = Math.max(0, now - item.born)
  const land = Math.min(1, age / 260)
  const melt = Math.max(0, (age - (item.life - 2200)) / 2200)
  if (item.snowy) {
    const scale = (1.35 - .35 * land) * (1 - melt * .5)
    ctx.save()
    ctx.globalAlpha = land * (1 - melt) * .92
    ctx.translate(item.x, item.y)
    ctx.rotate(item.rot)
    ctx.drawImage(item.sprite, -item.size * scale / 2, -item.size * scale / 2, item.size * scale, item.size * scale)
    ctx.restore()
  }
  // 녹으면 물방울이 되어 아래로 조금 흘러내린다(빗방울은 처음부터 물방울).
  const water = item.snowy ? melt : land * (1 - Math.max(0, (age - item.life + 1200) / 1200))
  if (water > 0) {
    const r = item.snowy ? item.size * .2 : item.size * .5
    const y = item.y + (item.snowy ? melt : Math.max(0, (age - 600) / (item.life - 600))) * item.slide
    const g = ctx.createRadialGradient(item.x - r * .3, y - r * .3, r * .1, item.x, y, r)
    g.addColorStop(0, `rgba(255,255,255,${.55 * water})`)
    g.addColorStop(.6, `rgba(210,225,245,${.18 * water})`)
    g.addColorStop(1, `rgba(255,255,255,${.45 * water})`)
    ctx.fillStyle = g
    ctx.beginPath(); ctx.ellipse(item.x, y, r * .85, r, 0, 0, 7); ctx.fill()
  }
}

// ── 햇살·노을 빛줄기 ──────────────────────────────────────
const rays = Array.from({length: 9}, (_, i) => ({angle: 6 + i * 6 + rand(-2, 2), spread: rand(2.2, 5.5), phase: rand(0, 6.3), a: rand(.5, 1)}))
function drawLight(t, sunset) {
  const ox = -width * .06, oy = sunset ? height * .32 : -height * .1
  const reach = Math.hypot(width, height) * 1.15
  const glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, Math.max(width, height) * (sunset ? .75 : .65))
  glow.addColorStop(0, sunset ? 'rgba(255,170,90,.85)' : 'rgba(255,250,225,1)')
  glow.addColorStop(.3, sunset ? 'rgba(255,130,110,.35)' : 'rgba(255,238,175,.45)')
  glow.addColorStop(1, 'rgba(255,220,150,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  for (const ray of rays) {
    const angle = (sunset ? ray.angle * .45 - 6 : ray.angle) * Math.PI / 180
    const half = ray.spread * Math.PI / 360
    const pulse = .55 + .45 * Math.sin(t / 2600 + ray.phase)
    const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(angle) * reach, oy + Math.sin(angle) * reach)
    const color = sunset ? '255,160,110' : '255,244,200'
    g.addColorStop(0, `rgba(${color},${.9 * ray.a * pulse})`)
    g.addColorStop(.6, `rgba(${color},${.28 * ray.a * pulse})`)
    g.addColorStop(1, `rgba(${color},0)`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(ox, oy)
    ctx.lineTo(ox + Math.cos(angle - half) * reach, oy + Math.sin(angle - half) * reach)
    ctx.lineTo(ox + Math.cos(angle + half) * reach, oy + Math.sin(angle + half) * reach)
    ctx.closePath()
    ctx.fill()
  }
}

// ── 그리기 ──────────────────────────────────────────────
function draw(dt, now) {
  ctx.clearRect(0, 0, width, height)
  if (mode === 'sun' || mode === 'sunset') return drawLight(now, mode === 'sunset')
  if (mode === 'stars') {
    for (const s of stars) {
      const a = .35 + .65 * Math.abs(Math.sin(now / 1000 * s.speed + s.phase))
      ctx.fillStyle = `rgba(255,250,225,${reduced.matches ? .8 : a})`
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill()
      if (s.r > 1.3) { ctx.fillStyle = `rgba(255,250,225,${a * .18})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 3.5, 0, 7); ctx.fill() }
    }
    return
  }
  ctx.lineCap = 'round'
  for (const d of drops) {
    d.y += d.v * dt
    d.x += d.v * .16 * dt
    if (d.y > height + 20) Object.assign(d, makeDrop(false))
    ctx.strokeStyle = `rgba(225,235,250,${d.a})`
    ctx.lineWidth = 1.1 + d.len / 40
    ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.len * .16, d.y - d.len); ctx.stroke()
  }
  for (const f of flakes) {
    f.y += f.vy * dt
    f.phase += dt * .9
    const x = f.x + Math.sin(f.phase) * f.sway
    if (f.y > height + 20) Object.assign(f, makeFlake(false))
    if (f.near) {
      const g = ctx.createRadialGradient(x, f.y, 0, x, f.y, f.r)
      g.addColorStop(0, 'rgba(255,255,255,.55)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 7); ctx.fill()
      continue
    }
    // 밝은 하늘에서도 보이게 아주 옅은 푸른 테두리를 준다.
    ctx.fillStyle = 'rgba(120,140,185,.22)'
    ctx.beginPath(); ctx.arc(x, f.y + .6, f.r + .9, 0, 7); ctx.fill()
    ctx.fillStyle = `rgba(255,255,255,${.75 + f.z * .25})`
    ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 7); ctx.fill()
  }
  if (!reduced.matches && now >= nextGlass && glass.length < (mode === 'rain' ? 10 : 14)) {
    glass.push(makeGlass(now, false))
    nextGlass = now + rand(mode === 'rain' ? 900 : 600, mode === 'rain' ? 2200 : 1500)
  }
  glass = glass.filter(item => now - item.born < item.life)
  for (const item of glass) drawGlass(item, now)
}
function tick() {
  // rAF 시각 대신 performance.now()를 써서 눈송이 생성 시각과 기준을 맞춘다.
  const now = performance.now()
  const dt = last ? Math.min(.05, (now - last) / 1000) : 0
  last = now
  if (!document.hidden) draw(dt, now)
  if (mode !== 'none' && !reduced.matches) frame = requestAnimationFrame(tick)
}

resize()
apply()
loadWeather()
setInterval(() => { if (!choice) apply() }, 60_000)
setInterval(() => { try { localStorage.removeItem('sky-weather') } catch { /* ignore */ } loadWeather() }, 15 * 60_000)
