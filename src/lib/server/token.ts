import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
const Claims = z.strictObject({sub:z.uuid(),exp:z.number().int(),iat:z.number().int()});
export const TTL = 7200;
export function equal(a:string,b:string) {
  const x=Buffer.from(a), y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
function signature(payload:string,key:string) { return createHmac("sha256",key).update(payload).digest("base64url"); }
export function issueToken(sub:string,key:string,now=Math.floor(Date.now()/1000)) {
  const payload=Buffer.from(JSON.stringify({sub,iat:now,exp:now+TTL})).toString("base64url");
  return payload+"."+signature(payload,key);
}
export function verifyToken(token:string,key:string,now=Math.floor(Date.now()/1000)) {
  if(token.length>1024) return null;
  const parts=token.split(".");
  if(parts.length!==2 || !equal(signature(parts[0],key),parts[1])) return null;
  try {
    const claims=Claims.parse(JSON.parse(Buffer.from(parts[0],"base64url").toString()));
    return claims.exp>now && claims.iat<=now && claims.exp-claims.iat===TTL ? claims : null;
  } catch { return null; }
}
