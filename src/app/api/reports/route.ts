import { queue } from "@/lib/server/pages";
import { mutation } from "@/lib/server/workflow";
export const POST = mutation("reportCreate");
export const GET = queue("reports");
