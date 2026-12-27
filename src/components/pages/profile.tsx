"use client";

import { useEffect, useState } from "react";
import { Profile, ProfileInput } from "@/lib/contracts";
import { safeApi } from "@/lib/ui/api";
import { useSession } from "@/lib/ui/use-session";
import { initials, ROLE_LABELS } from "@/lib/ui/format";
import { writePreferredCity } from "@/lib/ui/theme";
import { useTheme } from "../shared/theme-provider";
import { AppShell } from "../shared/shell";
import { Input, Select } from "../ui/form-controls";
import { Button } from "../ui/button";

export default function ProfilePage({preferences=false}:{preferences?:boolean}){
  const {identity,loading,logout,logoutError,error}=useSession();
  const [user,setUser]=useState<{id:string;name:string}|null>(null);

  return <AppShell loading={loading} identity={identity && user?.id===identity.id?{...identity,name:user.name}:identity} onLogout={logout}>
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{preferences?"Preferences":"My profile"}</h1>
      {loading && <p role="status">Checking account…</p>}
      {identity && <Settings preferences={preferences} key={identity.id} saved={value=>{setUser({id:identity.id,name:value.name});}} />}

      {(error || logoutError) && <p role="alert">{error?.message ?? logoutError}</p>}
    </div>
  </AppShell>;
}

function Settings({saved,preferences}:{preferences:boolean;saved:(p:Profile)=>void}){
  const [data,setData]=useState<Profile|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [success,setSuccess]=useState(false);
  const {setMode}=useTheme();
  useEffect(()=>{
    const ctrl=new AbortController();
    safeApi<Profile>("profile",{signal:ctrl.signal}).then(result=>{
      if(!ctrl.signal.aborted){
        if("error" in result) setError(result.error.message);
        else setData(result.data);
      }
    }).catch(()=>{if(!ctrl.signal.aborted)setError("Refresh to load your profile.");});
    return ()=>ctrl.abort();
  },[]);
  if(!data) return <p role="status">{error||"Loading profile…"}</p>;
  return <form className="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
    onChange={()=>setSuccess(false)} onSubmit={async event=>{
      event.preventDefault();
      if(busy) return;
      const {name,city,appearance}=data;
      const input=ProfileInput.safeParse({name,city,appearance});
      if(!input.success) return setError("Use a display name of 2–60 characters without control characters or angle brackets.");
      setBusy(true);
      // PATCH requires all fields. Preserve edits saved on the other page.
      const latest = await safeApi<Profile>("profile");
      if ("error" in latest) {setBusy(false);return setError(latest.error.message);}
      const current = latest.data;
      if (current.email !== data.email || current.role !== data.role) {
        setBusy(false);
        return setError("Account changed. Reload before saving.");
      }
      const changes = preferences
        ? {name:current.name,city,appearance}
        : {name:input.data.name,city:current.city,appearance:current.appearance};
      const result=await safeApi<Profile>("profile",{method:"PATCH",body:JSON.stringify(changes)});
      setBusy(false);
      if("error" in result) return setError(result.error.message);
      setSuccess(true);setError("");setData(result.data);saved(result.data);
      if (preferences) {setMode(result.data.appearance);writePreferredCity(result.data.city);}

    }}>
    {!preferences && <div className="flex items-center gap-4 border-b border-border pb-5">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-selected-bg text-lg font-semibold text-primary">{initials(data.name)}</span>
      <div className="min-w-0 text-sm"><p className="font-semibold">{ROLE_LABELS[data.role]}</p>
        <p className="break-all text-muted-foreground">Verified email · {data.email}</p></div>
    </div>}
    <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm font-medium">
      {!preferences ? <label className="grid gap-2">Display name<Input value={data.name} readOnly={data.role!=="citizen"} maxLength={60} required onChange={e=>setData({...data,name:e.target.value})}/></label> : <>
      <label id="preferences" className="grid gap-2">Preferred city<Select value={data.city} onChange={e=>setData({...data,city:e.target.value as Profile["city"]})}>
        <option value="durgapur">Durgapur</option><option value="bardhaman">Burdwan</option></Select></label>
      <label className="grid gap-2">Sign-in appearance<Select value={data.appearance} onChange={e=>setData({...data,appearance:e.target.value as Profile["appearance"]})}>
        <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></Select></label>
      <p className="text-xs font-normal text-muted-foreground">Saved defaults follow you when signing in. You can still switch appearance on this device.</p></>}
      {success && <p role="status">{preferences?"Preferences saved.":"Profile saved."}</p>}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {(preferences || data.role==="citizen") && <Button type="submit" className="justify-self-start">{busy?"Saving…":"Save changes"}</Button>}
    </fieldset>
  </form>;
}
