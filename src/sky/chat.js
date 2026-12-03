import './chat.css'

// 챗 화면은 /pc 에서만 이 파일과 함께 만들어진다(첫 화면 HTML·코드에는 흔적을 남기지 않는다).
document.querySelector('#loading').insertAdjacentHTML('beforebegin', `
<button id="chat-key" type="button" aria-label="마카롱"><img src="/sky/fairy-macaron.png" width="40" height="20" alt=""></button>
<dialog id="chat-room" aria-label="대화">
  <header><button type="button" data-close aria-label="닫기">×</button></header>
  <form id="chat-login" novalidate><input name="password" type="password" aria-label="비밀번호" enterkeyhint="go" autocomplete="current-password" required></form>
  <section id="chat-panel" hidden>
    <div class="chat-who"><span>작성자 <strong id="chat-sender"></strong></span><button type="button" id="chat-mail" disabled>메일 전송</button></div>
    <details id="chat-visits" hidden><summary></summary><ul></ul></details>
    <div id="chat-scroll"><button id="chat-older" hidden>이전 대화 보기</button><div id="chat-messages"></div></div>
    <div id="chat-emojis" hidden aria-label="이모티콘 선택"></div>
    <div id="chat-reply" hidden><div><b></b><span></span></div><button type="button" aria-label="답장 취소">×</button></div>
    <div id="chat-preview" hidden><img alt="첨부할 사진"><button type="button" aria-label="사진 첨부 취소">×</button></div>
    <input type="file" id="chat-file" accept="image/*" hidden>
    <form id="chat-compose"><button type="button" id="chat-attach" aria-label="사진 첨부">📷</button><button type="button" id="chat-smile" aria-expanded="false" aria-controls="chat-emojis" aria-label="이모티콘">☺</button><textarea rows="1" maxlength="2000" aria-label="메시지" placeholder="메시지 입력"></textarea><button>전송</button></form>
  </section>
  <p id="chat-status" role="status"></p>
</dialog>
<dialog id="photo-viewer" aria-label="게시판 사진">
  <div class="photo-tools"><button type="button" data-smaller aria-label="사진 축소">−</button><output>100%</output><button type="button" data-larger aria-label="사진 확대">+</button><button type="button" data-dismiss aria-label="사진 닫기" autofocus>×</button></div>
  <div class="photo-viewport"><img alt=""></div>
</dialog>
`)

