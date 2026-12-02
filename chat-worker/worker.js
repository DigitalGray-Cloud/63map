import { sendNotice } from './notice-mail.js'

const origins = new Set(['https://63map.com','https://www.63map.com','https://map63-database.web.app','https://map63-database.firebaseapp.com'])
const encoder = new TextEncoder()
const hex = buffer => Array.from(new Uint8Array(buffer), n => n.toString(16).padStart(2,'0')).join('')

async function handle(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, {status:204})
  if (request.method !== 'POST') return new Response(null, {status:405})
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return new Response(null,{status:400})
  const {passwords, key} = JSON.parse(env.CHAT_CREDENTIALS)
  const signer = await crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
  const sign = async value => hex(await crypto.subtle.sign('HMAC',signer,encoder.encode(value)))
  const now = Date.now()
  async function issueToken(sessionId, actor) {
    const ticket = (now+60_000)+'.'+sessionId+'.'+actor
    return Response.json({actor,token:ticket+'.'+await sign('board-role:'+ticket)})
  }
  if (body.action === 'login') {
    const id = await sign(request.headers.get('CF-Connecting-IP') || 'local')
    const locked = () => new Response(null,{status:429})
    if (!passwords?.PC || !passwords?.MJ || passwords.PC===passwords.MJ) return new Response(null,{status:503})
    const input = typeof body.password==='string' && body.password.length<=256 ? body.password : ''
    const [submitted,pc,mj] = await Promise.all([input,passwords.PC,passwords.MJ].map(sign))
    const matchesPC = crypto.subtle.timingSafeEqual(encoder.encode(submitted),encoder.encode(pc))
    const matchesMJ = crypto.subtle.timingSafeEqual(encoder.encode(submitted),encoder.encode(mj))
    const actor = matchesPC ? 'PC' : matchesMJ ? 'MJ' : null
    if (!actor) {
      // An unlocked counter has until=0. The tenth failure starts a fixed lock.
      const row = await env.DB.prepare(`
        INSERT INTO attempts(id,count,until) VALUES(?1,1,0)
        ON CONFLICT(id) DO UPDATE SET
          count = CASE WHEN until>0 AND until<=?2 THEN 1 ELSE count+1 END,
          until = CASE WHEN count>=9 AND (until=0 OR until>?2) THEN ?3 ELSE 0 END
        WHERE count<10 OR until<=?2
        RETURNING count
      `).bind(id,now,now+30*60_000).first()
      return !row || row.count>=10 ? locked() : new Response(null,{status:401})
    }
    const [state] = await env.DB.batch([
      env.DB.prepare('SELECT count FROM attempts WHERE id=? AND count>=10 AND until>?').bind(id,now),
      env.DB.prepare('DELETE FROM attempts WHERE id=? AND (count<10 OR until<=?)').bind(id,now)
    ])
    if (state.results.length) return locked()
    return issueToken(crypto.randomUUID(),actor)
  }
  const token = (request.headers.get('Authorization')||'').match(/^Bearer (\d{13}\.[0-9a-f-]{36}\.(?:MJ|PC))\.([0-9a-f]{64})$/)
  if (!token || +token[1].split('.')[0] <= now || !await crypto.subtle.verify('HMAC',signer,Uint8Array.from(token[2].match(/../g),v=>parseInt(v,16)),encoder.encode('board-role:'+token[1]))) return new Response(null,{status:401})
  const [,sessionId,actor] = token[1].split('.')
  if (body.action === 'activity') return issueToken(sessionId, actor)
  if (body.action === 'mail') return sendNotice(env,actor,body.id)
  if (body.action === 'send') {
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    const photo = body.photo ?? ''
    if (typeof photo !== 'string' || photo.length > 700000 || (photo && !/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(photo))) return new Response(null,{status:400})
    if ((!text && !photo) || text.length>2000 || typeof body.id!=='string' || !/^[a-f0-9-]{36}$/.test(body.id)) return new Response(null,{status:400})
    const nonce = sessionId+':'+body.id
    const insert = env.DB.prepare('INSERT INTO messages(nonce,sender,text,at) VALUES(?,?,?,?) ON CONFLICT(nonce) DO NOTHING').bind(nonce,actor,text,now)
    if (photo) {
      const attachment = env.DB.prepare('INSERT OR IGNORE INTO photos(message_id,jpeg) SELECT id,? FROM messages WHERE nonce=?').bind(photo,nonce)
      await env.DB.batch([insert,attachment])
    } else await insert.run()
    return Response.json({ok:true})
  }
  if (body.action==='edit' || body.action==='delete') {
    if (!Number.isSafeInteger(body.id) || body.id<1) return new Response(null,{status:400})
    if (body.action==='edit') {
      if (typeof body.text!=='string' || body.text.length>2000) return new Response(null,{status:400})
      const text = body.text.trim()
      const row = await env.DB.prepare(`UPDATE messages SET text=?1 WHERE id=?2 AND sender=?3
        AND (?1<>'' OR EXISTS(SELECT 1 FROM photos WHERE message_id=?2)) RETURNING id`).bind(text,body.id,actor).first()
      return row ? Response.json({ok:true}) : new Response(null,{status:404})
    }
    const [,deleted] = await env.DB.batch([
      env.DB.prepare('DELETE FROM photos WHERE message_id IN (SELECT id FROM messages WHERE id=? AND sender=?)').bind(body.id,actor),
      env.DB.prepare('DELETE FROM messages WHERE id=? AND sender=? RETURNING id').bind(body.id,actor)
    ])
    return deleted.results.length ? Response.json({ok:true}) : new Response(null,{status:404})
  }
  if (body.action === 'photo' && Number.isSafeInteger(body.id)) {
    const row = await env.DB.prepare('SELECT jpeg FROM photos WHERE message_id=?').bind(body.id).first()
    return row ? Response.json(row) : new Response(null,{status:404})
  }
  if (body.action !== 'list') return new Response(null,{status:400})
  const cursor = body.after ?? body.before ?? 0
  if (!Number.isSafeInteger(cursor) || cursor<0) return new Response(null,{status:400})
  const query = body.after ? 'WHERE id>? ORDER BY id' : 'WHERE id<? ORDER BY id DESC'
  const since = body.since
  if (since !== undefined && (!Number.isSafeInteger(since) || since<0)) return new Response(null,{status:400})
  const revision = await env.DB.prepare('SELECT COALESCE(MAX(seq),0) AS value FROM board_changes').first()
  const changes = since===undefined || since===revision.value ? [] : (await env.DB.prepare(`
    SELECT c.seq,c.message_id AS id,m.text FROM board_changes c
    LEFT JOIN messages m ON m.id=c.message_id WHERE c.seq>? AND c.seq<=? ORDER BY c.seq LIMIT 100
  `).bind(since,revision.value).all()).results
  const {results} = await env.DB.prepare('SELECT id,sender,text,at,EXISTS(SELECT 1 FROM photos WHERE message_id=messages.id) AS hasPhoto FROM messages '+query+' LIMIT 51').bind(cursor || Number.MAX_SAFE_INTEGER).all()
  const items = results.slice(0,50)
  return Response.json({changes,revision:changes.at(-1)?.seq ?? revision.value,items:body.after ? items : items.reverse(),more:results.length>50})
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin')
    if (origin && !origins.has(origin) && !(env.LOCAL_DEV==='1' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))) return new Response(null,{status:403})
    const res = await handle(request,env)
    res.headers.set('Cache-Control','no-store')
    if (origin) res.headers.set('Access-Control-Allow-Origin',origin)
    res.headers.set('Vary','Origin')
    res.headers.set('Access-Control-Allow-Headers','Content-Type, Authorization')
    res.headers.set('Access-Control-Allow-Methods','POST, OPTIONS')
    return res
  }
}
