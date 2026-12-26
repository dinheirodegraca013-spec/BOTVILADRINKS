const $=id=>document.getElementById(id);
const channels=['Instagram','Facebook','WhatsApp'];
for(const id of ['campaignChannel','contactChannel','flowChannel','simChannel']){
  for(const channel of channels)$(id).add(new Option(channel,channel));
}
let token=sessionStorage.getItem('vila_access')||'',refresh=sessionStorage.getItem('vila_refresh')||'',state={};
function notice(s){$('status').textContent=s;$('status').style.display='block';clearTimeout(notice.timer);notice.timer=setTimeout(()=>$('status').style.display='none',4500)}
async function api(action,data={}){
  const r=await fetch('/api/index',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,...data})});
  const j=await r.json();if(!r.ok)throw Error(j.error||'Falha na operação.');return j;
}
function session(s){token=s.access_token;refresh=s.refresh_token;sessionStorage.setItem('vila_access',token);sessionStorage.setItem('vila_refresh',refresh)}
function logout(){token='';refresh='';sessionStorage.removeItem('vila_access');sessionStorage.removeItem('vila_refresh');$('panel').hidden=true;$('login').hidden=false;$('logout').hidden=true}
function row(parent,title,detail,action,label){
  const el=document.createElement('div');el.className='item';const strong=document.createElement('strong');strong.textContent=title;el.append(strong,document.createTextNode(detail||''));
  if(action){const b=document.createElement('button');b.className='secondary';b.textContent=label;b.onclick=()=>run(action);el.append(document.createElement('br'),b)}
  $(parent).append(el);return el;
}
async function run(fn){try{await fn()}catch(e){notice(e.message)}}
function page(id){document.querySelectorAll('.page').forEach(e=>e.hidden=e.id!==id);document.querySelectorAll('#nav button').forEach(e=>e.classList.toggle('active',e.dataset.page===id))}
document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>page(b.dataset.page));
async function load(){
  state=await api('state');$('login').hidden=true;$('panel').hidden=false;$('logout').hidden=false;
  for(const id of ['campaignList','previewList','contactList','flowList','inboxList','eventList','report'])$(id).replaceChildren();
  for(const c of state.campaigns){
    const el=row('campaignList',c.title,c.channel+(c.tag?' · '+c.tag:'')+(c.scheduled_at?' · '+new Date(c.scheduled_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):''),async()=>{await api('preview',{id:c.id});await load();notice('Prévia gerada')},'Gerar prévia');
    if(c.channel==='Instagram'){
      const b=document.createElement('button');b.className='secondary';b.textContent='Preparar fila de 48h';b.onclick=()=>run(async()=>{
        if(!confirm('Preparar fila para contatos autorizados e elegíveis? O envio depende da ativação do servidor.'))return;
        const q=await api('queue',{id:c.id});await load();notice(q.count+' itens adicionados à fila')
      });el.append(document.createElement('br'),b)
    }
    if(c.flyer_url&&c.flyer_url.startsWith('https://')){const img=new Image();img.className='flyer';img.alt='Flyer';img.src=c.flyer_url;el.append(img)}
  }
  for(const p of state.previews)row('previewList','Prévia',p.message);
  for(const c of state.contacts){const contactRow=row('contactList',c.name,c.channel+' · '+c.address+' · '+(c.consent?'Autorizado':'Sem autorização')+' · '+c.tags,
    async()=>{if(c.consent){await api('consent',{id:c.id,consent:false})}else{const source=prompt('Origem e data da autorização');if(!source)return;await api('consent',{id:c.id,consent:true,consent_source:source})}await load()},c.consent?'Revogar autorização':'Registrar autorização');
    if(c.channel==='WhatsApp'&&c.consent){
      const b=document.createElement('button');b.className='secondary';b.textContent='Enviar modelo WhatsApp';
      b.onclick=()=>run(async()=>{
        const campaigns=state.campaigns.filter(k=>k.channel==='WhatsApp');
        if(!campaigns.length)return notice('Crie uma campanha WhatsApp primeiro.');
        const selection=prompt(campaigns.map((k,i)=>(i+1)+' · '+k.title).join('\n')+'\nNúmero da campanha');
        if(!selection)return;const k=campaigns[Number(selection)-1];if(!k)return notice('Seleção inválida.');
        if(!confirm('Enviar o modelo aprovado configurado pela equipe para '+c.name+'? Pode haver cobrança.'))return;
        await api('send_whatsapp',{contact_id:c.id,campaign_id:k.id});notice('Envio aceito pela Meta');await load()
      });contactRow.append(document.createElement('br'),b)
    }
  }
  for(const f of state.flows)row('flowList',f.title,f.channel+' · '+f.trigger+' · '+f.keyword+' · '+f.steps.length+' etapas');
  for(const e of (state.events||[])){
    const count=(state.rsvps||[]).filter(r=>r.event_id===e.id&&r.status==='confirmed').length;
    const detail=new Date(e.starts_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+' · '+e.venue+' · '+count+(e.capacity?' / '+e.capacity:'')+' confirmados';
    const el=row('eventList',e.title,detail);
    const b=document.createElement('button');b.className='secondary';b.textContent='Registrar VIP';b.onclick=()=>run(async()=>{const name=prompt('Nome da pessoa');if(!name)return;const address=prompt('Instagram ou telefone');if(!address)return;await api('rsvp',{event_id:e.id,name,address});await load();notice('Presença confirmada')});el.append(document.createElement('br'),b);
    const vip=(state.rsvps||[]).filter(r=>r.event_id===e.id&&r.status!=='cancelled');
    if(vip.length){const list=document.createElement('div');list.className='sublist';list.textContent=vip.map(r=>r.name+' · '+(r.status==='checked_in'?'ENTROU':'confirmado')).join(' | ');el.append(document.createElement('br'),list);for(const r of vip.filter(x=>x.status==='confirmed')){const check=document.createElement('button');check.className='secondary';check.textContent='Check-in '+r.name;check.onclick=()=>run(async()=>{await api('checkin',{id:r.id});await load();notice('Check-in registrado')});el.append(document.createElement('br'),check)}}
  }
  for(const m of state.inbox)row('inboxList',m.name+' · '+m.channel,(m.kind==='simulation'?'Simulação':'Recebida')+'\n'+m.text+(m.reply?'\nResposta: '+m.reply:''),m.kind==='message'&&['Instagram','Facebook'].includes(m.channel)?async()=>{const text=prompt('Texto para enviar pelo Instagram');if(!text||!confirm('Enviar esta mensagem para o contato?'))return;await api(m.channel==='Instagram'?'send_instagram':'send_facebook',{id:m.id,text});notice('Envio aceito pela Meta')}:null,'Enviar texto');
  for(const [label,n] of [['Contatos',state.contacts.length],['Autorizados',state.contacts.filter(c=>c.consent).length],['Campanhas',state.campaigns.length],['Fluxos',state.flows.length],['Prévias',state.previews.length],['Conversas',state.inbox.filter(c=>c.kind==='message').length],...['pending','sending','sent','skipped','failed','uncertain'].map(k=>['Fila · '+k,state.jobs.filter(j=>j.status===k).length])])row('report',label,String(n));
}
$('loginForm').onsubmit=e=>{e.preventDefault();run(async()=>{session(await api('login',{email:$('email').value,password:$('password').value}));$('password').value='';try{await load()}catch(e){logout();throw e}})};
$('logout').onclick=logout;
$('contactForm').onsubmit=e=>{e.preventDefault();run(async()=>{await api('contact',{name:$('contactName').value,channel:$('contactChannel').value,address:$('address').value,tags:$('tags').value,consent:$('consent').checked,consent_source:$('consentSource').value});e.target.reset();await load();notice('Contato salvo')})};
$('campaignForm').onsubmit=e=>{e.preventDefault();run(async()=>{
  let flyer_url='';const file=$('flyer').files[0];
  if(file){if(file.size>3000000)throw Error('Flyer acima de 3 MB.');const r=await fetch('/api/upload',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':file.type},body:file});const j=await r.json();if(!r.ok)throw Error(j.error);flyer_url=j.url}
  const local=$('schedule').value;
  await api('campaign',{title:$('campaignTitle').value,channel:$('campaignChannel').value,message:$('campaignMessage').value,tag:$('campaignTag').value,scheduled_at:local?local+':00-03:00':null,flyer_url});
  e.target.reset();await load();notice('Campanha salva')
})};
$('eventForm').onsubmit=e=>{e.preventDefault();run(async()=>{const local=$('eventStarts').value;if(!local)throw Error('Informe a data do evento.');await api('event',{title:$('eventTitle').value,starts_at:local+':00-03:00',venue:$('eventVenue').value,capacity:$('eventCapacity').value});e.target.reset();await load();notice('Evento publicado')})};
let steps=[{reply:'Oi, {nome}! Quer receber a programação?',expect:'QUERO'}];
function draw(){
  $('steps').replaceChildren();
  steps.forEach((s,i)=>{
    const card=document.createElement('div');card.className='step';const title=document.createElement('h3');title.textContent='Etapa '+(i+1);card.append(title);
    for(const [key,label,multi] of [['reply','Resposta',true],['expect','Palavra esperada para avançar',false]]){
      const l=document.createElement('label');l.textContent=label;const input=document.createElement(multi?'textarea':'input');input.value=s[key];input.oninput=()=>s[key]=input.value;l.append(input);card.append(l)
    }
    if(i){const b=document.createElement('button');b.type='button';b.textContent='Remover';b.onclick=()=>{steps.splice(i,1);draw()};card.append(b)}
    $('steps').append(card)
  })
}
draw();$('addStep').onclick=()=>{if(steps.length>=20)return notice('Limite de 20 etapas');steps.push({reply:'',expect:''});draw()};
$('flowForm').onsubmit=e=>{e.preventDefault();run(async()=>{await api('flow',{title:$('flowTitle').value,channel:$('flowChannel').value,trigger:$('trigger').value,keyword:$('keyword').value,steps});await load();notice('Fluxo salvo')})};
$('simulateForm').onsubmit=e=>{e.preventDefault();run(async()=>{await api('simulate',{name:$('simName').value,channel:$('simChannel').value,trigger:$('simTrigger').value,incoming:$('incoming').value});await load();const m=state.inbox.find(x=>x.kind==='simulation');$('simulation').textContent=m?.reply||'';notice('Simulação concluída')})};
if(token)run(async()=>{try{await load()}catch{try{session(await api('refresh',{refresh_token:refresh}));await load()}catch{logout()}}});
