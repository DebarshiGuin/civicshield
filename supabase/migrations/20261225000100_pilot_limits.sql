begin;
create index media_owner_time on public.media(uploader_id,created_at desc);

-- Called only when a new row will be written, after workflow receipt lookup.
-- The transaction lock serializes the count plus insert for one actor. The
-- volatile trigger takes a fresh READ COMMITTED snapshot after contention.
create function civic_private.limit_writes() returns trigger language plpgsql
 set search_path=pg_catalog,public,pg_temp as $$
declare owner_id uuid; cutoff timestamptz; used integer;
begin
 if tg_table_name='media' then owner_id:=new.uploader_id;
 else owner_id:=new.citizen_id; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,621));
 cutoff:=clock_timestamp()-interval '1 hour';
 if tg_table_name='media' then
   if (select count(*) from media m where m.uploader_id=owner_id and not retiring and created_at>=cutoff)>=40
     then raise exception 'WRITE_LIMIT'; end if;
   if (select count(*) from media m where m.uploader_id=owner_id and not retiring
       and not exists(select from reports r where r.photo_id=m.id)
       and not exists(select from proofs p where p.media_id=m.id))>=8
     then raise exception 'RESERVATION_LIMIT'; end if;
 else
   execute format('select count(*) from public.%I where citizen_id=$1 and created_at >= $2',tg_table_name)
     into used using owner_id,cutoff;
   if used>=(case tg_table_name when 'reports' then 15 when 'complaints' then 10 else 6 end)
     then raise exception 'WRITE_LIMIT'; end if;
 end if;
 return new;
end $$;
revoke all on function civic_private.limit_writes() from public,anon,authenticated,service_role;
create trigger media_limits before insert on public.media for each row execute function civic_private.limit_writes();
create trigger report_limits before insert on public.reports for each row execute function civic_private.limit_writes();
create trigger complaint_limits before insert on public.complaints for each row execute function civic_private.limit_writes();
create trigger reopen_limits before insert on public.reopen_requests for each row execute function civic_private.limit_writes();

-- Keep the original UUID in new audit entries, along with a name snapshot.
create function civic_private.assignment_name() returns trigger language plpgsql
 set search_path=pg_catalog,public,pg_temp as $$
declare dept departments;
begin
 select d.* into dept from departments d join tickets t on t.department_id=d.id where t.id=new.ticket_id;
 if found then new.description:=dept.name||' · '||new.description; end if;
 return new;
end $$;
revoke all on function civic_private.assignment_name() from public,anon,authenticated,service_role;
create trigger assignment_name before insert on public.ticket_events for each row
 when (new.kind='assigned') execute function civic_private.assignment_name();

-- Distinct per-client and global buckets, including on a shared network.
create function public.civic_area_allow(client_key text)
returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare tick timestamptz:=date_trunc('minute',clock_timestamp()); n integer;
begin
 if client_key is null or length(client_key)<>64 then raise exception 'BAD_REQUEST'; end if;
 delete from civic_private.map_windows where bucket<tick-interval '2 minutes';
 insert into civic_private.map_windows as w values(tick,'area:'||client_key,1)
 on conflict(bucket,client) do update set hits=w.hits+1 returning hits into n;
 if n>180 then return false; end if;
 insert into civic_private.map_windows as w values(tick,'area:global',1)
 on conflict(bucket,client) do update set hits=w.hits+1 returning hits into n;
 return n<=1800;
end $$;
revoke all on function public.civic_area_allow(text) from public,anon,authenticated;
grant execute on function public.civic_area_allow(text) to service_role;

create or replace function public.civic_queue(subject_id uuid, resource text, state_filter text,
 before_time timestamptz, before_id uuid, page_size integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare a demo_identities:=civic_private.subject(subject_id); result jsonb;
begin
 if page_size is null or page_size not between 1 and 100 then raise exception 'BAD_REQUEST'; end if;
 if resource='reports' then
   if a.role not in ('verifier','citizen') then raise exception 'FORBIDDEN'; end if;
   select coalesce(jsonb_agg(to_jsonb(q)-'location'-'request_id'-'legacy' order by q.created_at desc,q.id desc),'[]')
   into result from (
     select r.* from reports r where not r.legacy and (a.role='verifier' or r.citizen_id=a.id)
     and (state_filter is null or r.status::text=state_filter)
     and (before_time is null or (r.created_at,r.id)<(before_time,before_id))
     order by r.created_at desc,r.id desc limit page_size+1
   ) q;
 elsif resource='tickets' then
   select coalesce(jsonb_agg(to_jsonb(q)-'legacy' order by q.created_at desc,q.id desc),'[]')
   into result from (
     select t.*,h.city,h.category,h.ward from tickets t join hazards h on h.id=t.hazard_id where not t.legacy and civic_private.visible(a,t)
     and (state_filter is null or t.status::text=state_filter or (state_filter='reopen_pending'
       and exists(select from reopen_requests rr where rr.ticket_id=t.id and rr.status='pending')))
     and (before_time is null or (t.created_at,t.id)<(before_time,before_id))
     order by t.created_at desc,t.id desc limit page_size+1
   ) q;
 else raise exception 'BAD_REQUEST'; end if;
 return result;
end $$;
commit;
