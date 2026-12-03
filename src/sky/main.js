// /pc 에서만 따로 불러온다.
if (/^\/pc\/?$/.test(location.pathname)) import('./chat.js')
import './cursor.js'
import { createSparkleTrail } from './sparkles.js'
import { week, seoulDay } from './week.js'
import { services } from './services.js'
import './weather.js'

const atlas = document.querySelector('#atlas')
const fairy = document.querySelector('#fairy')
const bubble = document.querySelector('#bubble')
const veil = document.querySelector('#veil')
const coords = document.querySelector('#coordinates')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const edit = new URLSearchParams(location.search).get('edit') === '1'
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const gameArt = document.querySelector('.game-art')
const fairyTrail = createSparkleTrail('trail')
let active, tapped, leaving = false
let x = innerWidth * .7, y = innerHeight * .64, destX = x, destY = y, lastFlight = -3000

function say(title, description, status = '') {
  bubble.children[0].textContent = title
  bubble.children[1].textContent = description
  bubble.children[2].textContent = status
  bubble.classList.add('show')
}

function clear() {
  if (leaving) return
  active?.classList.remove('on')
  active = tapped = null
  bubble.classList.remove('show')
}

function introduce(button, service) {
  if (leaving) return
  active?.classList.remove('on')
  active = button
  active.classList.add('on')
  say(service.name, service.desc, service.soon ? 'COMING SOON' : service.url ? '누르면 데려다줄게 →' : 'URL 준비 중')
}

function depart(stage, service) {
  if (!service.url || leaving) return
  leaving = true
  say(service.name, '좋아, 꽉 잡아! 출발~ ✦')
  const position = service.wide && matchMedia('(min-aspect-ratio: 1/1)').matches ? service.wide : [service.x, service.y]
  stage.style.transformOrigin = position.join('% ') + '%'
  stage.style.setProperty('--zoom', '1.6')
  setTimeout(() => veil.classList.add('on'), reduced.matches ? 0 : 650)
  setTimeout(() => location.assign(service.url), reduced.matches ? 0 : 1300)
}

function addSign(stage, service) {
  const button = document.createElement('button')
  button.className = service.soon ? 'spot soon' : 'spot'
  if (service.featured) button.classList.add('featured')
  button.style.setProperty('--x', service.x + '%')
  button.style.setProperty('--y', service.y + '%')
  if (service.wide) {
    button.style.setProperty('--wide-x', service.wide[0] + '%')
    button.style.setProperty('--wide-y', service.wide[1] + '%')
  }
  button.setAttribute('aria-label', service.name + '. ' + service.desc)
  const plate = document.createElement('span')
  plate.className = 'plate'
  plate.textContent = service.name
  const sub = document.createElement('small')
  sub.textContent = service.sub
  plate.append(sub)
  button.append(plate)
  stage.append(button)
  button.onpointerenter = e => { if (e.pointerType === 'mouse') introduce(button, service) }
  button.onpointerleave = e => { if (e.pointerType === 'mouse' && active === button) clear() }
  button.onfocus = () => introduce(button, service)
  button.onblur = () => { if (active === button) clear() }
  button.onclick = e => {
    if (edit) return
    introduce(button, service)
    if (e.detail && (e.pointerType === 'touch' || matchMedia('(hover:none)').matches) && tapped !== button) {
      tapped = button
      return
    }
    depart(stage, service)
  }
}

function addIsland(day, label, artworks) {
  const stage = document.createElement('section')
  stage.className = 'stage weekday-stage'
  stage.setAttribute('aria-label', label)
  const picture = document.createElement('picture')
  const img = new Image()
  img.className = 'map'
  img.alt = label + ' 작품 지도'
  img.onload = () => {
    stage.classList.add('ready')
    if (stage.isConnected) document.querySelector('#loading').hidden = true
  }
  img.onerror = () => {
    if (stage.isConnected) document.querySelector('#loading').textContent = '지도 그림을 불러오지 못했어요'
  }
  picture.append(img)
  stage.append(picture)
  atlas.append(stage)
  img.src = '/sky/pastel-v1/' + day + '.webp'
  for (const service of artworks) addSign(stage, service)
  for (let i = 0; i < 26; i++) {
    const spark = document.createElement('i')
    spark.className = 'spark'
    spark.style.cssText = `left:${8+Math.random()*84}%;top:${15+Math.random()*55}%;animation-delay:${Math.random()*2.6}s`
    stage.append(spark)
  }
  if (edit) stage.onclick = e => {
    const rect = stage.getBoundingClientRect()
    coords.hidden = false
    coords.textContent = `${label} · x ${((e.clientX-rect.left)/rect.width*100).toFixed(2)} · y ${((e.clientY-rect.top)/rect.height*100).toFixed(2)}`
  }
}
const picker = document.querySelector('#theme')
const requested = new URL(location.href).searchParams.get('day')
let selectedDay = Object.hasOwn(week, requested) ? requested : null
let currentDay
for (const [key, theme] of Object.entries(week)) {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.day = key
  button.dataset.kingdom = theme.label.split(' · ')[1]
  button.setAttribute('aria-label', theme.label)
  button.textContent = theme.label[0]
  button.onclick = () => {
    selectedDay = key === seoulDay() ? null : key
    const url = new URL(location.href)
    if (selectedDay) url.searchParams.set('day', selectedDay)
    else url.searchParams.delete('day')
    history.replaceState(null, '', url)
    displayTheme()
  }
  picker.append(button)
}

