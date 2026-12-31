'use strict';
const $=id=>document.getElementById(id);
const events=[
  {id:'plena-terca',name:'Plena Terça',day:'Terça-feira',short:'TERÇA',parts:['PLENA','TERÇA'],venue:'Lounge 5 Pontas',address:'Rua Belo Horizonte, 14 · Vila Zilda, Guarujá',house:'lounge',color:'#382b31',historicalAsset:{url:'./assets/plena-2912.webp',name:'Flyer Plena Terça 29/12 — edição anterior'}},
  {id:'sexta-absoluta',name:'Sexta Absoluta',day:'Sexta-feira',short:'SEXTA',parts:['SEXTA','ABSOLUTA'],venue:'Club Vila Drinks',address:'Av. Dois, 174 · Vila Zilda, Guarujá',house:'club',color:'#4b2b25'},
  {id:'sabado-on',name:'Sábado On',day:'Sábado',short:'SÁBADO',parts:['SÁBADO','ON'],venue:'Club Vila Drinks',address:'Av. Dois, 174 · Vila Zilda, Guarujá',house:'club',color:'#353729'},
  {id:'climinha-de-pagode',name:'Climinha de Pagode',day:'Domingo',short:'DOMINGO',parts:['CLIMINHA','DE PAGODE'],venue:'Club Vila Drinks',address:'Av. Dois, 174 · Vila Zilda, Guarujá',house:'club',color:'#3c3023'}
];
// Edições futuras somente após confirmação oficial de data, local e flyer.
// Cada entrada deve incluir eventId, startAt (ISO com fuso), venue, address, flyer, vipAvailable/ticketAvailable (true só quando anunciadas) e confirmed:true.
// A edição histórica de 29/12 não é anúncio futuro.
const confirmedEditions=[];
const activeEvents=events.filter(e=>!e.archived);
function nearestConfirmedEdition(now=new Date()){
  return confirmedEditions.filter(x=>x.confirmed===true && activeEvents.some(e=>e.id===x.eventId) && typeof x.startAt==='string' && /(?:Z|[+-]\d{2}:\d{2})$/.test(x.startAt) && Number.isFinite(Date.parse(x.startAt)) && Date.parse(x.startAt)>now.getTime() && x.venue && x.address)
    .sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt))[0]||null;
}
function upcomingForEvent(id,now=new Date()){
  if(!activeEvents.some(e=>e.id===id))return null;
  return confirmedEditions.filter(x=>x.eventId===id&&x.confirmed===true&&typeof x.startAt==='string'&&/(?:Z|[+-]\d{2}:\d{2})$/.test(x.startAt)&&Number.isFinite(Date.parse(x.startAt))&&Date.parse(x.startAt)>now.getTime()&&x.venue&&x.address).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt))[0]||null;
}
const editionModes=x=>({vip:!x||x.vipAvailable===true,ticket:!x||x.ticketAvailable===true});
const formatEdition=x=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'full',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(x.startAt));
function renderUpcoming(){
  const next=nearestConfirmedEdition();
  if(!next)return;
  $('upcomingHero').classList.add('confirmed-edition');
  const event=events.find(e=>e.id===next.eventId);
  $('heroTitle').textContent=event.name;
  $('upcomingDescription').textContent='Confira a próxima edição e simule sua participação.';
  $('upcomingFacts').hidden=false;
  $('upcomingDate').textContent=formatEdition(next);
  $('upcomingVenue').textContent=next.venue+' · '+next.address;
  const actions=$('upcomingActions');actions.replaceChildren();
  const available=editionModes(next);
  for(const [mode,label,cls] of [['vip','Lista VIP · simular','btn primary'],['ticket','Ingressos · simular','btn secondary']]){
    if(!available[mode])continue;
    const link=create('a',cls,label);link.href=evLink(event)+'/'+mode;actions.append(link);
  }
  if(!actions.children.length){const link=create('a','btn primary','Ver detalhes');link.href=evLink(event);actions.append(link);}
  const media=$('upcomingMedia');
  if(next.flyer&&next.flyer.url){$('upcomingHero').classList.add('has-flyer');const img=create('img','upcoming-flyer');img.src=next.flyer.url;img.alt=next.flyer.name||('Flyer oficial '+event.name);media.replaceChildren(img);}
  else {media.querySelector('.next-placeholder strong').textContent=event.name;media.querySelector('.next-placeholder small').textContent='Flyer oficial a confirmar.';}
}
const priceDemo=25;
const currency=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const choices=new Map(),assets=new Map(),quantities=new Map();
let current=activeEvents[0],filter='all',mode='vip',isInitial=true;
const create=(tag,className,content)=>{const el=document.createElement(tag);if(className)el.className=className;if(content!==undefined)el.textContent=content;return el;};
const evLink=e=>'#evento/'+e.id;
function cover(el,e){
  el.replaceChildren();el.style.setProperty('--cover',e.color);const edition=upcomingForEvent(e.id);const asset=assets.get(e.id)||(edition?edition.flyer:e.builtInAsset);
  el.classList.toggle('has-art',Boolean(asset));
  if(asset){const img=create('img');img.src=asset.url;img.alt=asset.name||('Flyer oficial selecionado de '+e.name);el.append(img);return;}
  const title=create('div','wordmark');
  e.parts.forEach(p=>title.append(create('strong','',p)));
  title.append(create('small','','VILA DRINKS'));
  el.append(create('span','daytag',e.day),title,create('span','artlabel','Flyer oficial a confirmar'));
}
function renderAgenda(){
  $('weeklyAgenda').replaceChildren();
  activeEvents.forEach(e=>{const a=create('a','agenda-link');a.href=evLink(e);a.append(create('span','agenda-day',e.short),create('span','agenda-name',e.name));$('weeklyAgenda').append(a);});
}
function renderCards(){
  $('eventGrid').replaceChildren();
  const visible=activeEvents.filter(e=>filter==='all'||e.house===filter);
  if(!visible.length){const empty=create('div','empty catalog-empty');empty.append(create('h2','','Nenhum evento ativo neste local'),create('p','','A programação desta casa será atualizada quando houver uma nova edição confirmada.'));const all=create('button','btn secondary','Ver todos os eventos');all.type='button';all.onclick=()=>setFilter('all',false);empty.append(all);$('eventGrid').append(empty);return;}
  visible.sort((a,b)=>(Date.parse(upcomingForEvent(a.id)?.startAt)||Infinity)-(Date.parse(upcomingForEvent(b.id)?.startAt)||Infinity)).forEach(e=>{
    const a=create('a','card');a.href=evLink(e);a.setAttribute('aria-label','Ver '+e.name+', '+e.day+', '+e.venue);
    const visual=create('div','cover');cover(visual,e);
    const body=create('div','card-body'),bottom=create('div','card-bottom');
    const edition=upcomingForEvent(e.id);bottom.append(create('span','','Ver evento'),create('span','pending',edition?'Confirmado':'A confirmar'));
    body.append(create('p','card-meta',edition?formatEdition(edition)+' · '+edition.venue:e.day+' · '+(e.house==='lounge'?'Lounge 5 Pontas':'Club Vila')),create('h3','',e.name));
    if(e.builtInAsset&&!upcomingForEvent(e.id)&&!assets.has(e.id))body.append(create('p','asset-caption','Última edição · 29/12/2026 · Club V2'));
    body.append(bottom);
    a.append(visual,body);$('eventGrid').append(a);
  });
}
function setFilter(f,scroll){
  filter=f;document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));renderCards();
  if(scroll){if(location.hash!=='#eventos')location.hash='#eventos';else $('eventos').scrollIntoView({block:'start'});}
}
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>setFilter(b.dataset.filter,false));
document.querySelectorAll('[data-house]').forEach(b=>b.onclick=()=>setFilter(b.dataset.house,true));
function setMode(m,scroll){
  const available=current.archived?{vip:false,ticket:false}:editionModes(upcomingForEvent(current.id));
  mode=available[m]?m:available.vip?'vip':available.ticket?'ticket':null;
  const vip=mode==='vip',ticket=mode==='ticket';
  $('vipTab').hidden=!available.vip;$('ticketTab').hidden=!available.ticket;
  $('mobileVip').hidden=!available.vip;$('mobileTicket').hidden=!available.ticket;
  $('editionModes').hidden=!mode;$('noEditionOptions').hidden=Boolean(mode);$('mobileActions').hidden=!mode;
  $('vipTab').setAttribute('aria-pressed',String(vip));$('ticketTab').setAttribute('aria-pressed',String(ticket));
  $('vipPanel').hidden=!vip;$('ticketPanel').hidden=!ticket;
  $('message').hidden=true;$('historyLink').hidden=true;$('vipName').value='';
  if(scroll)$('selector').scrollIntoView({block:'start'});
}
function currentQuantity(){return quantities.get(current.id)||1;}
function updateQuantity(){
  const q=currentQuantity();$('qty').textContent=q;$('total').textContent=currency(q*priceDemo);
  $('minus').disabled=q<=1;$('plus').disabled=q>=6;
}
function renderDetail(e){
  if(!e)return;current=e;
  $('selector').hidden=Boolean(e.archived);$('archivedNotice').hidden=!e.archived;
  $('historicalEdition').hidden=!e.historicalAsset;$('historicalEdition').open=false;
  $('eventName').textContent=e.name;$('eventDay').textContent=e.day+' · '+e.venue;
  $('breadcrumbName').textContent=e.name;$('eventVenue').textContent=e.venue+'\n'+e.address;
  const edition=upcomingForEvent(e.id);
  $('eventDate').textContent=edition?formatEdition(edition):'Data e atrações a confirmar';
  $('eventVenueLabel').textContent=edition?'Local confirmado':'Local habitual';
  $('eventVipAvailability').textContent=edition?(edition.vipAvailable===true?'Anunciada · somente simulação nesta prévia':'Não anunciada'):'Disponibilidade a confirmar';
  if(e.archived){$('eventDay').textContent='Edição anterior · encerrada';$('eventDate').textContent='29/12/2026 · edição anterior';$('eventVenueLabel').textContent='Local da última edição';$('eventVenue').textContent='Club Vila Drinks\nAv. Dois, 174 · Guarujá';$('eventVipAvailability').textContent='Edição encerrada';}
  if(edition){$('eventVenue').textContent=edition.venue+'\n'+edition.address;$('eventDay').textContent=edition.venue;}
  cover($('detailCover'),e);renderArtNote(e);updateQuantity();setMode('vip',false);
}
function renderArtNote(e){
  const note=$('eventArtNote');const previous=e.builtInAsset&&!upcomingForEvent(e.id)&&!assets.has(e.id);
  note.hidden=!previous;note.textContent=previous?'Última edição confirmada · 29/12/2026, Club Vila Drinks (Av. Dois, 174). Flyer histórico, não anúncio da próxima edição.':'';
}
function setCurrentNav(page){
  document.querySelectorAll('[data-nav]').forEach(a=>{
    if(a.dataset.nav===page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
}
function route(){
  const h=location.hash||'#home',isEvent=h.startsWith('#evento/');
  const eventRoute=h.replace(/\/(vip|ticket)$/,'');const directMode=h.endsWith('/ticket')?'ticket':h.endsWith('/vip')?'vip':null;
  const e=isEvent?events.find(item=>evLink(item)===eventRoute):null;
  const isHistory=h==='#meus-ingressos',notFound=isEvent&&!e;
  const isStaff=h==='#portaria';
  const home=!isEvent&&!isHistory&&!isStaff;
  $('homeScreen').hidden=!home;$('eventScreen').hidden=!e;$('ticketsScreen').hidden=!isHistory;$('notFoundScreen').hidden=!notFound;$('staffScreen').hidden=!isStaff;
  if(e){renderDetail(e);if(directMode)setMode(directMode,false);document.title=e.name+' | Vila Drinks';setCurrentNav('events');window.scrollTo(0,0);if(!isInitial)$('eventName').focus({preventScroll:true});}
  else if(isHistory){renderHistory();setCurrentNav('tickets');document.title='Meus ingressos | Vila Drinks';window.scrollTo(0,0);if(!isInitial)$('ticketsTitle').focus({preventScroll:true});}
  else if(isStaff){document.title='Área da portaria · demonstração | Vila Drinks';setCurrentNav('');window.scrollTo(0,0);if(!isInitial)$('staffTitle').focus({preventScroll:true});}
  else if(notFound){document.title='Evento não encontrado | Vila Drinks';setCurrentNav('events');window.scrollTo(0,0);}
  else{
    document.title='Vila Drinks | Agenda de eventos';
    setCurrentNav(h==='#casas'?'clubs':'events');
    if(h==='#eventos'||h==='#casas')$(h.slice(1)).scrollIntoView({block:'start'});
    else if(h!=='#content')window.scrollTo(0,0);
  }
  isInitial=false;
}
window.addEventListener('hashchange',route);
$('vipTab').onclick=()=>setMode('vip',false);$('ticketTab').onclick=()=>setMode('ticket',false);
$('mobileVip').onclick=()=>setMode('vip',true);$('mobileTicket').onclick=()=>setMode('ticket',true);
$('minus').onclick=()=>{quantities.set(current.id,Math.max(1,currentQuantity()-1));updateQuantity();};
$('plus').onclick=()=>{quantities.set(current.id,Math.min(6,currentQuantity()+1));updateQuantity();};
function message(text,error=false){
  $('message').textContent=text;$('message').classList.toggle('error',error);$('message').hidden=false;$('historyLink').hidden=error;
}
function updateBadge(){
  const count=choices.size;$('ticketBadge').textContent=count;$('ticketBadge').hidden=count===0;
}
$('vipPanel').addEventListener('submit',e=>{
  e.preventDefault();
  if(!$('vipName').value.trim()){message('Digite um nome fictício para simular.',true);$('vipName').focus();return;}
  choices.set(current.id+'/vip',{e:current,type:'vip'});$('vipName').value='';updateBadge();
  message('Lista VIP simulada. Nenhum nome foi transmitido ou guardado.');
});
$('ticketConfirm').onclick=()=>{
  choices.set(current.id+'/ticket',{e:current,type:'ticket',qty:currentQuantity()});updateBadge();
  message('Escolha registrada nesta sessão. Nenhum pagamento foi realizado.');
};
function renderHistory(){
  const list=$('savedChoices');list.replaceChildren();$('historyActions').hidden=!choices.size;
  if(!choices.size){
    const empty=create('div','empty');empty.append(create('h2','','Nenhuma escolha ainda'),create('p','','Você pode experimentar a lista VIP ou a seleção de ingressos.'));
    const a=create('a','btn primary','Ver programação');a.href='#eventos';empty.append(a);list.append(empty);return;
  }
  const group=create('div','choice-list');
  choices.forEach((entry,key)=>{
    const card=create('article','choice-card'),left=create('div');left.append(create('h2','',entry.e.name));
    left.append(create('p','',entry.type==='vip'?'Lista VIP · Simulação':entry.qty+' ingresso'+(entry.qty>1?'s':'')+' · '+currency(entry.qty*priceDemo)+' (ilustrativo)'));
    const remove=create('button','','Remover');remove.setAttribute('aria-label','Remover '+entry.e.name+' '+(entry.type==='vip'?'lista VIP':'ingressos'));
    remove.onclick=()=>{choices.delete(key);updateBadge();renderHistory();};
    card.append(left,remove);group.append(card);
  });list.append(group);
}
$('clearChoices').onclick=()=>{choices.clear();updateBadge();renderHistory();};
function renderAssetControls(){
  const controls=$('assetControls');controls.replaceChildren();
  const items=[...activeEvents.map(e=>({id:e.id,name:e.name,accept:'image/png,image/jpeg,image/webp',hasBuiltIn:Boolean(e.builtInAsset)})),{id:'alien',name:'Mascote alien',accept:'image/png,image/webp,image/gif'}];
  items.forEach(item=>{
    const row=create('div','asset-row'),id='asset-'+item.id,field=create('input');field.id=id;field.type='file';field.accept=item.accept;
    const label=create('label','',item.name);label.htmlFor=id;const status=create('p','',item.hasBuiltIn?'Arte incorporada.':'Nenhum arquivo escolhido');status.id=id+'-status';status.setAttribute('role','status');
    row.append(label,field,status);controls.append(row);
    field.addEventListener('change',()=>{
      const f=field.files[0];if(!f)return;
      if(!item.accept.split(',').includes(f.type)||f.size>20*1024*1024){status.textContent='Escolha um arquivo de imagem de até 20 MB.';status.className='error';field.value='';return;}
      const prev=assets.get(item.id);if(prev)URL.revokeObjectURL(prev.url);
      assets.set(item.id,{url:URL.createObjectURL(f),name:f.name});status.textContent=f.name;status.className='';
      renderCards();if(!$('eventScreen').hidden){cover($('detailCover'),current);renderArtNote(current);}
      if(item.id==='alien')renderAlien();
    });
  });
}
function renderAlien(){
  const img=$('heroAlien'),asset=assets.get('alien');
  if(asset){img.src=asset.url;img.hidden=false;}else{img.removeAttribute('src');img.hidden=true;}
}
$('resetAssets').onclick=()=>{
  assets.forEach(v=>URL.revokeObjectURL(v.url));assets.clear();renderCards();if(!$('eventScreen').hidden){cover($('detailCover'),current);renderArtNote(current);}renderAlien();renderAssetControls();
};
renderUpcoming();renderAgenda();renderCards();renderAssetControls();updateBadge();route();


$('staffEvent').addEventListener('change',()=>{const option=$('staffEvent').selectedOptions[0];$('staffExcel').href='./models/'+option.value+'.xlsx';$('staffPrintEvent').textContent=option.textContent;});
$('staffPrint').addEventListener('click',()=>window.print());
