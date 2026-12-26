import {admin,supa,table,insert} from '../lib/supabase.js';
import {cleanText,personalize,eligibleInstagram} from '../lib/logic.js';
import {sendInstagram,flyerAllowed,sendFacebook,sendWhatsAppTemplate} from '../lib/meta.js';
const channels=['Instagram','Facebook','WhatsApp'];
function bad(message,status=400){const e=new Error(message);e.status=status;throw e}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  try{
    if(req.method!=='POST')return res.status(405).json({error:'Use POST.'});
    const b=req.body||{},action=b.action;
    if(action==='login'){
      const session=await supa('/auth/v1/token?grant_type=password',{method:'POST',body:{email:cleanText(b.email,254),password:b.password}});
      return res.status(200).json({access_token:session.access_token,refresh_token:session.refresh_token,expires_at:session.expires_at});
    }
    if(action==='refresh'){
      const session=await supa('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:cleanText(b.refresh_token,4000)}});
      return res.status(200).json({access_token:session.access_token,refresh_token:session.refresh_token,expires_at:session.expires_at});
    }
    const {token,user}=await admin(req);
    if(action==='state'){
      const names=['vila_contacts','vila_campaigns','vila_flows','vila_inbox','vila_previews','vila_jobs','vila_events','vila_rsvps'];
      const data=await Promise.all(names.map(n=>table(n,token,'select=*&order=created_at.desc&limit=500')));
      return res.status(200).json(Object.fromEntries(names.map((n,i)=>[n.replace('vila_',''),data[i]])));
    }
    if(action==='contact'){
      const name=cleanText(b.name,120),address=cleanText(b.address,180);
      if(!name||!address||!channels.includes(b.channel)||typeof b.consent!=='boolean')bad('Contato inválido.');
      if(b.consent&&!cleanText(b.consent_source,200))bad('Informe a origem da autorização.');
      await insert('vila_contacts',token,{name,address,channel:b.channel,consent:b.consent,consent_source:cleanText(b.consent_source,200),tags:cleanText(b.tags,300)});
    }else if(action==='consent'){
      if(!b.id||typeof b.consent!=='boolean')bad('Contato inválido.');
      if(b.consent&&!cleanText(b.consent_source,200))bad('Informe a origem da autorização.');
      await supa('/rest/v1/vila_contacts?id=eq.'+encodeURIComponent(b.id),{token,method:'PATCH',body:{consent:b.consent,consent_source:cleanText(b.consent_source,200)}});
    }else if(action==='campaign'){
      const title=cleanText(b.title,120),message=cleanText(b.message);
      if(!title||!message||!channels.includes(b.channel))bad('Campanha inválida.');
      let scheduled_at=null;
      if(b.scheduled_at){const d=new Date(b.scheduled_at);if(!Number.isFinite(d.getTime()))bad('Data inválida.');scheduled_at=d.toISOString()}
      if(b.flyer_url&&!flyerAllowed(b.flyer_url))bad('Flyer inválido.');
      await insert('vila_campaigns',token,{title,message,channel:b.channel,tag:cleanText(b.tag,60),scheduled_at,flyer_url:cleanText(b.flyer_url,1000)});
    }else if(action==='preview'){
      const [c]=await table('vila_campaigns',token,'select=*&id=eq.'+encodeURIComponent(b.id));
      if(!c)bad('Campanha não encontrada.',404);
      const contacts=await table('vila_contacts',token,'select=*&consent=eq.true&channel=eq.'+encodeURIComponent(c.channel)+'&limit=10000');
      const chosen=contacts.filter(x=>!c.tag||x.tags.split(',').some(t=>t.trim().toLowerCase()===c.tag.toLowerCase()));
      if(chosen.length)await supa('/rest/v1/vila_previews?on_conflict=campaign_id,contact_id',{token,method:'POST',body:chosen.map(x=>({campaign_id:c.id,contact_id:x.id,message:personalize(c.message,x.name)})),headers:{Prefer:'resolution=ignore-duplicates,return=minimal'}});
    }else if(action==='queue'){
      const count=await supa('/rest/v1/rpc/vila_queue_instagram',{token,method:'POST',body:{p_campaign:b.id}});
      return res.status(200).json({ok:true,count});
    }else if(action==='event'){
      const title=cleanText(b.title,160),venue=cleanText(b.venue,240);
      const starts=new Date(b.starts_at);
      if(!title||!venue||!Number.isFinite(starts.getTime()))bad('Evento inválido.');
      const capacity=b.capacity===''||b.capacity==null?null:Number(b.capacity);
      if(capacity!==null&&(!Number.isInteger(capacity)||capacity<1))bad('Capacidade inválida.');
      const [event]=await insert('vila_events',token,{title,venue,starts_at:starts.toISOString(),capacity,flyer_url:cleanText(b.flyer_url,1000),status:['draft','published','closed'].includes(b.status)?b.status:'published'});
      return res.status(200).json({ok:true,event});
    }else if(action==='rsvp'){
      const name=cleanText(b.name,120),address=cleanText(b.address,180);
      if(!b.event_id||!name||!address)bad('RSVP inválido.');
      const [event]=await table('vila_events',token,'select=*&id=eq.'+encodeURIComponent(b.event_id));
      if(!event||event.status!=='published')bad('Evento indisponível.',404);
      const existing=await table('vila_rsvps',token,'select=id&event_id=eq.'+encodeURIComponent(event.id)+'&address=eq.'+encodeURIComponent(address));
      if(existing.length)return res.status(200).json({ok:true,duplicate:true,id:existing[0].id});
      const count=await table('vila_rsvps',token,'select=id&event_id=eq.'+encodeURIComponent(event.id)+'&status=eq.confirmed');
      if(event.capacity&&count.length>=event.capacity)bad('Evento lotado.',409);
      const [contact]=await table('vila_contacts',token,'select=id&address=eq.'+encodeURIComponent(address)+'&limit=1');
      const [rsvp]=await insert('vila_rsvps',token,{event_id:event.id,contact_id:contact?.id||null,name,address,source:cleanText(b.source,60)||'panel'});
      return res.status(200).json({ok:true,rsvp});
    }else if(action==='checkin'){
      if(!b.id)bad('RSVP inválido.');
      const [rsvp]=await table('vila_rsvps',token,'select=*&id=eq.'+encodeURIComponent(b.id));
      if(!rsvp)bad('RSVP não encontrado.',404);
      await supa('/rest/v1/vila_rsvps?id=eq.'+encodeURIComponent(rsvp.id),{token,method:'PATCH',body:{status:'checked_in'}});
      return res.status(200).json({ok:true});
    }else if(action==='event_report'){
      const events=await table('vila_events',token,'select=*&order=starts_at.desc&limit=100');
      const rsvps=await table('vila_rsvps',token,'select=*&order=created_at.desc&limit=10000');
      const report=events.map(e=>({event:e,confirmed:rsvps.filter(r=>r.event_id===e.id&&r.status==='confirmed').length,checked_in:rsvps.filter(r=>r.event_id===e.id&&r.status==='checked_in').length,cancelled:rsvps.filter(r=>r.event_id===e.id&&r.status==='cancelled').length}));
      return res.status(200).json({events:report,total_confirmed:rsvps.filter(r=>r.status==='confirmed').length});
    }else if(action==='flow'){
      const title=cleanText(b.title,120),keyword=cleanText(b.keyword,100);
      if(!title||!keyword||!channels.includes(b.channel)||!['Mensagem','Comentário','Story'].includes(b.trigger)||!Array.isArray(b.steps)||!b.steps.length||b.steps.length>20)bad('Fluxo inválido.');
      const steps=b.steps.map(s=>({reply:cleanText(s.reply),expect:cleanText(s.expect,100)}));
      if(steps.some(s=>!s.reply))bad('Preencha as etapas.');
      await insert('vila_flows',token,{title,keyword,channel:b.channel,trigger:b.trigger,steps});
    }else if(action==='simulate'){
      const incoming=cleanText(b.incoming),name=cleanText(b.name,120);
      if(!incoming||!name||!channels.includes(b.channel))bad('Simulação inválida.');
      const flows=await table('vila_flows',token,'select=*&channel=eq.'+encodeURIComponent(b.channel)+'&trigger=eq.'+encodeURIComponent(b.trigger)+'&order=created_at.desc');
      const f=flows.find(x=>incoming.toLowerCase().includes(x.keyword.toLowerCase()));
      await insert('vila_inbox',token,{channel:b.channel,external_id:'simulado',name,kind:'simulation',text:incoming,reply:f?personalize(f.steps[0].reply,name):'Sem fluxo correspondente.'});
    }else if(action==='send_whatsapp'){
      if(process.env.META_SEND_ENABLED!=='true')bad('Envios reais desativados.',403);
      const [c]=await table('vila_contacts',token,'select=*&id=eq.'+encodeURIComponent(b.contact_id));
      const [k]=await table('vila_campaigns',token,'select=*&id=eq.'+encodeURIComponent(b.campaign_id));
      if(!c||!k||c.channel!=='WhatsApp'||k.channel!=='WhatsApp'||!c.consent||!c.consent_source)bad('Contato sem autorização ou campanha inválida.',403);
      if(!process.env.META_WHATSAPP_TEMPLATE_NAME)bad('Modelo WhatsApp não configurado.');
      const [attempt]=await insert('vila_manual_sends',token,{campaign_id:k.id,contact_id:c.id});
      try{
        await sendWhatsAppTemplate(c.address.replace(/^\+/,''),k.flyer_url);
        await supa('/rest/v1/vila_manual_sends?id=eq.'+attempt.id,{token,method:'PATCH',body:{status:'sent'}});
      }catch{bad('Resultado incerto ou recusado. Confira a tentativa antes de repetir.',502)}
      return res.status(200).json({ok:true});
    }else if(action==='send_facebook'){
      if(process.env.META_SEND_ENABLED!=='true')bad('Envios reais desativados.',403);
      const [m]=await table('vila_inbox',token,'select=*&id=eq.'+encodeURIComponent(b.id));
      const text=cleanText(b.text,1000);
      if(!m||m.channel!=='Facebook'||m.kind!=='message'||!eligibleInstagram(m.received_at)||!text)bad('Conversa fora da janela padrão.',403);
      const result=await sendFacebook(m.external_id,text);
      await insert('vila_send_log',token,{inbox_id:m.id,channel:'Facebook',provider_id:String(result.message_id||''),sent_by:user.id});
      return res.status(200).json({ok:true});
    }else if(action==='send_instagram'){
      if(process.env.META_SEND_ENABLED!=='true')bad('Envios reais desativados.',403);
      const [m]=await table('vila_inbox',token,'select=*&id=eq.'+encodeURIComponent(b.id));
      if(!m||m.channel!=='Instagram'||m.kind!=='message'||!eligibleInstagram(m.received_at))bad('Conversa fora da janela padrão.',403);
      const text=cleanText(b.text,1000),image=cleanText(b.image_url,1000);
      if((!text&&!image)||(text&&image))bad('Envie texto ou imagem por vez.');
      if(image&&!image.startsWith(process.env.SUPABASE_URL+'/storage/v1/object/public/vila-flyers/'))bad('Use um flyer do armazenamento Vila Drinks.');
      const result=await sendInstagram(m.external_id,text?{text}:{image});
      await insert('vila_send_log',token,{inbox_id:m.id,channel:'Instagram',provider_id:String(result.message_id||''),sent_by:user.id});
      return res.status(200).json({ok:true});
    }else bad('Ação desconhecida.');
    return res.status(200).json({ok:true});
  }catch(e){return res.status(e.status||500).json({error:e.status?e.message:'Falha na operação. Verifique a configuração do servidor.'})}
}