const $ = selector => document.querySelector(selector)
const room = $('#chat-room')
const login = $('#chat-login')
const panel = $('#chat-panel')
let actor = ''
const mail = $('#chat-mail')
const mailRequests = new Map()
let mailPending = false
const compose = $('#chat-compose')
const draft = compose.querySelector('textarea')
const emojiTray = $('#chat-emojis')
const smile = $('#chat-smile')
const attach = $('#chat-attach')
const fileInput = $('#chat-file')
const preview = $('#chat-preview')
let photo = '', preparing = false
const older = $('#chat-older')
const scroll = $('#chat-scroll')
const status = $('#chat-status')
const messages = $('#chat-messages')
const zone = {timeZone:'Asia/Seoul'}
const date = new Intl.DateTimeFormat('ko-KR',{...zone,year:'numeric',month:'long',day:'numeric',weekday:'short'})
const time = new Intl.DateTimeFormat('ko-KR',{...zone,hour:'numeric',minute:'2-digit'})
let session, token, timer, first, last, lastDay, retry
const roomLifetime = 60_000
let renewalTimer, lastRenewed, renewing = false
let closeTimer, closesAt
let reading = false
const replyBar = $('#chat-reply')
let replyTarget = null
let peerRead = 0, seenMax = 0, sentRead = 0, sendingRead = false
const rowItems = new WeakMap()
const visitsBox = $('#chat-visits')
const visitDay = new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',month:'long',day:'numeric',weekday:'short'})
let visitsShown = ''
let tapCount = 0
let lastTap = -Infinity
const shortcut = /^\/pc\/?$/.test(location.pathname)
if (!shortcut) $('#chat-key').disabled = true
$('#chat-key').onclick = event => {
  if (!shortcut) return
  const touch = event.pointerType ? event.pointerType === 'touch' : matchMedia('(pointer: coarse)').matches
  if (!touch) {
    const now = performance.now()
    tapCount = now-lastTap <= 550 ? tapCount+1 : 1
    lastTap = now
    if (tapCount < 5) return
    tapCount=0
  }
  session = new AbortController()
  room.showModal()
  closesAt = Date.now() + roomLifetime
  closeTimer = setTimeout(checkIdleTimer, roomLifetime)
  login.elements.password.focus()
}
function checkIdleTimer() {
  if (!room.open) return
  const remaining = closesAt-Date.now()
  if (remaining <= 0) room.close()
  else closeTimer = setTimeout(checkIdleTimer, remaining)
}
function scheduleRenewal() {
  if (!token || renewing || renewalTimer) return
  renewalTimer = setTimeout(renew, Math.max(0, lastRenewed + 5000 - Date.now()))
}
async function renew() {
  renewalTimer = null
  const current = session
  const activityDeadline = closesAt
  renewing = true
  let retry = false
  lastRenewed = Date.now()
  try {
    const result = await api('activity')
    if (current === session && room.open) token = result.token
  } catch (error) { retry = error.name !== 'AbortError' }
  finally {
    if (current === session && !current.signal.aborted) {
      renewing = false
      if (room.open && (retry || closesAt > activityDeadline)) scheduleRenewal()
    }
  }
}
function recordActivity(event) {
  if (!event.isTrusted || !room.open || document.hidden) return
  closeIfExpired()
  if (!room.open) return
  closesAt = Date.now() + roomLifetime
  scheduleRenewal()
}
function closeIfExpired() {
  if (room.open && Date.now() >= closesAt) room.close()
}
document.addEventListener('visibilitychange', closeIfExpired)
window.addEventListener('pageshow', closeIfExpired)
window.addEventListener('focus', closeIfExpired)
room.querySelector('[data-close]').onclick = () => room.close()
room.onclose = () => {
  clearTimeout(renewalTimer)
  renewalTimer = null
  renewing = false
  clearTimeout(closeTimer)
  session.abort()
  clearTimeout(timer)
  reading = false
  token = retry = null
  first = last = 0
  peerRead = seenMax = sentRead = 0
  sendingRead = false
  readObserver.disconnect()
  clearReply()
  visitsShown = ''
  visitsBox.hidden = true
  visitsBox.open = false
  lastDay = ''
  if (viewer.open) viewer.close()
  photoObserver.disconnect()
  clearPhoto()
  messages.replaceChildren()
  login.reset()
  login.hidden = false
  login.elements.password.readOnly = false
  login.elements.password.removeAttribute('aria-invalid')
  panel.hidden = true
  actor = draft.value = status.textContent = ''
  $('#chat-sender').textContent=''
  mailRequests.clear()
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
  if (action==='mail' && response.status===503) throw new Error('메일 발송 설정이 필요해요.')
  if (action==='mail' && response.status===502) throw new Error('메일 발송 접수를 확인하지 못했어요. 다시 시도해 주세요.')
  if (!response.ok) throw new Error(response.status===401 ? '비밀번호를 확인해 주세요.' : response.status===429 ? '30분 뒤 다시 시도해 주세요.' : '연결을 확인하고 다시 시도해 주세요.')
  return response.json()
}
function errorMessage(error) {
  if (error.name!=='AbortError' && room.open) status.textContent = error.message
}
login.oninput = () => {
  login.elements.password.removeAttribute('aria-invalid')
  status.textContent=''
}
room.addEventListener('click', event => {
  if (event.target !== room || login.hidden) return
  const box = room.getBoundingClientRect()
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) room.close()
})
login.onsubmit = async event => {
  event.preventDefault()
  const field = login.elements.password
  if (field.readOnly || !field.value) return
  field.readOnly = true
  try {
    const result = await api('login',{password:login.elements.password.value})
    token = result.token
    lastRenewed = Date.now()
    login.reset()
    login.hidden = true
    panel.hidden = false
    status.textContent = ''
    actor=result.actor
    $('#chat-sender').textContent=actor
    panel.dataset.sender=actor
    updateComposer()
    sync()
  } catch (e) {
    if (room.open) { field.setAttribute('aria-invalid','true'); field.select() }
    errorMessage(e)
  } finally { field.readOnly = false }
}
function element(tag, text, cls) {
  const el = document.createElement(tag)
  el.textContent = text
  if (cls) el.className = cls
  return el
}
const photoObserver = new IntersectionObserver(entries => {
  for (const {target,isIntersecting} of entries) {
    if (!isIntersecting || target.dataset.loading) continue
    target.dataset.loading='1'
    api('photo',{id:Number(target.dataset.id)}).then(({jpeg})=>{
      if (target.isConnected) target.src='data:image/jpeg;base64,'+jpeg
      photoObserver.unobserve(target)
    }).catch(error=>{
      delete target.dataset.loading
      errorMessage(error)
    })
  }
},{root:scroll,rootMargin:'120px'})

