import test from 'node:test'
import assert from 'node:assert/strict'
import { timingSafeEqual, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from '../worker.js'

test('signed profiles own posts and attachments; email uses only the fixed notice', async t => {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'))
  function prepare(query, bindings = []) {
    const stmt=sql.prepare(query)
    return {bind:(...args)=>prepare(query,args), first:()=>stmt.get(...bindings),
      run:()=>stmt.run(...bindings), all:()=>({results:stmt.all(...bindings)})}
  }
  const env={DB:{prepare,batch:statements=>statements.map(s=>s.all())},
    CHAT_CREDENTIALS:JSON.stringify({passwords:{MJ:'first-test',PC:'second-test'},key:'local-test-signing-key'}),
    RESEND_API_KEY:'local-test'}
  if (!crypto.subtle.timingSafeEqual) Object.defineProperty(crypto.subtle,'timingSafeEqual',{value:timingSafeEqual,configurable:true})
  const call=(action,params={},token='')=>worker.fetch(new Request('https://board.test',{
    method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({action,...params})}),env)
  const mj=await (await call('login',{password:'first-test'})).json()
  const pc=await (await call('login',{password:'second-test'})).json()
  assert.equal(mj.actor,'MJ')
  assert.equal(pc.actor,'PC')
  const renewed=await (await call('activity',{sender:'PC'},mj.token)).json()
  assert.equal(renewed.actor,'MJ')
  assert.equal((await call('list',{},mj.token.replace('.MJ.','.PC.'))).status,401)
  assert.equal((await call('send',{id:randomUUID(),sender:'PC',text:'private message',photo:'/9j/AAAA'},renewed.token)).status,200)
  const list=await (await call('list',{},pc.token)).json()
  const [message]=list.items
  assert.equal(message.sender,'MJ')
  const target={id:message.id,sender:'MJ',text:'private edit'}
  for(const action of ['edit','delete']){
    assert.equal((await call(action,target)).status,401)
    assert.equal((await call(action,target,pc.token)).status,404)
  }
  assert.equal((await call('photo',target,mj.token)).status,200)
  assert.equal((await call('edit',target,mj.token)).status,200)
  const poll=await (await call('list',{after:message.id,since:list.revision},pc.token)).json()
  assert.equal(poll.changes[0].text,'private edit')
  const expected=readFileSync(new URL('./notice.txt',import.meta.url),'utf8').trimEnd()
  let recipient
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails')
    assert.deepEqual(JSON.parse(options.body),{from:'noreply@63map.com',to:[recipient],
      subject:'[IT개발팀] 시스템 부하 완화를 위한 배치 작업 안내',text:expected})
    return Response.json({id:'accepted'})
  })
  for(const [token,to] of [[mj.token,'eagles@hanwha.com'],[pc.token,'Koreanme2010@hanwha.com']]){
    recipient=to
    assert.equal((await call('mail',{id:randomUUID(),sender:'MJ',text:'private edit',photo:'/9j/AAAA',to:'ignored'},token)).status,200)
  }
  assert.equal((await call('delete',target,mj.token)).status,200)
  assert.equal((await call('photo',target,pc.token)).status,404)
  const final=await (await call('list',{since:poll.revision},pc.token)).json()
  assert.equal(final.items.length,0)
  assert.equal(final.changes[0].text,null)
})
