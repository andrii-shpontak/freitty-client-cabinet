import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  type ActivityGranularity,
  ACTIVITY_GRANULARITIES,
  activityGranularitySchema,
  type DashboardActivityDto,
  type DashboardSummaryDto,
} from '@freitty/contracts';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { schemaRef } from '../common/swagger/api-schemas';
import { ApiValidationErrorResponse, ApiZodResponse } from '../common/swagger/api-zod.decorators';
import { DashboardService } from './dashboard.service';
import { type PeriodDays, periodQuerySchema } from './period-query.schema';

@ApiTags('Dashboard')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse({
  description: 'Missing or expired access token.',
  schema: schemaRef('ErrorResponse'),
})
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @ApiOperation({
    summary: 'Get headline dashboard figures for a rolling period',
    description: "Every figure is scoped to the signed-in user's company.",
  })
  @ApiQuery({
    name: 'period',
    required: false,
    schema: { type: 'string', pattern: '^\\d+d$', default: '30d', example: '30d' },
    description: 'Rolling window in days, written as "<N>d".',
  })
  @ApiZodResponse({
    status: 200,
    schema: 'DashboardSummaryDto',
    description: 'Summary for the requested period.',
  })
  @ApiValidationErrorResponse()
  async getSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('period', new ZodValidationPipe(periodQuerySchema)) periodDays: PeriodDays,
  ): Promise<DashboardSummaryDto> {
    return this.dashboardService.getSummary(user.companyId, periodDays);
  }

  @Get('activity')
  @ApiOperation({
    summary: 'Get bucketed order and spend activity',
    description: "Every bucket is scoped to the signed-in user's company.",
  })
  @ApiQuery({
    name: 'granularity',
    required: false,
    schema: { type: 'string', enum: [...ACTIVITY_GRANULARITIES], default: 'CW' },
    description: 'Bucket size for the activity series.',
  })
  @ApiZodResponse({
    status: 200,
    schema: 'DashboardActivityDto',
    description: 'Activity buckets and their totals.',
  })
  @ApiValidationErrorResponse()
  async getActivity(
    @CurrentUser() user: AuthenticatedUser,
    @Query('granularity', new ZodValidationPipe(activityGranularitySchema.default('CW')))
    granularity: ActivityGranularity,
  ): Promise<DashboardActivityDto> {
    return this.dashboardService.getActivity(user.companyId, granularity);
  }
}
