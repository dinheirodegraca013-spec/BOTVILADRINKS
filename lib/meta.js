import {eligibleInstagram} from './logic.js';
export function flyerAllowed(url){
  const base=process.env.SUPABASE_URL?.replace(/\/$/,'');
  return !!base&&typeof url==='string'&&url.startsWith(base+'/storage/v1/object/public/vila-flyers/');
}
export async function sendInstagram(recipient,{text,image}){
  if(process.env.META_SEND_ENABLED!=='true')throw Error('Envio desativado.');
  const version=process.env.META_GRAPH_VERSION,ig=process.env.META_INSTAGRAM_USER_ID,access=process.env.META_INSTAGRAM_ACCESS_TOKEN;
  if(!/^v\d+\.\d+$/.test(version||'')||!ig||!access)throw Error('Instagram não configurado.');
  if(!recipient||(!text&&!image)||(text&&image)||(image&&!flyerAllowed(image)))throw Error('Mensagem inválida.');
  const payload={recipient:{id:recipient},message:text?{text}:{attachment:{type:'image',payload:{url:image}}}};
  const r=await fetch('https://graph.instagram.com/'+version+'/'+encodeURIComponent(ig)+'/messages',{
    method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!r.ok){const e=Error('A Meta recusou o envio.');e.rejected=true;throw e}
  return await r.json();
}
export function canSend(contact,inbound){
  return contact?.consent===true&&!!contact.consent_source&&contact.channel==='Instagram'&&
    inbound?.kind==='message'&&inbound.channel==='Instagram'&&inbound.external_id===contact.address&&eligibleInstagram(inbound.received_at);
}
