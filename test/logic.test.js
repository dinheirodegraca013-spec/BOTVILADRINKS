import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {signatureValid,eligibleInstagram,personalize,normalizeMeta} from '../lib/logic.js';
import {canSend,flyerAllowed} from '../lib/meta.js';
test('assinatura rejeita alteração e segredo ausente',()=>{
  const raw=Buffer.from('{"test":1}'),sig='sha256='+createHmac('sha256','secret').update(raw).digest('hex');
  assert.equal(signatureValid(raw,sig,'secret'),true);
  assert.equal(signatureValid(Buffer.from('changed'),sig,'secret'),false);
  assert.equal(signatureValid(raw,sig,''),false);
});
test('janela e consentimento são verificados',()=>{
  const now=Date.now();
  assert.equal(eligibleInstagram(new Date(now-1000).toISOString(),now),true);
  assert.equal(eligibleInstagram(new Date(now-86400000).toISOString(),now),false);
  assert.equal(eligibleInstagram('invalid',now),false);
  const c={channel:'Instagram',address:'123',consent:true,consent_source:'formulário'};
  const m={channel:'Instagram',kind:'message',external_id:'123',received_at:new Date().toISOString()};
  assert.equal(canSend(c,m),true);
  assert.equal(canSend({...c,consent:false},m),false);
  assert.equal(canSend(c,{...m,external_id:'456'}),false);
});
test('personalização e webhook',()=>{
  assert.equal(personalize('Oi, {nome}!','Ana Silva'),'Oi, Ana!');
  const payload={object:'instagram',entry:[{id:'1',messaging:[
    {sender:{id:'2'},timestamp:Date.now(),message:{mid:'m1',text:'VIP'}},
    {sender:{id:'1'},timestamp:Date.now(),message:{mid:'m2',is_echo:true}},
    {sender:{id:'3'},message:{mid:'m3',text:'sem data'}}
  ]}]};
  const events=normalizeMeta(payload);
  assert.equal(events.length,1);assert.equal(events[0].external_id,'2');assert.equal(events[0].text,'VIP');
});
test('bloqueia URLs de flyer externas',()=>{
  const old=process.env.SUPABASE_URL;process.env.SUPABASE_URL='https://example.supabase.co';
  assert.equal(flyerAllowed('https://example.supabase.co/storage/v1/object/public/vila-flyers/a.jpg'),true);
  assert.equal(flyerAllowed('https://evil.example/a.jpg'),false);
  if(old===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=old;
});