const viewer = $('#photo-viewer')
for (const surface of [room,viewer]) {
  for (const type of ['pointermove','pointerdown','touchmove','keydown','input','wheel','click']) {
    surface.addEventListener(type, recordActivity, {capture:true, passive:true})
  }
}
const viewport = viewer.querySelector('.photo-viewport')
const fullPhoto = viewport.querySelector('img')
const smaller = viewer.querySelector('[data-smaller]')
const larger = viewer.querySelector('[data-larger]')
let zoom = 1
function sizePhoto() {
  if (!viewer.open || !fullPhoto.naturalWidth) return
  const fitWidth = Math.min(viewport.clientWidth, viewport.clientHeight * fullPhoto.naturalWidth / fullPhoto.naturalHeight)
  fullPhoto.style.width = Math.floor(fitWidth * zoom) + 'px'
  viewer.querySelector('output').textContent = Math.round(zoom*100) + '%'
  smaller.disabled = zoom <= 1
  larger.disabled = zoom >= 4
}
new ResizeObserver(sizePhoto).observe(viewport)
fullPhoto.onload = sizePhoto
smaller.onclick = () => { zoom /= 2; sizePhoto() }
larger.onclick = () => { zoom *= 2; sizePhoto() }
viewer.querySelector('[data-dismiss]').onclick = () => viewer.close()
viewer.onclose = () => { fullPhoto.removeAttribute('src'); fullPhoto.alt='' }
function openPhoto(img) {
  closeIfExpired()
  if (!room.open || !token || !img.naturalWidth) return
  zoom = 1
  fullPhoto.alt = img.alt
  fullPhoto.src = img.src
  viewer.showModal()
  viewport.scrollTo(0,0)
  sizePhoto()
}

// A message counts as read once at least half of it (or half the view) was on screen while the page was visible.
const readObserver = new IntersectionObserver(entries => {
  if (document.hidden || !room.open) return
  for (const {target,isIntersecting,intersectionRect,rootBounds,intersectionRatio} of entries) {
    if (!isIntersecting || (intersectionRatio<.5 && intersectionRect.height<(rootBounds?.height ?? Infinity)*.5)) continue
    target.dataset.seen='1'
    readObserver.unobserve(target)
    seenMax=Math.max(seenMax,Number(target.dataset.id))
  }
  sendRead()
},{root:scroll,threshold:[.1,.5]})
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !room.open) return
  for (const row of messages.querySelectorAll('.chat-row:not([data-seen])')) { readObserver.unobserve(row); readObserver.observe(row) }
})
async function sendRead() {
  if (sendingRead || seenMax<=sentRead || !token) return
  const current=session, id=seenMax
  sendingRead=true
  try {
    await api('read',{id})
    if (current===session) sentRead=Math.max(sentRead,id)
  } catch { /* retried below */ }
  finally { if (current===session) { sendingRead=false; if (seenMax>sentRead && room.open) setTimeout(sendRead,1000) } }
}
function markRead(mark) {
  mark.className = 'chat-read'
  mark.textContent = '읽음'
  mark.title = '상대가 읽었어요'
}
function updateUnread() {
  for (const mark of messages.querySelectorAll('.chat-unread')) {
    if (Number(mark.closest('.chat-row').dataset.id)<=peerRead) markRead(mark)
  }
}
// PC only: how many times MJ entered the room on each day.
function showVisits(visits) {
  const key = JSON.stringify(visits ?? null)
  if (key===visitsShown) return
  visitsShown = key
  visitsBox.hidden = !visits
  if (!visits) return
  const today = new Date(Date.now()+9*3600_000).toISOString().slice(0,10)
  const label = day => visitDay.format(new Date(day+'T00:00:00Z'))
  visitsBox.querySelector('summary').textContent = 'MJ 오늘 '+(visits.find(v => v.day===today)?.count ?? 0)+'번 접속'
  const list = visitsBox.querySelector('ul')
  list.replaceChildren(...visits.map(v => element('li',label(v.day)+' · '+v.count+'번')))
  if (!visits.length) list.append(element('li','최근 7일 접속 기록이 없어요'))
}
function quoteText(item) { return item.text || (item.hasPhoto ? '사진' : '') }
function setReply(item) {
  if (!actor) return
  replyTarget=item
  replyBar.querySelector('b').textContent=item.sender+'에게 답장'
  replyBar.querySelector('span').textContent=quoteText(item)
  replyBar.hidden=false
  draft.focus()
}
function clearReply() {
  replyTarget=null
  replyBar.hidden=true
}
replyBar.querySelector('button').onclick=() => { clearReply(); draft.focus() }
async function jumpTo(id) {
  let row
  for (let page=0; !(row=messages.querySelector(`.chat-row[data-id="${id}"]`)) && page<20 && !older.hidden; page++) {
    if (!await loadOlder()) return
  }
  if (!row) { status.textContent='원래 메시지를 찾지 못했어요.'; return }
  row.scrollIntoView({block:'center',behavior:'smooth'})
  row.classList.remove('chat-flash')
  void row.offsetWidth
  row.classList.add('chat-flash')
}
let swipe = null, swallowClick = false
messages.addEventListener('pointerdown', event => {
  const row = event.target.closest('.chat-row')
  if (!row || event.pointerType==='mouse' || !actor) return
  swipe = {row,id:event.pointerId,x:event.clientX,y:event.clientY,dx:0,active:false}
})
messages.addEventListener('pointermove', event => {
  if (!swipe || event.pointerId!==swipe.id) return
  const dx = event.clientX-swipe.x, dy = event.clientY-swipe.y
  if (!swipe.active) {
    if (Math.abs(dy)>10 && Math.abs(dy)>=Math.abs(dx)) { swipe=null; return }
    if (Math.abs(dx)<10) return
    swipe.active=true
    swipe.row.setPointerCapture(event.pointerId)
    swipe.row.classList.add('chat-swiping')
  }
  const reached = Math.abs(swipe.dx)>=50
  swipe.dx = Math.max(-72,Math.min(72,dx))
  if (!reached && Math.abs(swipe.dx)>=50) navigator.vibrate?.(8)
  swipe.row.style.transform=`translateX(${swipe.dx}px)`
  swipe.row.style.setProperty('--reply-hint',String(Math.min(1,Math.abs(swipe.dx)/50)))
})
function endSwipe(event) {
  if (!swipe || event.pointerId!==swipe.id) return
  const {row,dx,active} = swipe
  swipe=null
  if (!active) return
  swallowClick=true
  setTimeout(() => { swallowClick=false })
  row.classList.remove('chat-swiping')
  row.style.transform=''
  row.style.removeProperty('--reply-hint')
  if (event.type==='pointerup' && Math.abs(dx)>=50) setReply(rowItems.get(row))
}
messages.addEventListener('pointerup', endSwipe)
messages.addEventListener('pointercancel', endSwipe)
messages.addEventListener('click', event => {
  if (swallowClick) { event.stopPropagation(); event.preventDefault(); swallowClick=false }
}, true)

