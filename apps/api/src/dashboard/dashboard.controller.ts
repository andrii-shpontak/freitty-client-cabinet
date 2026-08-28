import { Controller, Get, Query } from '@nestjs/common';
import {
  type ActivityGranularity,
  activityGranularitySchema,
  type DashboardActivityDto,
  type DashboardSummaryDto,
} from '@freitty/contracts';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { DashboardService } from './dashboard.service';
import { type PeriodDays, periodQuerySchema } from './period-query.schema';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  async getSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('period', new ZodValidationPipe(periodQuerySchema)) periodDays: PeriodDays,
  ): Promise<DashboardSummaryDto> {
    return this.dashboardService.getSummary(user.companyId, periodDays);
  }

  @Get('activity')
  async getActivity(
    @CurrentUser() user: AuthenticatedUser,
    @Query('granularity', new ZodValidationPipe(activityGranularitySchema.default('CW'))) granularity: ActivityGranularity,
  ): Promise<DashboardActivityDto> {
    return this.dashboardService.getActivity(user.companyId, granularity);
  }
}
