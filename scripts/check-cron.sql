-- Run after the first five-minute tick following seed, before a manual sweep.
-- No raw command text, private media or identity data in the result.
select j.jobid, d.runid, r.id as receipt, r.started_at, r.finished_at, r.escalations_created,
  (select count(distinct deadline_kind) from public.escalations
   where ticket_id='50000000-0000-4000-8000-000000000001' and source='cron' and cycle=1) as seed_misses
from cron.job j join cron.job_run_details d using(jobid)
join public.scheduler_runs r on r.started_at between d.start_time and d.end_time
where j.jobname='civicshield-deadlines' and j.active and d.status='succeeded'
  and r.source='cron' and r.actor_id is null and r.finished_at between r.started_at and d.end_time
order by r.started_at desc limit 5;
