"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Id, type PublicDetail, type Result } from "@/lib/contracts";
import { safeApi } from "@/lib/ui/api";
import { CATEGORY_LABELS, cityLabel } from "@/lib/ui/format";
import { TicketStatusBadge, TimestampText } from "@/components/shared/status";
import { Button } from "../ui/button";

export function PublicCase({id,standalone=false}:{id:string;standalone?:boolean}){
  const [result,setResult]=useState<Result<PublicDetail>>();
  const [message,setMessage]=useState("");
  const [refresh,retry]=useState(0);
  useEffect(()=>{
    if(!Id.safeParse(id).success)return;
    const ctl=new AbortController();
    safeApi<PublicDetail>("public/hazards/"+id,{signal:ctl.signal})
      .then(r=>{if(!ctl.signal.aborted)setResult(r);}).catch(()=>{if(!ctl.signal.aborted)setResult({error:{code:"UNAVAILABLE",message:"Try again."}});});
    function invalidate(){
      ctl.abort();
      setResult(undefined);
      setMessage("");
    }
    function restore(e:PageTransitionEvent){
      if(e.persisted){invalidate();retry(n=>n+1);}
    }
    function visibility(){
      if(document.hidden) invalidate();
      else retry(n=>n+1);
    }
    window.addEventListener("pageshow",restore);
    document.addEventListener("visibilitychange",visibility);
    return ()=>{
      ctl.abort();
      window.removeEventListener("pageshow",restore);
      document.removeEventListener("visibilitychange",visibility);
    };
  },[id,refresh]);
  if(!Id.safeParse(id).success || (result && ("error" in result||result.data.id!==id)))
    return <div role="status">Public details unavailable. <Button size="sm" variant="outline" onClick={()=>retry(n=>n+1)}>Retry</Button></div>;
  if(!result)return <p role="status">Loading public record…</p>;
  const d=result.data;
  const path="/hazards/"+id;
  return <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
    {standalone&&<div className="flex flex-wrap items-center gap-3">
      <h1 className="text-xl font-semibold">{CATEGORY_LABELS[d.category]}</h1><TicketStatusBadge status={d.status}/>
    </div>}
    <p>{cityLabel(d.city)}{d.ward && d.ward!=="unmapped"?" · Ward "+d.ward:""} · {d.latitude===null?"Location withheld":(d.precision==="exact"?"Exact":"Approximate")+" pin · "+d.latitude+", "+d.longitude}</p>
    {d.summary&&<p className="whitespace-pre-wrap leading-6">{d.summary}</p>}
    {d.department&&<p>Assigned to <strong>{d.department}</strong></p>}
    <ol className="space-y-1 border-l-2 border-primary pl-3">
      <li>Verified · <TimestampText value={d.created_at}/></li>
      {d.closed_at?<li>Resolved · <TimestampText value={d.closed_at}/></li>:
        d.resolve_due_at&&<li>Resolution target · <TimestampText value={d.resolve_due_at}/></li>}
    </ol>
    {(["photo","repair"] as const).map(asset=>d[asset]&&<figure key={asset}>
      <figcaption className="mb-1 font-medium">{asset==="photo"?"Reviewed hazard":"Verified repair"}</figcaption>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img loading="lazy" src={"/api/public/hazards/"+id+"/"+asset} className="aspect-video w-full rounded-md bg-surface-muted object-contain" alt={asset==="photo"?"Approved hazard photograph":"Approved repair photograph"}/>
    </figure>)}
    <p className="font-mono text-xs text-muted-foreground">{id}</p>
    <div className="flex flex-wrap items-center gap-3">
      {!standalone&&<Link className="text-primary underline" href={path}>Open public record</Link>}
      <Button size="sm" variant="outline" onClick={async()=>{
        try{await navigator.clipboard.writeText(location.origin+path);setMessage("Link copied.");}
        catch{setMessage(location.origin+path);}
      }}>Copy public link</Button>
      <span role="status">{message}</span>
    </div>
  </div>;
}
