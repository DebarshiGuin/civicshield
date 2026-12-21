import "server-only";
import { cookies } from "next/headers";
import { config } from "./config";
import { findIdentity } from "./db";
import { verifyToken, issueToken, TTL } from "./token";
import { ApiError } from "./http";
const COOKIE="civicshield_session";
export async function actor(){
  const c=config();const token=(await cookies()).get(COOKIE)?.value;
  const claims=token&&verifyToken(token,c.sessionSecret);
  if(!claims)throw new ApiError("UNAUTHENTICATED","Sign in required");
  const identity=await findIdentity(claims.sub,"id");
  if(!identity)throw new ApiError("UNAUTHENTICATED","Sign in required");
  return identity;
}
export async function setSession(id:string){
  const c=config();(await cookies()).set(COOKIE,issueToken(id,c.sessionSecret),{httpOnly:true,secure:c.secure,sameSite:"strict",path:"/",maxAge:TTL});
}
export async function clearSession(){
  const c=config();(await cookies()).set(COOKIE,"",{httpOnly:true,secure:c.secure,sameSite:"strict",path:"/",maxAge:0});
}
