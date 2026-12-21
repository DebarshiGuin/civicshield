begin;
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create type public.demo_role as enum ('citizen','verifier','staff','supervisor','admin');
create type public.city as enum ('durgapur','bardhaman');
create type public.category as enum ('pothole','manhole','drain','wiring','other');
create type public.priority as enum ('low','medium','high');
create type public.report_status as enum ('pending','approved','rejected');
create type public.ticket_status as enum ('unassigned','assigned','acknowledged','in_progress','proof_pending','closed');
create table public.departments (
 id uuid primary key default gen_random_uuid(), name text not null unique, active boolean not null default true
);
create table public.demo_identities (
 id uuid primary key default gen_random_uuid(), handle text not null unique, name text not null, role public.demo_role not null,
 department_id uuid references public.departments, active boolean not null default true,
 check ((role='staff')=(department_id is not null))
);
create table public.routing_rules (
 id uuid primary key default gen_random_uuid(), city public.city not null, ward text not null, category public.category not null,
 department_id uuid not null references public.departments, unique(city,ward,category)
);
create table public.deadline_rules (
 priority public.priority primary key, ack_hours integer not null check(ack_hours between 1 and 720),
 resolve_hours integer not null check(resolve_hours between 2 and 2160 and resolve_hours>ack_hours)
);
create table public.media (
 id uuid primary key default gen_random_uuid(), uploader_id uuid not null references public.demo_identities,
 purpose text not null check(purpose in ('report','proof')), object_key text not null unique,
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp')),
 size_bytes integer not null check(size_bytes between 1 and 3145728),
 ticket_id uuid, created_at timestamptz not null default now(),
 check((purpose='proof')=(ticket_id is not null)),
 check(object_key like uploader_id::text || '/' || id::text || '.%')
);
create table public.reports (
 id uuid primary key default gen_random_uuid(), citizen_id uuid not null references public.demo_identities, request_id uuid not null,
 city public.city not null, ward text not null, category public.category not null, description text not null check(length(description) between 3 and 1000),
 latitude double precision not null check(latitude between -90 and 90), longitude double precision not null check(longitude between -180 and 180),
 source text not null check(source in ('gps','manual')), accuracy_m double precision,
 location extensions.geography(Point,4326) generated always as (extensions.st_setsrid(extensions.st_makepoint(longitude,latitude),4326)::extensions.geography) stored,
 photo_id uuid unique references public.media, status public.report_status not null default 'pending',
 reviewed_by uuid references public.demo_identities, review_reason text, reviewed_at timestamptz,
 created_at timestamptz not null default now(), unique(citizen_id,request_id),
 check ((source='manual' and accuracy_m is null) or (source='gps' and accuracy_m is not null and accuracy_m>0 and accuracy_m<=100000)),
 check ((status='pending' and reviewed_by is null and review_reason is null and reviewed_at is null) or
 (status<>'pending' and reviewed_by is not null and review_reason is not null and reviewed_at is not null))
);
create table public.hazards (
 id uuid primary key default gen_random_uuid(), original_report_id uuid not null unique references public.reports,
 city public.city not null, ward text not null, category public.category not null,
 location extensions.geography(Point,4326) not null, created_at timestamptz not null default now()
);
create table public.tickets (
 id uuid primary key default gen_random_uuid(), hazard_id uuid not null unique references public.hazards,
 department_id uuid references public.departments, priority public.priority not null default 'medium',
 status public.ticket_status not null default 'unassigned', assigned_at timestamptz, ack_due_at timestamptz, resolve_due_at timestamptz,
 acknowledged_at timestamptz, closed_at timestamptz, escalated boolean not null default false, cycle integer not null default 1 check(cycle>0),
 created_at timestamptz not null default now(),
 check ((status='unassigned' and department_id is null and assigned_at is null and ack_due_at is null and resolve_due_at is null) or
 (status<>'unassigned' and department_id is not null and assigned_at is not null and ack_due_at is not null and resolve_due_at is not null and ack_due_at>assigned_at and resolve_due_at>ack_due_at)),
 check ((status='closed')=(closed_at is not null)),
 check (status in ('unassigned','assigned') or acknowledged_at is not null)
);
alter table public.media add foreign key(ticket_id) references public.tickets;
create table public.proofs (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.tickets, uploader_id uuid not null references public.demo_identities,
 media_id uuid not null unique references public.media, description text not null check(length(description) between 3 and 1000),
 status public.report_status not null default 'pending', reviewed_by uuid references public.demo_identities, review_reason text, reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 check (reviewed_by is distinct from uploader_id),
 check ((status='pending' and reviewed_by is null and review_reason is null and reviewed_at is null) or
 (status<>'pending' and reviewed_by is not null and review_reason is not null and reviewed_at is not null))
);
create unique index one_pending_proof on public.proofs(ticket_id) where status='pending';
create table public.ticket_events (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.tickets, actor_id uuid references public.demo_identities,
 kind text not null, description text not null, created_at timestamptz not null default now()
);
create table public.escalations (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.tickets, cycle integer not null,
 deadline_kind text not null check(deadline_kind in ('ack','resolution')), due_at timestamptz not null,
 source text not null check(source in ('cron','manual')), created_at timestamptz not null default now(),
 unique(ticket_id,cycle,deadline_kind)
);
create table public.complaints (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.tickets, citizen_id uuid not null references public.demo_identities,
 request_id uuid not null, reason text not null check(length(reason) between 3 and 1000), created_at timestamptz not null default now(), unique(citizen_id,request_id)
);
create table public.reopen_requests (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.tickets, citizen_id uuid not null references public.demo_identities,
 request_id uuid not null, reason text not null check(length(reason) between 3 and 1000), status public.report_status not null default 'pending',
 reviewed_by uuid references public.demo_identities, review_reason text, created_at timestamptz not null default now(), unique(citizen_id,request_id)
);
create unique index one_pending_reopen on public.reopen_requests(ticket_id) where status='pending';
create table public.operation_receipts (
 actor_id uuid not null references public.demo_identities, request_id uuid not null, operation text not null,
 input_hash text not null, result jsonb not null, created_at timestamptz not null default now(), primary key(actor_id,request_id)
);
create table public.scheduler_runs (
 id uuid primary key default gen_random_uuid(), source text not null check(source in ('cron','manual')),
 started_at timestamptz not null default now(), finished_at timestamptz, escalations_created integer not null default 0
);
create index report_owner on public.reports(citizen_id,created_at desc);
create index report_geo on public.reports using gist(location);
create index hazard_geo on public.hazards using gist(location);
create index ticket_department on public.tickets(department_id,status);
create index ticket_ack_due on public.tickets(ack_due_at) where acknowledged_at is null;
create index ticket_resolve_due on public.tickets(resolve_due_at) where closed_at is null;
create index event_timeline on public.ticket_events(ticket_id,created_at);
-- Server-only demo data. Explicit deny-by-default: no anon/authenticated policies.
do $$ declare tbl text; begin
 foreach tbl in array array['departments','demo_identities','routing_rules','deadline_rules','media','reports','hazards','tickets','proofs','ticket_events','escalations','complaints','reopen_requests','operation_receipts','scheduler_runs'] loop
 execute format('alter table public.%I enable row level security',tbl);
 execute format('revoke all on public.%I from public, anon, authenticated',tbl);
 execute format('grant select, insert, update, delete on public.%I to service_role',tbl);
 end loop;
end $$;
-- Bucket is private; no permissive policy for anon/authenticated.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('civicshield-media','civicshield-media',false,3145728,array['image/jpeg','image/png','image/webp']);
-- Cron installed here; scheduling the escalation function is Stage B.
create extension if not exists pg_cron;
commit;
