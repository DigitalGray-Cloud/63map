import test from 'node:test'
import assert from 'node:assert/strict'
import { timingSafeEqual, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from '../worker.js'

test('read pointers and replies', async t => {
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
    CHAT_MASTER_PASSWORD:'master-test'}
  if (!crypto.subtle.timingSafeEqual) Object.defineProperty(crypto.subtle,'timingSafeEqual',{value:timingSafeEqual,configurable:true})
  const call=(action,params={},token='')=>worker.fetch(new Request('https://board.test',{
    method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({action,...params})}),env)
  const mj=(await (await call('login',{password:'first-test'})).json()).token
  const pcLogin=await (await call('login',{password:'second-test'})).json()
  const masterLogin=await (await call('login',{password:'master-test'})).json()
  assert.deepEqual([pcLogin.actor,pcLogin.master,masterLogin.actor,masterLogin.master],['PC',false,'PC',true])
  const pc=masterLogin.token, plainPc=pcLogin.token
  const list=async token=>(await call('list',{},token)).json()
  // CHAT_PC_PASSWORD overrides the stored PC password; the old one then no longer signs in as PC.
  const overridden={...env,CHAT_PC_PASSWORD:'new-pc-test',CHAT_MJ_PASSWORD:'new-mj-test',CHAT_MASTER_PASSWORD:'second-test'}
  const tryLogin=password=>worker.fetch(new Request('https://board.test',{method:'POST',body:JSON.stringify({action:'login',password})}),overridden).then(r=>r.json())
  assert.deepEqual(await tryLogin('new-pc-test').then(r=>[r.actor,r.master]),['PC',false])
  assert.deepEqual(await tryLogin('second-test').then(r=>[r.actor,r.master]),['PC',true])
  assert.deepEqual(await tryLogin('new-mj-test').then(r=>[r.actor,r.master]),['MJ',false])
  const oldMj=await worker.fetch(new Request('https://board.test',{method:'POST',body:JSON.stringify({action:'login',password:'first-test'})}),overridden)
  assert.equal(oldMj.status,401)

  // Only the master sees MJ's entries per Korean day; plain PC and MJ get neither entries nor read pointers.
  const today=new Date(Date.now()+9*3600_000).toISOString().slice(0,10)
  await call('login',{password:'first-test'})
  await call('login',{password:'second-test'})
  await call('login',{password:'wrong'})
  assert.deepEqual((await list(pc)).visits,[{day:today,count:3}])
  for (const token of [mj,plainPc]) {
    const hidden=await list(token)
    assert.equal(hidden.visits,undefined)
    assert.equal(hidden.peerRead,undefined)
  }
  // A renewed master session stays master; a renewed PC session does not become one.
  const renewedMaster=await (await call('activity',{},pc)).json()
  assert.equal(renewedMaster.master,true)
  assert.equal((await (await call('activity',{},plainPc)).json()).master,false)
  assert.equal((await call('list',{},plainPc.replace('.PC.','.PM.'))).status,401)

  // Reading before any message exists is harmless.
  assert.equal((await call('read',{id:5},mj)).status,200)
  assert.equal((await list(pc)).peerRead,0)

  assert.equal((await call('send',{id:randomUUID(),text:'hello'},pc)).status,200)
  assert.equal((await call('send',{id:randomUUID(),text:'photo',photo:'/9j/AAAA'},pc)).status,200)
  let state=await list(pc)
  assert.equal(state.peerRead,0)
  const [first,second]=state.items

  // MJ reads the first message only; the pointer never passes the newest message or moves back.
  await call('read',{id:first.id},mj)
  assert.equal((await list(pc)).peerRead,first.id)
  await call('read',{id:999},mj)
  assert.equal((await list(pc)).peerRead,second.id)
  await call('read',{id:first.id},mj)
  assert.equal((await list(pc)).peerRead,second.id)
  assert.equal((await list(mj)).peerRead,undefined)
  assert.equal((await call('read',{id:'x'},mj)).status,400)

  // Replies quote their original; a reply to a missing or later message stays a plain message.
  assert.equal((await call('send',{id:randomUUID(),text:'answer',replyTo:second.id},mj)).status,200)
  assert.equal((await call('send',{id:randomUUID(),text:'ghost',replyTo:999},mj)).status,200)
  assert.equal((await call('send',{id:randomUUID(),text:'bad',replyTo:'1'},mj)).status,400)
  state=await list(mj)
  const [answer,ghost]=state.items.slice(2)
  assert.deepEqual(answer.reply,{id:second.id,sender:'PC',text:'photo',hasPhoto:1})
  assert.equal(ghost.reply,undefined)
  assert.equal(first.reply,undefined)
})
