import './chat.css'

const $ = selector => document.querySelector(selector)
const room = $('#chat-room')
const login = $('#chat-login')
const panel = $('#chat-panel')
let actor = '', revision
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
  revision=undefined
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

function setPostText(row,text) {
  let paragraph=row.querySelector('.post-text')
  if (!text) { paragraph?.remove(); return }
  if (!paragraph) {
    paragraph=element('p','','post-text')
    row.querySelector('time').before(paragraph)
  }
  paragraph.textContent=text
}
function removePost(row) {
  if (viewer.open && fullPhoto.src===row.querySelector('img')?.src) viewer.close()
  const heading=row.previousElementSibling
  row.remove()
  if (heading?.matches('.chat-date') && !heading.nextElementSibling?.matches('article')) heading.remove()
  lastDay=messages.lastElementChild?.dataset.day || ''
}
function postActions(row,item) {
  const controls=element('div','','post-actions')
  const edit=element('button','수정')
  const erase=element('button','삭제')
  controls.append(edit,erase)
  row.append(controls)
  function start(mode) {
    controls.hidden=true
    const form=document.createElement('form')
    form.className='post-editor'
    const editing=mode==='edit'
    const input=document.createElement('textarea')
    if (editing) {
      input.value=row.querySelector('.post-text')?.textContent || ''
      input.maxLength=2000
      input.setAttribute('aria-label','글 수정')
      form.append(input)
    } else form.append(element('span',item.hasPhoto?'글과 첨부사진을 삭제할까요?':'글을 삭제할까요?'))
    const save=element('button',editing?'저장':'삭제 확인')
    const cancel=element('button','취소')
    cancel.type='button'
    function finish() { form.remove(); controls.hidden=false }
    cancel.onclick=finish
    form.append(save,cancel)
    row.append(form)
    if (editing) input.focus()
    else cancel.focus()
    form.onsubmit=async event=>{
      event.preventDefault()
      const text=input.value.trim()
      if (editing && !text && !item.hasPhoto) { status.textContent='글 내용을 입력해 주세요.'; return }
      if (save.disabled) return
      save.disabled=cancel.disabled=true
      input.readOnly=true
      try {
        await api(mode,editing?{id:item.id,text}:{id:item.id})
        if (!row.isConnected) return
        if (editing) setPostText(row,text)
        else removePost(row)
        finish()
      } catch(error) { errorMessage(error) }
      finally { save.disabled=cancel.disabled=input.readOnly=false }
    }
  }
  edit.onclick=()=>start('edit')
  erase.onclick=()=>start('delete')
}
function draw(items, previousDay) {
  const fragment = document.createDocumentFragment()
  for (const item of items) {
    const day = date.format(item.at)
    if (day!==previousDay) fragment.append(element('p',day,'chat-date'))
    previousDay = day
    const row = element('article','','chat-row')
    row.dataset.sender = item.sender
    row.dataset.id=item.id
    row.dataset.day=day
    const stamp = element('time',time.format(item.at))
    stamp.dateTime = new Date(item.at).toISOString()
    stamp.title = day+' '+stamp.textContent
    row.append(element('b',item.sender))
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
    row.append(stamp)
    setPostText(row,item.text)
    if (actor===item.sender) postActions(row,item)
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
    const result = await api('list',{after:last || undefined,since:revision})
    if (current.signal.aborted) return
    if (result.items.length) {
      const nearBottom = !last || scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<55
      if (!first) { first=result.items[0].id; older.hidden=!result.more }
      messages.append(draw(result.items,lastDay))
      last=result.items.at(-1).id
      lastDay=date.format(result.items.at(-1).at)
      if (nearBottom) scroll.scrollTop=scroll.scrollHeight
    }
    for (const change of result.changes) {
      const row=messages.querySelector('article[data-id="'+change.id+'"]')
      if (!row) continue
      if (change.text===null) removePost(row)
      else setPostText(row,change.text)
    }
    revision=result.revision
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
  if (!retry || retry.text!==text || retry.photo!==photo) retry={id:crypto.randomUUID(),text,photo}
  draft.readOnly=true
  preview.querySelector('button').disabled=true
  attach.disabled=smile.disabled=compose.lastElementChild.disabled=true
  setEmoji(false)
  try {
    await api('send',retry)
    clearPhoto()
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
