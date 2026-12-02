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
    await env.DB.prepare('INSERT INTO visits(actor,at) VALUES(?,?)').bind(actor,now).run()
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
    const replyTo = body.replyTo ?? null
    if (replyTo!==null && (!Number.isSafeInteger(replyTo) || replyTo<1)) return new Response(null,{status:400})
    const nonce = sessionId+':'+body.id
    const statements = [env.DB.prepare('INSERT INTO messages(nonce,sender,text,at) VALUES(?,?,?,?) ON CONFLICT(nonce) DO NOTHING').bind(nonce,actor,text,now)]
    if (photo) statements.push(env.DB.prepare('INSERT OR IGNORE INTO photos(message_id,jpeg) SELECT id,? FROM messages WHERE nonce=?').bind(photo,nonce))
    // A reply may only point at an earlier message that exists.
    if (replyTo) statements.push(env.DB.prepare('INSERT OR IGNORE INTO replies(message_id,reply_to) SELECT m.id,q.id FROM messages m JOIN messages q ON q.id=? AND q.id<m.id WHERE m.nonce=?').bind(replyTo,nonce))
    await env.DB.batch(statements)
    return Response.json({ok:true})
  }
  if (body.action === 'read') {
    if (!Number.isSafeInteger(body.id) || body.id<1) return new Response(null,{status:400})
    // The pointer only moves forward and never past the newest message.
    await env.DB.prepare(`
      INSERT INTO reads(reader,message_id) SELECT ?1,MIN(?2,MAX(id)) FROM messages WHERE id IS NOT NULL HAVING COUNT(*)>0
      ON CONFLICT(reader) DO UPDATE SET message_id=MAX(message_id,excluded.message_id)
    `).bind(actor,body.id).run()
    return Response.json({ok:true})
  }
  if (body.action === 'photo' && Number.isSafeInteger(body.id)) {
    const row = await env.DB.prepare('SELECT jpeg FROM photos WHERE message_id=?').bind(body.id).first()
    return row ? Response.json(row) : new Response(null,{status:404})
  }
  if (body.action !== 'list') return new Response(null,{status:400})
  const cursor = body.after ?? body.before ?? 0
  if (!Number.isSafeInteger(cursor) || cursor<0) return new Response(null,{status:400})
  const query = body.after ? 'WHERE m.id>? ORDER BY m.id' : 'WHERE m.id<? ORDER BY m.id DESC'
  const [{results},{results:[peer]},visits] = await env.DB.batch([
    env.DB.prepare(`SELECT m.id,m.sender,m.text,m.at,EXISTS(SELECT 1 FROM photos WHERE message_id=m.id) AS hasPhoto,
      q.id AS replyId,q.sender AS replySender,substr(q.text,1,80) AS replyText,EXISTS(SELECT 1 FROM photos WHERE message_id=q.id) AS replyPhoto
      FROM messages m LEFT JOIN replies r ON r.message_id=m.id LEFT JOIN messages q ON q.id=r.reply_to `+query+' LIMIT 51').bind(cursor || Number.MAX_SAFE_INTEGER),
    env.DB.prepare('SELECT message_id FROM reads WHERE reader=?').bind(actor==='PC' ? 'MJ' : 'PC'),
    // Only PC sees how often MJ entered, counted per Korean calendar day over the last week.
    ...(actor==='PC' ? [env.DB.prepare(`SELECT date(at/1000+32400,'unixepoch') AS day,COUNT(*) AS count FROM visits
      WHERE actor='MJ' AND at>=? GROUP BY day ORDER BY day DESC`).bind(now-8*86_400_000)] : [])
  ])
  const items = results.slice(0,50).map(({replyId,replySender,replyText,replyPhoto,...item}) =>
    replyId ? {...item,reply:{id:replyId,sender:replySender,text:replyText,hasPhoto:replyPhoto}} : item)
  return Response.json({changes:[],items:body.after ? items : items.reverse(),more:results.length>50,peerRead:peer?.message_id ?? 0,
    ...(visits ? {visits:visits.results.slice(0,7)} : {})})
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
