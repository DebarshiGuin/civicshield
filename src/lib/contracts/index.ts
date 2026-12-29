import { z } from "zod";
export const Role = z.enum(["citizen","verifier","staff","supervisor","admin"]);
export type Role = z.infer<typeof Role>;
import { CATEGORY_LABELS } from "../categories";
export const Category = z.enum(Object.keys(CATEGORY_LABELS) as (keyof typeof CATEGORY_LABELS)[]);
export const SubmissionCategory = Category.exclude(["other"]);
export const City = z.enum(["durgapur","bardhaman"]);
export const Priority = z.enum(["low","medium","high"]);
export const ReportStatus = z.enum(["pending","approved","rejected"]);
export const TicketStatus = z.enum(["unassigned","assigned","acknowledged","in_progress","proof_pending","closed"]);
export type TicketStatus = z.infer<typeof TicketStatus>;
export const Id = z.uuid();
export const Timestamp = z.iso.datetime({offset:true});
const inputText = z.string().refine(v => !v.includes("\0") && !/[\ud800-\udfff]/u.test(v), "Invalid text");
export const Reason = inputText.trim().min(3).max(1000);
export const Identity = z.object({id:Id, handle:z.string(), name:z.string(), role:Role, department_id:Id.nullable()});
export type Identity = z.infer<typeof Identity>;
export const Location = z.strictObject({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),source:z.enum(["gps","manual"]),accuracy_m:z.number().positive().max(100000).nullable()}).refine(v=>v.source==="gps"?v.accuracy_m!==null:v.accuracy_m===null,"GPS requires accuracy; manual pin uses null");
export const CreateReport = z.strictObject({request_id:Id,city:City,ward:inputText.trim().min(1).max(40),category:SubmissionCategory,description:Reason,location:Location,photo_id:Id});
const Decision = z.strictObject({request_id:Id,decision:z.enum(["approve","reject"]),reason:Reason});
export const Assign = z.strictObject({request_id:Id,department_id:Id,priority:Priority,reason:Reason});
export const Work = z.strictObject({request_id:Id,action:z.enum(["acknowledge","start","update"]),description:Reason});
export const Proof = z.strictObject({request_id:Id,photo_id:Id,description:Reason});
export const CitizenAction = z.strictObject({request_id:Id,reason:Reason});
export const Upload = z.strictObject({purpose:z.enum(["report","proof"]),ticket_id:Id.nullable()}).refine(v=>v.purpose==="proof"?v.ticket_id!==null:v.ticket_id===null);
export const DepartmentInput = z.strictObject({name:inputText.trim().min(2).max(100),active:z.boolean()});
export const RoutingInput = z.strictObject({city:City,ward:inputText.trim().min(1).max(40).refine(v=>v!=="unmapped","Unmapped reports require manual assignment"),category:Category,department_id:Id});
export const DeadlineInput = z.strictObject({priority:Priority,ack_hours:z.number().int().min(1).max(720),resolve_hours:z.number().int().min(2).max(2160)}).refine(v=>v.resolve_hours>v.ack_hours);
export const Report = z.object({approved_category:Category.nullable().optional(),ticket_id:Id.nullable().optional(),public_id:Id.nullable().optional(),id:Id,citizen_id:Id.optional(),city:City,ward:z.string(),category:Category,description:z.string(),latitude:z.number(),longitude:z.number(),source:z.enum(["gps","manual"]),accuracy_m:z.number().nullable(),photo_id:Id.nullable(),status:ReportStatus,review_reason:z.string().nullable(),created_at:Timestamp});
export const Ticket = z.object({publication_reviewed:z.boolean().optional(),id:Id,hazard_id:Id,city:City.optional(),ward:z.string().optional(),category:Category.optional(),department_id:Id.nullable(),priority:Priority,status:TicketStatus,assigned_at:Timestamp.nullable(),ack_due_at:Timestamp.nullable(),resolve_due_at:Timestamp.nullable(),acknowledged_at:Timestamp.nullable(),closed_at:Timestamp.nullable(),escalated:z.boolean(),created_at:Timestamp});
export const Event = z.object({id:Id,ticket_id:Id,kind:z.string(),description:z.string(),created_at:Timestamp});
export const Department = z.object({id:Id,name:z.string(),active:z.boolean()});
export const RoutingRule = RoutingInput.extend({id:Id});
export const Deadline = z.object({priority:Priority,ack_hours:z.number(),resolve_hours:z.number()});
export const Catalog = z.object({wards:z.array(z.object({city:City,ward:z.string()})).optional(),departments:z.array(Department),rules:z.array(RoutingRule),deadlines:z.array(Deadline)});
export type Report = z.infer<typeof Report>;
export type Ticket = z.infer<typeof Ticket>;
export type Catalog = z.infer<typeof Catalog>;
export const ErrorCode = z.enum(["BAD_REQUEST","UNAUTHENTICATED","FORBIDDEN","NOT_FOUND","CONFLICT","TOO_LARGE","RATE_LIMITED","UNSUPPORTED_MEDIA","NOT_IMPLEMENTED","UNAVAILABLE","INTERNAL"]);
export type ErrorCode = z.infer<typeof ErrorCode>;
export type Result<T> = {data:T} | {error:{code:ErrorCode;message:string}};
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const imageMimeTypes = ["image/jpeg","image/png","image/webp"] as const;
export const ProfileInput = z.strictObject({
  name:inputText.trim().min(2).max(60).regex(/^[^<>\p{Cc}\p{Cf}]+$/u),
  city:City, appearance:z.enum(["system","light","dark"]),
});
export const ProfilePatch = z.union([
  ProfileInput.pick({ name: true }),
  ProfileInput.pick({ city: true, appearance: true }),
  ProfileInput, // Existing v0.3.1 clients still submit the complete form.
]);
export const Profile = ProfileInput.extend({configured:z.boolean().optional(),email:z.email(),role:Role});
export type Profile = z.infer<typeof Profile>;
export const Mask = z.strictObject({
  x:z.int().min(0), y:z.int().min(0), width:z.int().positive(), height:z.int().positive(),
}).refine(m=>m.x+m.width<=1000 && m.y+m.height<=1000);
export const Redactions = Mask.array().max(24);
export type Redactions = z.infer<typeof Redactions>;
export const Publication = z.strictObject({
  precision:z.enum(["exact","generalised","withheld"]),
  summary:Reason,
  photo:Redactions.nullable(),
});
export const ProofReview = Decision.extend({proof_id:Id,repair_photo:Redactions.optional()})
 .refine(v=>v.decision==="approve" || !v.repair_photo);
