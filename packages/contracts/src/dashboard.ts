import { z } from 'zod';

const trendDirectionSchema = z.enum(['up', 'flat', 'down']);

const kpiTrendSchema = z.object({
  value: z.number(),
  deltaLabel: z.string(),
  direction: trendDirectionSchema,
});

const needAttentionAlertSchema = z.object({
  orderNumber: z.string(),
  reason: z.string(),
});

export const dashboardSummaryDtoSchema = z.object({
  activeOrders: kpiTrendSchema,
  completed: kpiTrendSchema,
  needAttention: z.object({
    value: z.number(),
    awaitingAction: z.number(),
    alerts: z.array(needAttentionAlertSchema),
  }),
});
export type DashboardSummaryDto = z.infer<typeof dashboardSummaryDtoSchema>;

export const ACTIVITY_GRANULARITIES = ['DAY', 'CW', 'MONTH', 'QUARTER'] as const;
export const activityGranularitySchema = z.enum(ACTIVITY_GRANULARITIES);
export type ActivityGranularity = z.infer<typeof activityGranularitySchema>;

export const activityBucketSchema = z.object({
  label: z.string(),
  completedOrders: z.number(),
  spendCents: z.number(),
});
export type ActivityBucket = z.infer<typeof activityBucketSchema>;

export const dashboardActivityDtoSchema = z.object({
  granularity: activityGranularitySchema,
  buckets: z.array(activityBucketSchema),
  summary: z.object({
    completedTotal: z.number(),
    completedDeltaPct: z.number(),
    spendTotalCents: z.number(),
    avgPerOrderCents: z.number(),
    bestBucketLabel: z.string(),
    bestBucketSpendCents: z.number(),
  }),
});
export type DashboardActivityDto = z.infer<typeof dashboardActivityDtoSchema>;
