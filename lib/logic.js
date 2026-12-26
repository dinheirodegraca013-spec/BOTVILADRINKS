import {createHmac,timingSafeEqual} from 'node:crypto';
export function signatureValid(raw,signature,secret) {
  if(!secret||typeof signature!=='string')return false;
  const expected='sha256='+createHmac('sha256',secret).update(raw).digest('hex');
  const a=Buffer.from(expected),b=Buffer.from(signature);
  return a.length===b.length&&timingSafeEqual(a,b);
}
export function personalize(text,name){return text.replaceAll('{nome}',name?.trim().split(/\s+/)[0]||'amigo')}
export function eligibleInstagram(lastInbound, now=Date.now()){
  const t=Date.parse(lastInbound);
  return Number.isFinite(t)&&t<=now&&now-t<24*60*60*1000;
}
export function cleanText(v,max=4000){return typeof v==='string'?v.trim().slice(0,max):''}
export function classifyInboxText(text){
  const s=String(text||'').toLowerCase();
  if(/vip|lista|nome|presen[çc]a/.test(s))return 'vip';
  if(/flyer|arte|card|divulga/.test(s))return 'flyer';
  if(/evento|hoje|amanh[ãa]|atra[çc][ãa]o|hor[aá]rio|endere[çc]o|local/.test(s))return 'eventos';
  if(/atendente|humano|equipe|problema|reclama/.test(s))return 'atendimento';
  return 'outros';
}
export function normalizeMeta(payload) {
  const events=[];
  if(!Array.isArray(payload?.entry))return events;
  for(const entry of payload.entry) {
    if(payload.object==='instagram'||payload.object==='page'){
      for(const m of entry.messaging||[]){
        if(!m.message||m.message.is_echo||!m.sender?.id||!m.message.mid||!Number.isFinite(Number(m.timestamp))||Number(m.timestamp)<=0||Number(m.timestamp)>Date.now()+60000)continue;
        events.push({channel:payload.object==='instagram'?'Instagram':'Facebook',external_id:String(m.sender.id),
          event_id:String(m.message.mid),text:String(m.message.text||'').slice(0,4000),
          received_at:new Date(Number(m.timestamp)).toISOString(),kind:'message'});
      }
    }
    if(payload.object==='whatsapp_business_account'){
      for(const change of entry.changes||[]){
        for(const m of change.value?.messages||[]){
          if(!m.from||!m.id)continue;
          events.push({channel:'WhatsApp',external_id:String(m.from),event_id:String(m.id),
            text:String(m.text?.body||'').slice(0,4000),
            received_at:new Date(Number(m.timestamp)*1000||Date.now()).toISOString(),kind:'message'});
        }
      }
    }
  }
  return events;
}
