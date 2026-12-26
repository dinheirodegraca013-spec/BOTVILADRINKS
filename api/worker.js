import {sendInstagram,canSend} from '../lib/meta.js';
import {timingSafeEqual} from 'node:crypto';
export default async function handler(req,res){
  const expected=Buffer.from(process.env.CRON_SECRET||''),given=Buffer.from((req.headers.authorization||'').replace(/^Bearer /,''));
  if(req.method!=='POST'||!expected.length||expected.length!==given.length||!timingSafeEqual(expected,given))return res.status(403).end();
  if(process.env.META_SEND_ENABLED!=='true')return res.status(200).json({enabled:false});
  const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)return res.status(503).end();
  async function db(path,method='GET',body){
    const r=await fetch(url+'/rest/v1/'+path,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body)});
    if(!r.ok)throw Error('Banco indisponível.');const text=await r.text();return text?JSON.parse(text):null;
  }
  try{
    const jobs=await db('rpc/vila_claim_jobs','POST',{p_limit:10});let processed=0;
    for(const job of jobs){
      let status='uncertain',result='Verifique o resultado antes de repetir.';
      try{
        const [contact]=await db('vila_contacts?id=eq.'+job.contact_id+'&select=*');
        const [inbound]=await db('vila_inbox?id=eq.'+job.inbox_id+'&select=*');
        if(!canSend(contact,inbound)){status='skipped';result='Contato sem autorização ou fora da janela.'}
        else{
          const sent=await sendInstagram(contact.address,job.flyer_url?{image:job.flyer_url}:{text:job.message});
          status='sent';result=String(sent.message_id||'Aceito pela Meta').slice(0,200);
        }
      }catch(e){if(e.rejected){status='failed';result='Meta recusou o envio.'}}
      await db('vila_jobs?id=eq.'+job.id,'PATCH',{status,result});processed++;
    }
    return res.status(200).json({processed});
  }catch{return res.status(503).json({error:'Fila interrompida. Verifique trabalhos em estado sending.'})}
}
