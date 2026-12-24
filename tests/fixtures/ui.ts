import {
  Id,
  Catalog,
  Identity,
  Report,
  Ticket,
  TicketDetail,
  type Role,
} from "@/lib/contracts";
import { demoDetail, demoIdentity, demoReport, demoTicket } from "@/fixtures/demo";

export const PREVIEW_BANNER_TEXT = "Synthetic UI preview — no persistence";

const DEPTS = {
  roads: "10000000-0000-4000-8000-000000000001",
  drainage: "10000000-0000-4000-8000-000000000002",
  electrical: "10000000-0000-4000-8000-000000000003",
} as const;

export const uiIdentities: Record<Role, Identity> = {
  citizen: demoIdentity,
  verifier: Identity.parse({
    id: "20000000-0000-4000-8000-000000000003",
    handle: "verifier",
    name: "Demo Verifier",
    role: "verifier",
    department_id: null,
  }),
  staff: Identity.parse({
    id: "20000000-0000-4000-8000-000000000004",
    handle: "roads",
    name: "Demo Roads Staff",
    role: "staff",
    department_id: DEPTS.roads,
  }),
  supervisor: Identity.parse({
    id: "20000000-0000-4000-8000-000000000006",
    handle: "supervisor",
    name: "Demo Supervisor",
    role: "supervisor",
    department_id: null,
  }),
  admin: Identity.parse({
    id: "20000000-0000-4000-8000-000000000007",
    handle: "admin",
    name: "Demo Admin",
    role: "admin",
    department_id: null,
  }),
};

export const uiCatalog: Catalog = Catalog.parse({
  departments: [
    { id: DEPTS.roads, name: "Demo Roads", active: true },
    { id: DEPTS.drainage, name: "Demo Drainage", active: true },
    { id: DEPTS.electrical, name: "Demo Electrical", active: true },
  ],
  rules: [
    {
      id: "70000000-0000-4000-8000-000000000001",
      city: "durgapur",
      ward: "demo-1",
      category: "pothole",
      department_id: DEPTS.roads,
    },
    {
      id: "70000000-0000-4000-8000-000000000002",
      city: "durgapur",
      ward: "demo-1",
      category: "drain",
      department_id: DEPTS.drainage,
    },
    {
      id: "70000000-0000-4000-8000-000000000003",
      city: "bardhaman",
      ward: "demo-1",
      category: "wiring",
      department_id: DEPTS.electrical,
    },
  ],
  deadlines: [
    { priority: "low", ack_hours: 48, resolve_hours: 336 },
    { priority: "medium", ack_hours: 24, resolve_hours: 168 },
    { priority: "high", ack_hours: 4, resolve_hours: 24 },
  ],
});

export const uiReports: Report[] = [
  demoReport,
  Report.parse({
    id: "30000000-0000-4000-8000-000000000011",
    citizen_id: demoIdentity.id,
    city: "durgapur",
    ward: "demo-1",
    category: "drain",
    description:
      "Synthetic pending report: blocked stormwater drain near sample crossing.",
    latitude: 23.5224,
    longitude: 87.3145,
    source: "gps",
    accuracy_m: 14,
    photo_id: null,
    status: "pending",
    review_reason: null,
    created_at: "2026-12-20T06:30:00Z",
  }),
  Report.parse({
    id: "30000000-0000-4000-8000-000000000012",
    citizen_id: demoIdentity.id,
    city: "bardhaman",
    ward: "demo-2",
    category: "pothole",
    description:
      "Synthetic approved report routed outside demo-1 (manual assignment required).",
    latitude: 23.232,
    longitude: 87.861,
    source: "manual",
    accuracy_m: null,
    photo_id: null,
    status: "approved",
    review_reason: "Verified synthetic example for manual routing queue.",
    created_at: "2026-12-18T11:15:00Z",
  }),
  Report.parse({
    id: "30000000-0000-4000-8000-000000000013",
    citizen_id: demoIdentity.id,
    city: "durgapur",
    ward: "demo-1",
    category: "wiring",
    description: "Synthetic closed case for reopen demonstration.",
    latitude: 23.518,
    longitude: 87.309,
    source: "gps",
    accuracy_m: 9,
    photo_id: null,
    status: "approved",
    review_reason: "Synthetic approval.",
    created_at: "2026-12-10T08:00:00Z",
  }),
  Report.parse({
    ...demoReport,
    id: "30000000-0000-4000-8000-000000000014",
    description: "Synthetic pothole awaiting proof review.",
    created_at: "2026-12-16T08:00:00Z",
  }),
  Report.parse({
    ...demoReport,
    id: "30000000-0000-4000-8000-000000000015",
    description: "Synthetic pothole repair in progress.",
    created_at: "2026-12-19T07:00:00Z",
  }),
];