export const ReopenReview = Decision.extend({reopen_id:Id});
export const DepartmentUpsert = DepartmentInput.extend({id:Id.optional()});
export const RoutingUpsert = RoutingInput.extend({id:Id.optional()});
export const ProofRecord = z.object({id:Id,ticket_id:Id,uploader_id:Id.optional(),media_id:Id,description:z.string(),status:ReportStatus,review_reason:z.string().nullable(),created_at:Timestamp});
export const Escalation = z.object({id:Id,ticket_id:Id,cycle:z.number().int(),deadline_kind:z.enum(["ack","resolution"]),due_at:Timestamp,source:z.enum(["cron","manual"]),created_at:Timestamp});
export const Complaint = z.object({id:Id,ticket_id:Id,citizen_id:Id.optional(),reason:z.string(),created_at:Timestamp});
export const ReopenRequest = Complaint.extend({status:ReportStatus,review_reason:z.string().nullable()});
export const TicketDetail = z.object({ticket:Ticket,report:Report,events:z.array(Event),proofs:z.array(ProofRecord),escalations:z.array(Escalation),complaints:z.array(Complaint),reopen_requests:z.array(ReopenRequest)});
export type TicketDetail = z.infer<typeof TicketDetail>;
export const MediaLink = z.object({url:z.url(),expires_at:Timestamp});
export const UploadResult = z.object({id:Id});
export const SchedulerResult = z.object({run_id:Id,source:z.literal("manual"),escalations_created:z.number().int().nonnegative()});
export const Review = Decision.extend({publish_public:z.boolean(),
    correction:z.strictObject({category:SubmissionCategory,reason:Reason}).optional(),
    publication:Publication.optional()})
  .refine(v => (!v.publication || v.publish_public) && (!v.correction || v.decision==="approve"))
  .refine(v => v.decision === "approve" || !v.publish_public);
export const ReportReview = Review;
export const PublicDetail = z.strictObject({
  id:Id,city:City,category:Category,status:TicketStatus,created_at:Timestamp,
  ward:z.string().nullable(),summary:z.string().nullable(),department:z.string().nullable(),
  precision:Publication.shape.precision,latitude:z.number().nullable(),longitude:z.number().nullable(),
  photo:z.boolean(),repair:z.boolean(),resolve_due_at:Timestamp.nullable(),closed_at:Timestamp.nullable(),
});
export type PublicDetail = z.infer<typeof PublicDetail>;
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
export const ServiceArea = z.strictObject({
  slug: City, label: z.string(), center: z.strictObject({latitude, longitude}),
  bounds: z.tuple([longitude, latitude, longitude, latitude]), reporting_enabled: z.boolean(),
});
export const PublicHazard = z.strictObject({
  id: Id, city: City, category: Category, status: TicketStatus, latitude, longitude, created_at: Timestamp,
});
export type PublicHazard = z.infer<typeof PublicHazard>;
export type ServiceArea = z.infer<typeof ServiceArea>;
export const PublicHazardsPage = z.strictObject({
  items: PublicHazard.array().max(100), next_cursor: z.string().min(1).max(256).nullable(),
});
export type PublicHazardsPage = z.infer<typeof PublicHazardsPage>;
