const recipients = {
  PC: 'Koreanme2010@hanwha.com',
  MJ: 'eagles@hanwha.com',
}

const subject = '[IT개발팀] 시스템 부하 완화를 위한 배치 작업 안내'
const text = `현재 일부 서비스에 처리 요청이 집중되어, 시스템 과부하 방지 솔루션이 부하 완화를 위한 배치 작업을 자동으로 실행하고 있습니다. 작업 중에는 일부 요청의 처리 시간이 평소보다 길어지거나 화면에 최신 데이터가 반영되기까지 다소 시간이 걸릴 수 있습니다.

IT개발팀에서 시스템 부하와 배치 진행 상황을 확인하고 있습니다. 이미 접수된 요청은 다시 제출하지 않으셔도 됩니다. 작업이 끝나고 서비스가 정상적으로 동작하는 것을 확인하면 다시 안내드리겠습니다.`

export async function sendNotice(env, body) {
  if (!Object.hasOwn(recipients, body.sender) || typeof body.id !== 'string' ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(body.id)) {
    return new Response(null, {status:400})
  }
  if (!env.RESEND_API_KEY) return new Response(null, {status:503})
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method:'POST',
      headers:{
        Authorization:'Bearer '+env.RESEND_API_KEY,
        'Content-Type':'application/json',
        'Idempotency-Key':'board-notice/'+body.sender+'/'+body.id,
      },
      body:JSON.stringify({from:'noreply@63map.com', to:[recipients[body.sender]], subject, text}),
    })
    if (!result.ok || !(await result.json()).id) return new Response(null, {status:502})
    return Response.json({recipient:recipients[body.sender]})
  } catch {
    return new Response(null, {status:502})
  }
}
