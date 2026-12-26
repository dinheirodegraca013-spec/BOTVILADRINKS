export async function answerVilaDrinks(message,context=[]){
  const key=process.env.OPENAI_API_KEY;
  if(!key||!message)throw Error('OpenAI não configurada.');
  const model=process.env.OPENAI_MODEL||'gpt-4.1-mini';
  const instructions=`Você é o atendente oficial do Vila Drinks. Responda em português, com simpatia e objetividade. Use somente os dados fornecidos no contexto. Nunca invente datas, atrações, preços ou endereços. Se a informação não estiver no contexto, diga que vai encaminhar para a equipe. Não prometa envio automático fora das regras da Meta. Contexto atual: ${JSON.stringify(context)}`;
  const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,instructions,input:message,max_output_tokens:350})});
  if(!r.ok)throw Error('OpenAI recusou a resposta.');
  const data=await r.json();
  return String(data.output_text||data.output?.flatMap(x=>x.content||[]).map(x=>x.text||'').join('')||'').trim();
}
