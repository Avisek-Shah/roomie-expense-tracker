import { requireRoom } from "../auth/session";
import { prismaSource } from "./prisma-source";
import type { DashboardSource } from "./source";

export async function roomSource(): Promise<DashboardSource> {
  return prismaSource(await requireRoom());
}
