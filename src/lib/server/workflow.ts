import "server-only";
import { z } from "zod";
import {
  Assign, CitizenAction, CreateReport, Deadline, DeadlineInput, Department, DepartmentUpsert,
  Id, Proof, ProofReview, ReopenReview, Report, Review, RoutingRule, RoutingUpsert,
  SchedulerResult, Ticket, UploadResult, Work,
} from "@/lib/contracts";
import { allowed, type Permission } from "@/lib/contracts/permissions";
import { actor } from "./session";
import { cleanup } from "./media";
import { rpc } from "./db";
import { fail, guard, json, ok, requireOrigin } from "./http";

const routes = {
  reportCreate: ["reportCreate", CreateReport, Report],
  reportReview: ["reportReview", Review, z.object({ report: Report, ticket: Ticket.nullable() })],
  assign: ["assign", Assign, Ticket],
  work: ["work", Work, Ticket],
  proofSubmit: ["proofSubmit", Proof, Ticket],
  proofReview: ["proofReview", ProofReview, Ticket],
  complaint: ["complaint", CitizenAction, UploadResult],
  reopen: ["reopen", CitizenAction, UploadResult],
  reopenReview: ["reopenReview", ReopenReview, Ticket],
  departments: ["catalogEdit", DepartmentUpsert, Department],
  rules: ["catalogEdit", RoutingUpsert, RoutingRule],
  deadlines: ["catalogEdit", DeadlineInput, Deadline],
  scheduler: ["scheduler", z.strictObject({}), SchedulerResult],
} as const satisfies Record<string, readonly [Permission, z.ZodType, z.ZodType]>;

export function mutation(op: keyof typeof routes) {
  const [permission, input, output] = routes[op];
  const admin = permission === "catalogEdit" || permission === "scheduler";
  return (req: Request, context: { params: Promise<{ id?: string }> }) => guard(op, async () => {
    requireOrigin(req);
    const user = await actor();
    if (req.headers.has("X-Civic-Actor") && req.headers.get("X-Civic-Actor") !== user.id)
      return fail("FORBIDDEN", "Account changed. Reload before continuing.");
    if (!allowed(user.role, permission)) return fail("FORBIDDEN", "Role cannot perform this action");
    const parsed = input.safeParse(await json(req));
    if (!parsed.success) return fail("BAD_REQUEST", "Invalid fields for " + op);
    const args = { subject_id: user.id, op, body: parsed.data };
    if (admin) {
      const result = output.parse(await rpc("civic_manage", args));
      if (op === "scheduler") await cleanup(null, null);
      return ok(result);
    }
    const target = op === "reportCreate" ? null : (await context.params).id;
    if (op !== "reportCreate" && !Id.safeParse(target).success) return fail("BAD_REQUEST", "Invalid record ID");
    const data = await rpc("civic_workflow", { ...args, target });
    const result=output.parse(data);
    if ("report" in result) delete result.report.citizen_id;
    return ok(result, op === "reportCreate" ? 201 : 200);
  });
}