export const uiTickets: Ticket[] = [
  demoTicket,
  Ticket.parse({
    id: "50000000-0000-4000-8000-000000000012",
    hazard_id: "40000000-0000-4000-8000-000000000012",
    department_id: null,
    priority: "medium",
    status: "unassigned",
    assigned_at: null,
    ack_due_at: null,
    resolve_due_at: null,
    acknowledged_at: null,
    closed_at: null,
    escalated: false,
    created_at: "2026-12-18T12:00:00Z",
  }),
  Ticket.parse({
    id: "50000000-0000-4000-8000-000000000013",
    hazard_id: "40000000-0000-4000-8000-000000000013",
    department_id: DEPTS.roads,
    priority: "high",
    status: "proof_pending",
    assigned_at: "2026-12-16T09:00:00Z",
    ack_due_at: "2026-12-16T13:00:00Z",
    resolve_due_at: "2026-12-17T09:00:00Z",
    acknowledged_at: "2026-12-16T10:20:00Z",
    closed_at: null,
    escalated: true,
    created_at: "2026-12-16T09:00:00Z",
  }),
  Ticket.parse({
    id: "50000000-0000-4000-8000-000000000014",
    hazard_id: "40000000-0000-4000-8000-000000000014",
    department_id: DEPTS.electrical,
    priority: "medium",
    status: "closed",
    assigned_at: "2026-12-10T09:00:00Z",
    ack_due_at: "2026-12-11T09:00:00Z",
    resolve_due_at: "2026-12-17T09:00:00Z",
    acknowledged_at: "2026-12-10T11:00:00Z",
    closed_at: "2026-12-14T15:30:00Z",
    escalated: false,
    created_at: "2026-12-10T09:00:00Z",
  }),
  Ticket.parse({
    id: "50000000-0000-4000-8000-000000000015",
    hazard_id: "40000000-0000-4000-8000-000000000015",
    department_id: DEPTS.roads,
    priority: "medium",
    status: "in_progress",
    assigned_at: "2026-12-19T08:00:00Z",
    ack_due_at: "2026-12-20T08:00:00Z",
    resolve_due_at: "2026-12-26T08:00:00Z",
    acknowledged_at: "2026-12-19T12:00:00Z",
    closed_at: null,
    escalated: false,
    created_at: "2026-12-19T08:00:00Z",
  }),
];