function draw(items, previousDay) {
  const fragment = document.createDocumentFragment()
  for (const item of items) {
    const day = date.format(item.at)
    if (day!==previousDay) fragment.append(element('p',day,'chat-date'))
    previousDay = day
    const row = element('article','','chat-row')
    row.dataset.sender = item.sender
    row.dataset.id = item.id
    rowItems.set(row,item)
    const stamp = element('time',time.format(item.at))
    stamp.dateTime = new Date(item.at).toISOString()
    stamp.title = day+' '+stamp.textContent
    row.append(element('b',item.sender))
    const replyButton = element('button','↩','chat-reply-button')
    replyButton.type = 'button'
    replyButton.setAttribute('aria-label',item.sender+'의 메시지에 답장')
    replyButton.onclick = () => setReply(item)
    row.append(replyButton)
    if (item.reply) {
      const quote = element('button','','chat-quote')
      quote.type = 'button'
      quote.append(element('b',item.reply.sender+'에게 답장'),element('span',quoteText(item.reply)))
      quote.onclick = () => jumpTo(item.reply.id)
      row.append(quote)
    }
    if (item.hasPhoto) {
      const img = document.createElement('img')
      img.alt = item.sender+'의 사진'
      img.className = 'chat-photo'
      img.dataset.id = item.id
      const button = element('button','','photo-thumb')
      button.type = 'button'
      button.disabled = true
      button.setAttribute('aria-label',img.alt+' 크게 보기')
      img.onload = () => { button.disabled = false }
      button.onclick = () => openPhoto(img)
      button.append(img)
      row.append(button)
      photoObserver.observe(img)
    }
    if (item.text) row.append(element('p',item.text))
    const meta = element('span','','chat-meta')
    if (item.sender===actor) {
      const unread = element('span','1','chat-unread')
      unread.title = '상대가 아직 읽지 않았어요'
      if (item.id<=peerRead) markRead(unread)
      meta.append(unread)
    }
    meta.append(stamp)
    row.append(meta)
    readObserver.observe(row)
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
    const result = await api('list',{after:last || undefined})
    if (current.signal.aborted) return
    peerRead = Math.max(peerRead,result.peerRead || 0)
    showVisits(result.visits)
    if (result.items.length) {
      const nearBottom = !last || scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<55
      if (!first) { first=result.items[0].id; older.hidden=!result.more }
      messages.append(draw(result.items,lastDay))
      last=result.items.at(-1).id
      lastDay=date.format(result.items.at(-1).at)
      if (nearBottom) scroll.scrollTop=scroll.scrollHeight
    }
    updateUnread()
    if (status.textContent==='대화를 다시 연결하고 있어요.') status.textContent=''
  } catch { if (!current.signal.aborted) status.textContent='대화를 다시 연결하고 있어요.' }
  if (!current.signal.aborted && room.open) { reading=false; timer=setTimeout(sync,2200) }
}
async function loadOlder() {
  if (older.disabled) return false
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
    return true
  } catch(e) { errorMessage(e); return false }
  finally {older.disabled=false}
}
older.onclick = loadOlder
function setEmoji(open) {
  emojiTray.hidden=!open
  smile.setAttribute('aria-expanded',String(open))
}
mail.onclick = async () => {
  const role = actor
  if (!role || mailPending) return
  const current = session
  if (!mailRequests.has(role)) mailRequests.set(role,crypto.randomUUID())
  mailPending = mail.disabled = true
  status.textContent = '메일 전송 중…'
  try {
    const {recipient} = await api('mail',{id:mailRequests.get(role)})
    mailRequests.delete(role)
    if (room.open && current===session) status.textContent = recipient+' 발송 접수 완료'
  } catch (error) {
    if (current===session) errorMessage(error)
  } finally {
    mailPending = false
    mail.disabled = !actor
  }
}
function updateComposer() {
  mail.disabled = !actor || mailPending
  attach.disabled=draft.disabled=smile.disabled=compose.lastElementChild.disabled=!actor
  if (actor) draft.focus()
}
function clearPhoto() {
  fileInput.value=''
  preparing=false
  photo=''
  preview.hidden=true
  preview.querySelector('img').removeAttribute('src')
}
preview.querySelector('button').onclick=clearPhoto
attach.onclick=()=>fileInput.click()
fileInput.onchange=async () => {
  const file=fileInput.files[0]
  if (!file) return
  const current=session
  preparing=true
  let url
  try {
    if (file.size>25*1024*1024) throw new Error('25MB 이하 사진을 선택해 주세요.')
    url=URL.createObjectURL(file)
    const img=new Image()
    img.src=url
    await img.decode()
    if (current.signal.aborted || fileInput.files[0]!==file) return
    const scale=Math.min(1,1600/Math.max(img.width,img.height))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(img.width*scale))
    canvas.height=Math.max(1,Math.round(img.height*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    let data=canvas.toDataURL('image/jpeg',.84)
    for (const quality of [.68,.5,.32]) {
      if (data.length<=700000) break
      data=canvas.toDataURL('image/jpeg',quality)
    }
    if (data.length>700000) throw new Error('더 작은 사진을 선택해 주세요.')
    photo=data.split(',')[1]
    preview.querySelector('img').src=data
    preview.hidden=false
    status.textContent=''
  } catch(error) {
    if (!current.signal.aborted && fileInput.files[0]===file) {
      clearPhoto()
      status.textContent=error.name==='EncodingError' ? '이 사진을 읽을 수 없어요. JPG 또는 PNG 사진을 선택해 주세요.' : error.message
    }
  } finally {
    if (url) URL.revokeObjectURL(url)
    if (!current.signal.aborted && fileInput.files[0]===file) preparing=false
  }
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
  if ((!text && !photo) || preparing || !actor || draft.readOnly) return
  const replyTo=replyTarget?.id
  if (!retry || retry.text!==text || retry.photo!==photo || retry.replyTo!==replyTo) retry={id:crypto.randomUUID(),text,photo,replyTo}
  draft.readOnly=true
  preview.querySelector('button').disabled=true
  attach.disabled=smile.disabled=compose.lastElementChild.disabled=true
  setEmoji(false)
  try {
    await api('send',retry)
    clearPhoto()
    clearReply()
    draft.value=''
    retry=null
    status.textContent=''
    scroll.scrollTop=scroll.scrollHeight
    sync()
  } catch(e) {errorMessage(e)}
  finally {
    preview.querySelector('button').disabled=false
    draft.readOnly=false
    updateComposer()
  }
}
