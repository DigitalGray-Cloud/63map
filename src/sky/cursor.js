const FAIRY_SVG = `<svg width="48" height="48" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
  <ellipse cx="14" cy="22" rx="10" ry="6" fill="rgba(147,197,253,0.4)" stroke="#93C5FD" stroke-width="1" transform="rotate(-30 14 22)"/>
  <ellipse cx="34" cy="22" rx="10" ry="6" fill="rgba(147,197,253,0.4)" stroke="#93C5FD" stroke-width="1" transform="rotate(30 34 22)"/>
  <ellipse cx="24" cy="28" rx="6" ry="8" fill="#60A5FA"/>
  <circle cx="24" cy="18" r="8" fill="#FDE2E4"/>
  <path d="M16 14 Q18 8 24 10 Q30 8 32 14 Q30 15 24 13 Q18 15 16 14" fill="#BAE0FF"/>
  <circle cx="21" cy="17" r="1.5" fill="#0A2540"/><circle cx="27" cy="17" r="1.5" fill="#0A2540"/>
  <circle cx="21.8" cy="16.2" r="0.6" fill="white"/><circle cx="27.8" cy="16.2" r="0.6" fill="white"/>
  <ellipse cx="19" cy="20" rx="2" ry="1.2" fill="rgba(255,150,180,0.5)"/><ellipse cx="29" cy="20" rx="2" ry="1.2" fill="rgba(255,150,180,0.5)"/>
  <path d="M21.5 21 Q24 22.8 26.5 21" stroke="#60A5FA" stroke-width="1.1" fill="none" stroke-linecap="round"/>
  <text x="9" y="13" font-size="10" fill="#93C5FD">❄</text><text x="34" y="14" font-size="8" fill="#BAE0FF">✦</text>
  <line x1="30" y1="26" x2="38" y2="38" stroke="#93C5FD" stroke-width="1.5"/><text x="34" y="41" font-size="8" fill="#60A5FA">❄</text>
</svg>`;
class FairyCursor{
  constructor(){
    this.el=document.createElement('div'); this.el.id='fairy-guide'; this.el.innerHTML=FAIRY_SVG; document.body.appendChild(this.el);
    this.x=-100; this.y=-100; this.tx=-100; this.ty=-100; this.px=0; this.py=0; this.flip=false;
    this.off = innerWidth<820 || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(this.off){ this.el.style.display='none'; return; }
    addEventListener('mousemove', e=>{
      this.tx=e.clientX+18; this.ty=e.clientY-24;
      if(e.clientX<this.px-2 && !this.flip){ this.el.classList.add('flipped'); this.flip=true; }
      else if(e.clientX>this.px+2 && this.flip){ this.el.classList.remove('flipped'); this.flip=false; }
      if(Math.abs(e.clientX-this.px)+Math.abs(e.clientY-this.py)>14) this.dust();
      this.px=e.clientX; this.py=e.clientY;
    });
    addEventListener('click', () => this.burst());
    const loop=()=>{ this.x+=(this.tx-this.x)*.18; this.y+=(this.ty-this.y)*.18; this.el.style.left=this.x+'px'; this.el.style.top=this.y+'px'; requestAnimationFrame(loop); };
    loop();
  }
  dust(){ const d=document.createElement('div'); d.className='dust';
    d.style.left=(this.x+30+(Math.random()*8-4))+'px'; d.style.top=(this.y+38+(Math.random()*8-4))+'px'; d.style.setProperty('--dx',(Math.random()*20-10)+'px');
    document.body.appendChild(d); setTimeout(()=>d.remove(),900); }
  burst(){
    if(this.off) return;
    const svg=this.el.querySelector('svg'); svg.style.animation='fairy-spin .5s cubic-bezier(.34,1.56,.64,1)'; setTimeout(()=>svg.style.animation='',500);
    const cx=this.x+24, cy=this.y+24, ch=['❄','✦','❅','✧','⭐','💫'], col=['#60A5FA','#93C5FD','#BAE0FF','#FDE68A'];
    for(let i=0;i<7;i++){ const st=document.createElement('div'); st.className='fairy-star'; st.textContent=ch[i%6];
      const a=i/7*Math.PI*2, r=28+Math.random()*20; st.style.left=cx+'px'; st.style.top=cy+'px';
      st.style.fontSize=(10+Math.random()*8)+'px'; st.style.color=col[i%4];
      st.style.setProperty('--tx',Math.cos(a)*r+'px'); st.style.setProperty('--ty',Math.sin(a)*r+'px');
      st.style.animation='star-burst .7s ease-out forwards'; document.body.appendChild(st); setTimeout(()=>st.remove(),750); }
  }
}
new FairyCursor();
