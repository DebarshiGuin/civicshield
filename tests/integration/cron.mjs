import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

// Exercise the installed command through the actual pg_cron worker, with a
// separate short-lived schedule on the local test stack only.
export async function checkCron() {
  const sql = statement => execFileSync("docker", [
    "exec", "supabase_db_civicshield", "psql", "-X", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-Atqc", statement,
  ], { encoding: "utf8" }).trim();
  const id = sql(`select cron.schedule('civicshield-test-worker','3 seconds',command)
                  from cron.job where jobname='civicshield-deadlines' and active and schedule='*/5 * * * *'`);
  assert.match(id, /^\d+$/);
  try {
    for (let i = 0; i < 30; i++) {
      await wait(1000);
      if (sql(`select exists(select from cron.job_run_details j join public.scheduler_runs r
              on r.started_at between j.start_time and j.end_time
              where j.jobid=${id} and j.status='succeeded' and r.source='cron'
              and r.actor_id is null and r.finished_at is not null)`) === "t") {
        console.log("Automatic pg_cron execution and persistent run verified");
        return;
      }
    }
    assert.fail("Scheduled worker did not persist a completed cron run");
  } finally {
    sql(`select cron.unschedule(${id})`);
  }
}
