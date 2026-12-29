"use client";

import { useEffect, useState } from "react";
import type { Redactions } from "@/lib/contracts";
import { requestDeadline } from "@/lib/ui/deadline";
import { actorHeaders, sessionExpired } from "@/lib/ui/api";
import { Button } from "../ui/button";

export function PhotoReview({id,masks,change,confirm,confirmed}:{
  id:string;masks:Redactions|null;change:(m:Redactions|null)=>void;
  confirm:(v:boolean)=>void;confirmed:boolean;
}){
  const [preview,setPreview]=useState<{source:Redactions;url:string;id:string;attempt:number;ready:boolean}|null>(null);
  const [corner,setCorner]=useState<[number,number]|null>(null);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(!masks)return;
    const ctrl=new AbortController();
    let url="";
    const timer = setTimeout(async () => {
      const deadline = requestDeadline(20_000, ctrl.signal);
      try {
        const res = await fetch("/api/media/preview", {
          method: "POST", headers: {...actorHeaders(), "Content-Type":"application/json"},
          body: JSON.stringify({id, masks}), cache: "no-store", signal: deadline.signal,
        });
        if (ctrl.signal.aborted) return;
        if (res.status === 401 || res.status === 403) {
          window.dispatchEvent(new CustomEvent(sessionExpired, { detail: {
            code: res.status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN",
            message: "Review access unavailable. Sign in again.",
          }}));
          return;
        }
        if (!res.ok || res.headers.get("content-type") !== "image/webp") throw Error();
        const blob = await res.blob();
        if (deadline.signal.aborted) throw Error();
        url = URL.createObjectURL(blob);
      } catch {
        // A failed render cannot reuse a previous approval.
        url = "";
      } finally {
        deadline.dispose();
      }
      if (!ctrl.signal.aborted) setPreview({id, source:masks, attempt, url, ready:false});
    }, 250);
    return ()=>{clearTimeout(timer);ctrl.abort();if(url)URL.revokeObjectURL(url);};
  },[id,masks,attempt]);
  function update(next:Redactions|null){confirm(false);setCorner(null);change(next);}
  const current = preview?.id === id && preview.source === masks && preview.attempt === attempt ? preview : null;
  const ready = !!current?.ready && !!current.url;
  return <div className="space-y-3 text-sm">
    <label className="flex items-center gap-2"><input type="checkbox" checked={!!masks} onChange={e=>update(e.target.checked?[]:null)}/>Include reviewed public photo</label>
    {masks && <>
      <p>Cover faces, plates and personal details. Select two opposite corners for each black rectangle. The private original stays private.</p>
      {/* Reserve the frame and keep controls mounted throughout dragging. */}
      <div className="relative grid h-64 place-items-center bg-surface-muted sm:h-80" aria-busy={!ready && current?.url !== ""}>
        {current?.url === "" ? (
          <Button type="button" variant="outline" onClick={() => {confirm(false); retry(n => n + 1);}}>Retry photo preview</Button>
        ) : !ready && <p role="status" className="absolute">Preparing public preview…</p>}
        {current?.url && <div className="relative w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={current.url} src={current.url} alt="Public photo preview"
            className="block max-h-64 max-w-full cursor-crosshair sm:max-h-80"
            onLoad={() => setPreview(prev => prev === current ? {...prev, ready: true} : prev)}
            onError={() => {
              confirm(false);
              setPreview(prev => prev === current ? {...prev, url: "", ready: false} : prev);
            }}
            onClick={e => {
            if(!ready || masks.length>=24 || e.currentTarget.closest("fieldset:disabled"))return;
            const r=e.currentTarget.getBoundingClientRect();
            const x=Math.round((e.clientX-r.left)*1000/r.width), y=Math.round((e.clientY-r.top)*1000/r.height);
            confirm(false);
            if(!corner)return setCorner([x,y]);
            if(x!==corner[0]&&y!==corner[1])update([...masks,{x:Math.min(x,corner[0]),y:Math.min(y,corner[1]),width:Math.abs(x-corner[0]),height:Math.abs(y-corner[1])}]);
          }}/>
          {corner&&<span className="pointer-events-none absolute size-3 -translate-1/2 rounded-full border-2 border-white bg-black" style={{left:corner[0]/10+"%",top:corner[1]/10+"%"}}/>}
        </div>}
      </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" type="button" variant="outline" disabled={!masks.length&&!corner} onClick={()=>update(corner?[...masks]:masks.slice(0,-1))}>Undo mask</Button>
          <Button size="sm" type="button" variant="outline" disabled={masks.length>=24} onClick={()=>update([...masks,{x:250,y:250,width:500,height:500}])}>Add mask by keyboard</Button>
        </div>
        {masks.length>0&&<fieldset className="grid grid-cols-2 gap-2"><legend>Adjust last mask (thousandths)</legend>
          {(["x","y","width","height"] as const).map(key=>{
            const m=masks.at(-1)!;
            return <label key={key}>{key}<input className="min-h-6 w-full" type="range" min={key.length===1?0:1} max={1000-m[({x:"width",y:"height",width:"x",height:"y"} as const)[key]]} value={m[key]} onChange={e=>update([...masks.slice(0,-1),{...m,[key]:Number(e.target.value)}])}/></label>;
          })}
        </fieldset>}
        <label className="flex items-start gap-2"><input type="checkbox" disabled={!ready || !!corner} checked={ready && confirmed} onChange={e=>confirm(ready && !corner && e.target.checked)}/>I reviewed this copy and approve it for public display.</label>
    </>}
  </div>;
}
