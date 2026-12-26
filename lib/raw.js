export async function rawBody(req,max=1048576){
  const parts=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>max){const e=new Error('Arquivo muito grande.');e.status=413;throw e}parts.push(chunk)}
  return Buffer.concat(parts);
}