export const uiTicketDetails: Record<string, TicketDetail> = {
  [demoTicket.id]: TicketDetail.parse({
    ...demoDetail,
    events: [
      {
        id: "60000000-0000-4000-8000-000000000000",
        ticket_id: demoTicket.id,
        kind: "report_approved",
        description: "Synthetic report approved and routed to Demo Roads.",
        created_at: "2026-12-13T08:59:00Z",
      },
      ...demoDetail.events,
    ],
  }),
  "50000000-0000-4000-8000-000000000012": TicketDetail.parse({
    ticket: uiTickets[1],
    report: uiReports[2],
    events: [
      {
        id: "60000000-0000-4000-8000-000000000021",
        ticket_id: "50000000-0000-4000-8000-000000000012",
        kind: "report_approved",
        description:
          "No active routing rule matched bardhaman/demo-2/pothole; created unassigned.",
        created_at: "2026-12-18T12:00:00Z",
      },
    ],
    proofs: [],
    escalations: [],
    complaints: [],
    reopen_requests: [],
  }),
  "50000000-0000-4000-8000-000000000013": TicketDetail.parse({
    ticket: uiTickets[2],
    report: uiReports[4],
    events: [
      {
        id: "60000000-0000-4000-8000-000000000031",
        ticket_id: "50000000-0000-4000-8000-000000000013",
        kind: "assigned",
        description: "Assigned to Demo Roads (high priority).",
        created_at: "2026-12-16T09:00:00Z",
      },
      {
        id: "60000000-0000-4000-8000-000000000032",
        ticket_id: "50000000-0000-4000-8000-000000000013",
        kind: "acknowledged",
        description: "Crew scheduled inspection.",
        created_at: "2026-12-16T10:20:00Z",
      },
      {
        id: "60000000-0000-4000-8000-000000000033",
        ticket_id: "50000000-0000-4000-8000-000000000013",
        kind: "started",
        description: "Patching crew arrived on site.",
        created_at: "2026-12-16T14:00:00Z",
      },
      {
        id: "60000000-0000-4000-8000-000000000034",
        ticket_id: "50000000-0000-4000-8000-000000000013",
        kind: "deadline_missed",
        description: "Resolution deadline missed; recorded by manual run.",
        created_at: "2026-12-17T09:05:00Z",
      },
      {
        id: "60000000-0000-4000-8000-000000000035",
        ticket_id: "50000000-0000-4000-8000-000000000013",
        kind: "proof_submitted",
        description: "Synthetic repair proof submitted for verifier review.",
        created_at: "2026-12-17T16:10:00Z",
      },
    ],
    proofs: [
      {
        id: "80000000-0000-4000-8000-000000000001",
        ticket_id: "50000000-0000-4000-8000-000000000013",
        uploader_id: uiIdentities.staff.id,
        media_id: "90000000-0000-4000-8000-000000000001",
        description: "Synthetic cold-mix patch applied and compacted.",
        status: "pending",
        review_reason: null,
        created_at: "2026-12-17T16:10:00Z",
      },
    ],
    escalations: [
      {
        id: "81000000-0000-4000-8000-000000000001",
        ticket_id: "50000000-0000-4000-8000-000000000013",
        cycle: 1,
        deadline_kind: "resolution",
        due_at: "2026-12-17T09:00:00Z",
        source: "manual",
        created_at: "2026-12-17T09:05:00Z",
      },
    ],
    complaints: [
      {
        id: "82000000-0000-4000-8000-000000000001",
        ticket_id: "50000000-0000-4000-8000-000000000013",
        citizen_id: demoIdentity.id,
        reason: "Synthetic complaint: delayed resolution during demo.",
        created_at: "2026-12-17T11:30:00Z",
      },
    ],
    reopen_requests: [],
  }),
  "50000000-0000-4000-8000-000000000014": TicketDetail.parse({
    ticket: uiTickets[3],
    report: uiReports[3],
    events: [
      {
        id: "60000000-0000-4000-8000-000000000041",
        ticket_id: "50000000-0000-4000-8000-000000000014",
        kind: "assigned",
        description: "Assigned to Demo Electrical.",
        created_at: "2026-12-10T09:00:00Z",
      },
      {
        id: "60000000-0000-4000-8000-000000000042",
        ticket_id: "50000000-0000-4000-8000-000000000014",
        kind: "proof_accepted",
        description: "Verifier accepted synthetic repair proof and closed ticket.",
        created_at: "2026-12-14T15:30:00Z",
      },
      {
        id: "60000000-0000-4000-8000-000000000043",
        ticket_id: "50000000-0000-4000-8000-000000000014",
        kind: "reopen_requested",
        description: "Synthetic reopen request awaiting verifier decision.",
        created_at: "2026-12-19T10:00:00Z",
      },
    ],
    proofs: [
      {
        id: "80000000-0000-4000-8000-000000000002",
        ticket_id: "50000000-0000-4000-8000-000000000014",
        uploader_id: uiIdentities.staff.id,
        media_id: "90000000-0000-4000-8000-000000000002",
        description: "Synthetic insulation sleeve replaced.",
        status: "approved",
        review_reason: "Looks clear in synthetic check.",
        created_at: "2026-12-14T12:00:00Z",
      },
    ],
    escalations: [],
    complaints: [],
    reopen_requests: [
      {
        id: "83000000-0000-4000-8000-000000000001",
        ticket_id: "50000000-0000-4000-8000-000000000014",
        citizen_id: demoIdentity.id,
        reason: "Synthetic reopen request: cover became loose again.",
        status: "pending",
        review_reason: null,
        created_at: "2026-12-19T10:00:00Z",
      },
    ],
  }),
  "50000000-0000-4000-8000-000000000015": TicketDetail.parse({
    ticket: uiTickets[4],
    report: uiReports[5],
    events: [
      {
        id: "60000000-0000-4000-8000-000000000051",
        ticket_id: "50000000-0000-4000-8000-000000000015",
        kind: "assigned",
        description: "Assigned to Demo Roads.",
        created_at: "2026-12-19T08:00:00Z",
      },
      {
        id: "60000000-0000-4000-8000-000000000052",
        ticket_id: "50000000-0000-4000-8000-000000000015",
        kind: "acknowledged",
        description: "Acknowledged by Demo Roads crew.",
        created_at: "2026-12-19T12:00:00Z",
      },
      {
        id: "60000000-0000-4000-8000-000000000053",
        ticket_id: "50000000-0000-4000-8000-000000000015",
        kind: "started",
        description: "Excavation and sub-base prep begun.",
        created_at: "2026-12-20T07:45:00Z",
      },
    ],
    proofs: [],
    escalations: [],
    complaints: [],
    reopen_requests: [],
  }),
};

export function getPreviewDetail(ticketId: string): TicketDetail | null {
  return Id.safeParse(ticketId).success ? uiTicketDetails[ticketId] ?? null : null;
}

export const sampleServiceAreas = [
  {
    slug: "durgapur" as const,
    label: "Durgapur",
    center: { latitude: 23.5204, longitude: 87.3119 },
    bounds: [87.2, 23.45, 87.45, 23.62] as [number, number, number, number],
    reporting_enabled: true,
  },
  {
    slug: "bardhaman" as const,
    label: "Bardhaman (Burdwan)",
    center: { latitude: 23.2324, longitude: 87.8615 },
    bounds: [87.78, 23.16, 87.95, 23.3] as [number, number, number, number],
    reporting_enabled: true,
  },
];

export const samplePublicHazards = [
  {
    id: "40000000-0000-4000-8000-000000000001",
    city: "durgapur" as const,
    category: "pothole" as const,
    status: "assigned" as const,
    latitude: 23.521,
    longitude: 87.313,
    created_at: "2026-12-20T09:00:00Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000002",
    city: "durgapur" as const,
    category: "drain" as const,
    status: "in_progress" as const,
    latitude: 23.525,
    longitude: 87.318,
    created_at: "2026-12-19T08:00:00Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000003",
    city: "bardhaman" as const,
    category: "wiring" as const,
    status: "closed" as const,
    latitude: 23.233,
    longitude: 87.862,
    created_at: "2026-12-18T10:00:00Z",
  },
];
