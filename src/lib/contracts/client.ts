import type { Result } from "./index";
export async function api<T>(path:string, options:RequestInit = {}):Promise<Result<T>> {
  const res = await fetch("/api/"+path,{...options,credentials:"same-origin",cache:"no-store",headers:{...(!(options.body instanceof FormData)?{"Content-Type":"application/json"}:{}),...options.headers}});
  return await res.json() as Result<T>;
}
