import {timingSafeEqual} from 'node:crypto';
import {signatureValid,normalizeMeta,classifyInboxText} from '../lib/logic.js';
import {rawBody} from '../lib/raw.js';
import {sendInstagram,sendWhatsAppText} from '../lib/meta.js';
import {answerVilaDrinks} from '../lib/openai.js';
export const config={api:{bodyParser:false}};
export default async function handler(req,res){
  try{
    if(req.method==='GET'){
      const q=req.query||{},a=Buffer.from(String(q['hub.verify_token']||'')),b=Buffer.from(process.env.META_VERIFY_TOKEN||'');
      if(q['hub.mode']!=='subscribe'||!b.length||a.length!==b.length||!timingSafeEqual(a,b))return res.status(403).end();
      return res.status(200).send(String(q['hub.challenge']||''));
    }
    if(req.method!=='POST')return res.status(405).end();
    const raw=await rawBody(req);
    if(!signatureValid(raw,req.headers['x-hub-signature-256'],process.env.META_APP_SECRET))return res.status(403).end();
    const payload=JSON.parse(raw.toString('utf8'));
    const events=normalizeMeta(payload);
    const allowedIG=process.env.META_INSTAGRAM_USER_ID,allowedWA=process.env.META_WHATSAPP_PHONE_NUMBER_ID,allowedFB=process.env.META_FACEBOOK_PAGE_ID;
    // Aceita apenas eventos das contas configuradas.
    const accountIds=new Set((payload.entry||[]).map(e=>String(e.id)));
    const permitted=payload.object==='instagram'?!!allowedIG&&accountIds.size===1&&accountIds.has(allowedIG):
      payload.object==='page'?!!allowedFB&&accountIds.size===1&&accountIds.has(allowedFB):
      payload.object==='whatsapp_business_account'&&!!allowedWA&&(payload.entry||[]).every(e=>(e.changes||[]).every(c=>String(c.value?.metadata?.phone_number_id)===allowedWA));
    if(!permitted)return res.status(403).end();
    const key=process.env.SUPABASE_SERVICE_ROLE_KEY,url=process.env.SUPABASE_URL?.replace(/\/$/,'');
    if(!key||!url)return res.status(503).end();
    if(events.length){
      const rows=events.map(e=>({...e,name:'Contato',reply:'',topic:classifyInboxText(e.text),automation_status:'received'}));
      const r=await fetch(url+'/rest/v1/vila_inbox?on_conflict=event_id',{method:'POST',
        headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=representation'},body:JSON.stringify(rows)});
      if(!r.ok)return res.status(503).end();
      const inserted=await r.json();
      if(process.env.OPENAI_ENABLED==='true'&&process.env.META_SEND_ENABLED==='true'){
        const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
        const events=await fetch(url+'/rest/v1/vila_events?status=eq.published&starts_at=gte.'+encodeURIComponent(new Date().toISOString())+'&select=title,starts_at,venue&order=starts_at.asc&limit=10',{headers});
        const context=events.ok?await events.json():[];
        for(const m of inserted.filter(x=>x.channel==='WhatsApp')){
          try{
            const answer=await answerVilaDrinks(m.text,context);
            if(!answer)continue;
            const sent=await sendWhatsAppText(m.external_id,answer);
            await fetch(url+'/rest/v1/vila_send_log',{method:'POST',headers,body:JSON.stringify({inbox_id:m.id,channel:'WhatsApp',provider_id:String(sent.messages?.[0]?.id||''),sent_by:null})});
            const status=answer.includes('Já encaminhei você para a equipe')?'human_review':'answered';
            await fetch(url+'/rest/v1/vila_inbox?id=eq.'+encodeURIComponent(m.id),{method:'PATCH',headers,body:JSON.stringify({reply:answer,automation_status:status})});
          }catch{/* Mantém a conversa para atendimento humano. */}
        }
      }
      if(process.env.META_AUTOMATION_ENABLED==='true'&&process.env.META_SEND_ENABLED==='true'){
        const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
        for(const m of inserted.filter(x=>x.channel==='Instagram')){
          try{
            // A welcome message is sent only after the person starts a conversation.
            // Instagram does not expose a supported "new follower" event.
            const prior=await fetch(url+'/rest/v1/vila_inbox?channel=eq.Instagram&external_id=eq.'+encodeURIComponent(m.external_id)+'&select=id&order=created_at.asc&limit=2',{headers});
            const priorRows=prior.ok?await prior.json():[];
            if(priorRows.length===1){
              const welcome=process.env.META_WELCOME_MESSAGE||'Oi, seja bem-vindo(a) ao Vila Drinks! 🎉 Quer receber a programação e os próximos convites VIP?';
              const sent=await sendInstagram(m.external_id,{text:welcome});
              await fetch(url+'/rest/v1/vila_send_log',{method:'POST',headers,body:JSON.stringify({inbox_id:m.id,channel:'Instagram',provider_id:String(sent.message_id||''),sent_by:null})});
            }
            const routed=await fetch(url+'/rest/v1/rpc/vila_route_instagram',{method:'POST',headers,body:JSON.stringify({p_inbox:m.id})});
            if(!routed.ok)continue;
            const reply=await routed.json();
            if(!reply?.recipient||!reply?.text)continue;
            await sendInstagram(reply.recipient,{text:reply.text});
            await fetch(url+'/rest/v1/vila_auto_attempts?inbox_id=eq.'+m.id,{method:'PATCH',headers,body:JSON.stringify({status:'sent'})});
          }catch{/* Tentativa permanece incerta para revisão; não repetir automaticamente. */}
        }
      }
    }
    return res.status(200).send('EVENT_RECEIVED');
  }catch{return res.status(400).end()}
}
