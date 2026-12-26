import {admin,config as supaConfig} from '../lib/supabase.js';
import {rawBody} from '../lib/raw.js';
import {randomUUID} from 'node:crypto';
export const config={api:{bodyParser:false}};
export default async function handler(req,res){
  try{
    if(req.method!=='POST')return res.status(405).end();
    const {token}=await admin(req);
    const type=(req.headers['content-type']||'').split(';')[0];
    const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[type];
    if(!ext)return res.status(400).json({error:'Use JPG, PNG ou WebP.'});
    const raw=await rawBody(req,3000000);
    const magic=type==='image/png'?raw.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):
      type==='image/jpeg'?raw[0]===255&&raw[1]===216&&raw[2]===255:
      raw.toString('ascii',0,4)==='RIFF'&&raw.toString('ascii',8,12)==='WEBP';
    if(!magic)return res.status(400).json({error:'Arquivo de imagem inválido.'});
    const {url,key}=supaConfig();const path=randomUUID()+'.'+ext;
    const r=await fetch(url+'/storage/v1/object/vila-flyers/'+path,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':type},body:raw});
    if(!r.ok)return res.status(502).json({error:'Falha no armazenamento.'});
    return res.status(200).json({url:url+'/storage/v1/object/public/vila-flyers/'+path});
  }catch(e){return res.status(e.status||500).json({error:'Falha no upload.'})}
}
