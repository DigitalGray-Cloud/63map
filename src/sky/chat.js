import './chat.css'

const $ = selector => document.querySelector(selector)
const room = $('#chat-room')
const login = $('#chat-login')
const panel = $('#chat-panel')
const sender = $('#chat-sender')
const compose = $('#chat-compose')
const draft = compose.querySelector('textarea')
const emojiTray = $('#chat-emojis')
const smile = $('#chat-smile')
const older = $('#chat-older')
const scroll = $('#chat-scroll')
const status = $('#chat-status')
const messages = $('#chat-messages')
const zone = {timeZone:'Asia/Seoul'}
const date = new Intl.DateTimeFormat('ko-KR',{...zone,year:'numeric',month:'long',day:'numeric',weekday:'short'})
const time = new Intl.DateTimeFormat('ko-KR',{...zone,hour:'numeric',minute:'2-digit'})
let session, token, timer, first, last, lastDay, retry
const roomLifetime = 30_000
let closeTimer, closesAt
let reading = false
let lastTap = -Infinity
$('#chat-key').onclick = () => {
  const now = performance.now()
  if (now-lastTap < 480) {
    lastTap = -Infinity
    session = new AbortController()
    room.showModal()
    closesAt = Date.now() + roomLifetime
    closeTimer = setTimeout(() => room.close(), roomLifetime)
    login.elements.password.focus()
  } else lastTap = now
}
function closeIfExpired() {
  if (room.open && Date.now() >= closesAt) room.close()
}
document.addEventListener('visibilitychange', closeIfExpired)
window.addEventListener('pageshow', closeIfExpired)
window.addEventListener('focus', closeIfExpired)
room.querySelector('[data-close]').onclick = () => room.close()
room.onclose = () => {
  clearTimeout(closeTimer)
  session.abort()
  clearTimeout(timer)
  reading = false
  token = retry = null
  first = last = 0
  lastDay = ''
  messages.replaceChildren()
  login.reset()
  login.hidden = false
  login.querySelector('button').disabled = false
  panel.hidden = true
  sender.value = draft.value = status.textContent = ''
  older.hidden = true
  older.disabled = false
  setEmoji(false)
  $('#chat-key').focus()
}
async function api(action, data = {}) {
  closeIfExpired()
  if (!room.open) throw new DOMException('대화방이 닫혔어요.', 'AbortError')
  const response = await fetch(import.meta.env.VITE_CHAT_API || 'https://map63-macaron-chat.digitalgray1.workers.dev', {
    method:'POST', signal:session.signal,
    headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})},
    body:JSON.stringify({action,...data})
  })
  if (response.status===401 && action!=='login') { room.close(); throw new Error('세션이 만료됐어요.') }
  if (!response.ok) throw new Error(response.status===401 ? '비밀번호를 확인해 주세요.' : response.status===429 ? '5분 뒤 다시 시도해 주세요.' : '연결을 확인하고 다시 시도해 주세요.')
  return response.json()
}
function errorMessage(error) {
  if (error.name!=='AbortError' && room.open) status.textContent = error.message
}
login.onsubmit = async event => {
  event.preventDefault()
  const button = login.querySelector('button')
  button.disabled = true
  try {
    const result = await api('login',{password:login.elements.password.value})
    token = result.token
    login.reset()
    login.hidden = true
    panel.hidden = false
    status.textContent = ''
    sender.focus()
    sender.onchange()
    sync()
  } catch (e) { errorMessage(e) }
  finally { button.disabled = false }
}
function element(tag, text, cls) {
  const el = document.createElement(tag)
  el.textContent = text
  if (cls) el.className = cls
  return el
}
function draw(items, previousDay) {
  const fragment = document.createDocumentFragment()
  for (const item of items) {
    const day = date.format(item.at)
    if (day!==previousDay) fragment.append(element('p',day,'chat-date'))
    previousDay = day
    const row = element('article','','chat-row')
    row.dataset.sender = item.sender
    const stamp = element('time',time.format(item.at))
    stamp.dateTime = new Date(item.at).toISOString()
    stamp.title = day+' '+stamp.textContent
    row.append(element('b',item.sender),element('p',item.text),stamp)
    fragment.append(row)
  }
  return fragment
}
async function sync() {
  clearTimeout(timer)
  if (reading) return
  reading=true
  const current = session
  try {
    const result = await api('list',last ? {after:last} : {})
    if (current.signal.aborted) return
    if (result.items.length) {
      const nearBottom = !last || scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<55
      if (!first) { first=result.items[0].id; older.hidden=!result.more }
      messages.append(draw(result.items,lastDay))
      last=result.items.at(-1).id
      lastDay=date.format(result.items.at(-1).at)
      if (nearBottom) scroll.scrollTop=scroll.scrollHeight
    }
    if (status.textContent==='대화를 다시 연결하고 있어요.') status.textContent=''
  } catch { if (!current.signal.aborted) status.textContent='대화를 다시 연결하고 있어요.' }
  if (!current.signal.aborted && room.open) { reading=false; timer=setTimeout(sync,2200) }
}
older.onclick = async () => {
  older.disabled = true
  try {
    const {items,more} = await api('list',{before:first})
    const height = scroll.scrollHeight
    if (items.length) {
      const heading = messages.firstElementChild
      if (heading?.textContent===date.format(items.at(-1).at)) heading.remove()
      messages.prepend(draw(items,''))
      first=items[0].id
    }
    older.hidden=!more
    scroll.scrollTop+=scroll.scrollHeight-height
  } catch(e) {errorMessage(e)}
  finally {older.disabled=false}
}
function setEmoji(open) {
  emojiTray.hidden=!open
  smile.setAttribute('aria-expanded',String(open))
}
sender.onchange = () => {
  panel.dataset.sender=sender.value
  draft.disabled=smile.disabled=compose.lastElementChild.disabled=!sender.value
  if (sender.value) draft.focus()
}
smile.onclick = () => setEmoji(emojiTray.hidden)
for (const emoji of ['😊','😂','🥰','😍','🥹','😎','🤭','😭','💜','🩷','👍','👏','🎉','✨','🧚','🪽']) {
  const button=element('button',emoji)
  button.type='button'
  button.onclick=()=>{
    if (draft.value.length+emoji.length>2000) return
    draft.setRangeText(emoji,draft.selectionStart,draft.selectionEnd,'end')
    setEmoji(false)
    draft.focus()
  }
  emojiTray.append(button)
}
draft.onkeydown = event => {
  if (event.key==='Enter' && !event.shiftKey && !event.isComposing && event.keyCode!==229) {
    event.preventDefault()
    compose.requestSubmit()
  }
}
compose.onsubmit = async event => {
  event.preventDefault()
  const text=draft.value.trim()
  if (!text || !sender.value || draft.readOnly) return
  if (!retry || retry.text!==text || retry.sender!==sender.value) retry={id:crypto.randomUUID(),sender:sender.value,text}
  draft.readOnly=true
  sender.disabled=smile.disabled=compose.lastElementChild.disabled=true
  setEmoji(false)
  try {
    await api('send',retry)
    draft.value=''
    retry=null
    status.textContent=''
    scroll.scrollTop=scroll.scrollHeight
    sync()
  } catch(e) {errorMessage(e)}
  finally {
    draft.readOnly=sender.disabled=false
    sender.onchange()
  }
}
