import type { getAdminPage } from "@/lib/paginacion-admin";

export const ADMIN_ACTIVITY_PERIODS = [7, 30, 90] as const;
export const DEFAULT_ADMIN_ACTIVITY_PERIOD = 90;

export type AdminActivityPeriod = (typeof ADMIN_ACTIVITY_PERIODS)[number];

export function readAdminActivityPeriod(value: string | null): AdminActivityPeriod {
  return ADMIN_ACTIVITY_PERIODS.find((days) => String(days) === value) ?? DEFAULT_ADMIN_ACTIVITY_PERIOD;
}

export type AdminActivitySummary = {
  id: number;
  date: string;
  action: string;
  resource: string;
  detail: string;
};

export type AdminActivityPage = ReturnType<typeof getAdminPage> & { items: AdminActivitySummary[] };
