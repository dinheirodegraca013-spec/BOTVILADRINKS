export function config() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase não configurado.');
  return {url, key};
}
export async function supa(path, {token, method='GET', body, headers={}}={}) {
  const {url,key}=config();
  const res=await fetch(url+path,{method,headers:{
    apikey:key, ...(token?{Authorization:'Bearer '+token}:{}),
    ...(body!==undefined?{'Content-Type':'application/json'}:{}), ...headers
  },body:body===undefined?undefined:JSON.stringify(body)});
  const text=await res.text();
  let data;try{data=text?JSON.parse(text):null}catch{data=null}
  if(!res.ok){const e=new Error(data?.message||data?.msg||data?.error_description||'Falha no Supabase.');e.status=res.status;throw e}
  return data;
}
export async function admin(req) {
  const token=(req.headers.authorization||'').match(/^Bearer (.+)$/)?.[1];
  if(!token){const e=new Error('Faça login.');e.status=401;throw e}
  const user=await supa('/auth/v1/user',{token});
  const rows=await supa('/rest/v1/vila_admins?select=user_id&user_id=eq.'+encodeURIComponent(user.id),{token});
  if(!rows?.length){const e=new Error('Acesso administrativo não autorizado.');e.status=403;throw e}
  return {token,user};
}
export async function table(name, token, query='') {
  return supa('/rest/v1/'+name+'?'+query,{token});
}
export async function insert(name, token, body) {
  return supa('/rest/v1/'+name,{token,method:'POST',body,headers:{Prefer:'return=representation'}});
}
