"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Id, type PublicDetail, type Result } from "@/lib/contracts";
import { safeApi } from "@/lib/ui/api";
import { CATEGORY_LABELS, cityLabel } from "@/lib/ui/format";
import { TicketStatusBadge, TimestampText } from "@/components/shared/status";
import { X } from "lucide-react";
import { usePublicationVisibility } from "./use-publication-visibility";
import { Button } from "../ui/button";

export interface MapSelection {
  id: string;
  inScope: (record: PublicDetail) => boolean;
  onClose: () => void;
  onWithdrawn: () => void;
}

type Props = ({ id: string; standalone: true } | (MapSelection & { standalone?: false }));

export function PublicCase(props: Props) {
  const [revision, refresh] = useState(0);
  const [hidden, suspend] = useState(false);
  usePublicationVisibility((hidden) => {
    suspend(hidden);
    refresh((n) => n + 1);
  });
  if (hidden) return null;
  return <PublicContent key={revision} {...props} retry={() => refresh((n) => n + 1)} />;
}

function PublicContent(props: Props & { retry: () => void }) {
  const {id, standalone, retry} = props;
  const [result, setResult] = useState<Result<PublicDetail>>();
  const [message, setMessage] = useState("");
  const receive = useEffectEvent((response: Result<PublicDetail>) => {
    if (!props.standalone) {
      if ("data" in response) {
        if (response.data.id !== id || !props.inScope(response.data)) return props.onWithdrawn();
      } else if (["NOT_FOUND", "FORBIDDEN", "UNAUTHENTICATED"].includes(response.error.code)) {
        return props.onWithdrawn();
      }
    }
    setResult(response);
  });
  useEffect(() => {
    if (document.hidden || !Id.safeParse(id).success) return;
    const ctl = new AbortController();
    safeApi<PublicDetail>("public/hazards/" + id, {signal: ctl.signal})
      .then(response => { if (!ctl.signal.aborted) receive(response); })
      .catch(() => {
        if (!ctl.signal.aborted) receive({error:{code:"UNAVAILABLE", message:"Try again."}});
      });
    return () => ctl.abort();
  }, [id]);
  const close = !props.standalone && (
    <Button variant="ghost" size="icon" className="ml-auto" aria-label="Close hazard detail" onClick={props.onClose}>
      <X className="size-4" aria-hidden="true" />
    </Button>
  );
  if (!Id.safeParse(id).success || (result && ("error" in result || result.data.id !== id)))
    return <div role="status">Public details unavailable. <Button size="sm" variant="outline" onClick={retry}>Retry</Button>{close}</div>;
  if (!result) return <p role="status">Loading public record… {close}</p>;
  const d=result.data;
  const path="/hazards/"+id;
  return <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center gap-2">
      {standalone
        ? <h1 className="text-xl font-semibold">{CATEGORY_LABELS[d.category]}</h1>
        : <h2 className="font-semibold text-heading">{CATEGORY_LABELS[d.category]}</h2>}
      <TicketStatusBadge status={d.status}/>
      {close}
    </div>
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