function displayTheme() {
  const key = selectedDay || seoulDay()
  if (key === currentDay || leaving) return
  currentDay = key
  for (const button of picker.children) button.setAttribute('aria-pressed', String(button.dataset.day === key))
  clear()
  const theme = week[key]
  gameArt.src = '/sky/superpower-v1/' + key + '.webp'
  document.body.dataset.day = key
  document.body.style.setProperty('--week-sky', theme.sky)
  document.body.style.setProperty('--week-ground', theme.ground)
  atlas.replaceChildren()
  document.querySelector('#loading').hidden = false
  const visible = services.filter(service => theme.positions[service.sub]).map(service => {
    const [px, py] = theme.positions[service.sub]
    return { ...service, wide: null, x: (px - 227.5) / 345 * 100, y: py / 307 * 100 }
  })
  addIsland(key, theme.label, visible)
  const soonCount = visible.filter(service => service.soon).length
  document.querySelector('#count').textContent = '✦ 서비스 ' + (visible.length - soonCount + 1) + '개' + (soonCount ? ' · 준비 중 ' + soonCount + '곳' : '')
}

displayTheme()
setInterval(displayTheme, 30000)
document.addEventListener('visibilitychange', () => { if (!document.hidden) displayTheme() })
const hint = document.createElement('div')
hint.className = 'mobile-hint'
hint.textContent = '궁금한 작품의 팻말을 톡 눌러봐!'
document.body.append(hint)

let drag
atlas.onpointerdown = e => {
  if (e.target.closest('button')) return
  clear()
  if (!edit && e.pointerType === 'mouse' && atlas.scrollWidth > atlas.clientWidth) {
    drag = { x: e.clientX, scroll: atlas.scrollLeft }
    atlas.setPointerCapture(e.pointerId)
  }
}
atlas.onpointermove = e => { if (drag) atlas.scrollLeft = drag.scroll + drag.x - e.clientX }
atlas.onlostpointercapture = () => { drag = null }
document.addEventListener('keydown', e => { if (e.key === 'Escape') clear() })
addEventListener('pageshow', () => {
  leaving = false
  veil.classList.remove('on')
  atlas.querySelectorAll('.stage').forEach(stage => stage.style.removeProperty('--zoom'))
  clear()
})

function animate(t) {
  const w = fairy.offsetWidth, h = fairy.offsetHeight
  if (innerWidth <= 650 || reduced.matches) {
    destX = (innerWidth - w) / 2
    destY = innerHeight - h - 52
  } else if (active) {
    const r = active.getBoundingClientRect()
    destX = clamp(r.left + r.width/2 - w/2, 8, innerWidth-w-8)
    // Approach from below the row of signs, with the speech bubble beside the guide.
    destY = Math.max(r.bottom + 24, ...Array.from(active.parentNode.querySelectorAll('button'), b => b.getBoundingClientRect().bottom + 18))
  } else if (t - lastFlight >= 3000) {
    lastFlight = t
    destX = innerWidth * (.12 + Math.random() * .66)
    destY = innerHeight * (.52 + Math.random() * .20)
  }
  destY = clamp(destY, 8, innerHeight-h-8)
  const dx = destX - x
  if (Math.abs(dx) > 5) fairy.classList.toggle('flip', dx < 0)
  if (innerWidth <= 650 || reduced.matches) { x = destX; y = destY }
  else {
    x += dx * .035
    y += (destY-y) * .035
    if (Math.hypot(dx, destY-y) > 18) fairyTrail(x+w/2, y+h*.75, t)
  }
  fairy.style.transform = `translate(${x}px,${y}px)`
  if (bubble.classList.contains('show')) {
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight
    const side = x+w+bw+12 < innerWidth ? x+w : x-bw
    bubble.style.left = clamp(innerWidth <= 650 ? (innerWidth-bw)/2 : side, 8, innerWidth-bw-8) + 'px'
    bubble.style.top = clamp(innerWidth <= 650 ? y-bh : y+8, 8, innerHeight-bh-8) + 'px'
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
let welcomed = false
try { welcomed = sessionStorage.getItem('sky-welcome') === '1' } catch { /* Private browsing */ }
if (!welcomed) setTimeout(() => {
  if (active || leaving) return
  say('안녕! 안내 요정이야 ✦', innerWidth <= 650 ? '팻말을 누르면 소개해줄게. 한 번 더 누르면 출발이야!' : '팻말에 마우스를 올리면 내가 날아가서 소개해줄게!')
  try { sessionStorage.setItem('sky-welcome','1') } catch { /* Storage may be unavailable */ }
  setTimeout(() => { if (!active) clear() }, 4000)
}, 600)
