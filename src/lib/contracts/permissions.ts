import type { Role, TicketStatus } from "./index";
export const permissions = {
  reportCreate:["citizen"], reportReview:["verifier"], assign:["admin","supervisor"],
  work:["staff"], proofSubmit:["staff"], proofReview:["verifier"], reopenReview:["verifier"],
  complaint:["citizen"], reopen:["citizen"], catalogEdit:["admin"], scheduler:["admin"],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof permissions;
export function allowed(role:Role, action:Permission) {
  return (permissions[action] as readonly Role[]).includes(role);
}
export const transitions = {
  assign:{from:["unassigned"],to:"assigned"},
  acknowledge:{from:["assigned"],to:"acknowledged"},
  start:{from:["acknowledged"],to:"in_progress"},
  update:{from:["in_progress"],to:"in_progress"},
  submitProof:{from:["in_progress"],to:"proof_pending"},
  acceptProof:{from:["proof_pending"],to:"closed"},
  rejectProof:{from:["proof_pending"],to:"in_progress"},
  approveReopen:{from:["closed"],to:"in_progress"},
  approveReopenInactive:{from:["closed"],to:"unassigned"},
} as const satisfies Record<string,{from:readonly TicketStatus[];to:TicketStatus}>;
