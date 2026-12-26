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

export async function sendFacebook(recipient,text){
  if(process.env.META_SEND_ENABLED!=='true')throw Error('Envio desativado.');
  const version=process.env.META_GRAPH_VERSION,page=process.env.META_FACEBOOK_PAGE_ID,token=process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN;
  if(!/^v\d+\.\d+$/.test(version||'')||!page||!token||!recipient||!text)throw Error('Facebook não configurado.');
  const r=await fetch('https://graph.facebook.com/'+version+'/'+encodeURIComponent(page)+'/messages',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({recipient:{id:recipient},messaging_type:'RESPONSE',message:{text}})});
  if(!r.ok)throw Error('A Meta recusou o envio.');
  return r.json();
}
export async function sendWhatsAppTemplate(phone,flyer){
  if(process.env.META_SEND_ENABLED!=='true')throw Error('Envio desativado.');
  const version=process.env.META_GRAPH_VERSION,id=process.env.META_WHATSAPP_PHONE_NUMBER_ID,
    token=process.env.META_WHATSAPP_ACCESS_TOKEN,name=process.env.META_WHATSAPP_TEMPLATE_NAME,
    language=process.env.META_WHATSAPP_TEMPLATE_LANGUAGE;
  if(!/^v\d+\.\d+$/.test(version||'')||!id||!token||!name||!language||!/^\d{8,15}$/.test(phone||''))throw Error('WhatsApp não configurado.');
  const components=[];
  if(process.env.META_WHATSAPP_TEMPLATE_IMAGE==='true'){
    if(!flyerAllowed(flyer))throw Error('O modelo exige um flyer válido.');
    components.push({type:'header',parameters:[{type:'image',image:{link:flyer}}]});
  }
  const r=await fetch('https://graph.facebook.com/'+version+'/'+encodeURIComponent(id)+'/messages',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({messaging_product:'whatsapp',to:phone,type:'template',
      template:{name,language:{code:language},...(components.length?{components}:{})}})});
  if(!r.ok)throw Error('A Meta recusou o modelo ou destinatário.');
  return r.json();
}
export async function sendWhatsAppText(phone,text){
  if(process.env.META_SEND_ENABLED!=='true')throw Error('Envio desativado.');
  const version=process.env.META_GRAPH_VERSION,id=process.env.META_WHATSAPP_PHONE_NUMBER_ID,token=process.env.META_WHATSAPP_ACCESS_TOKEN;
  if(!/^v\d+\.\d+$/.test(version||'')||!id||!token||!/^\d{8,15}$/.test(phone||'')||!text)throw Error('WhatsApp não configurado.');
  const r=await fetch('https://graph.facebook.com/'+version+'/'+encodeURIComponent(id)+'/messages',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:phone,type:'text',text:{body:text}})});
  if(!r.ok)throw Error('A Meta recusou a mensagem WhatsApp.');
  return r.json();
}
