import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { HubDto } from '@freitty/contracts';
import { schemaRef } from '../common/swagger/api-schemas';
import { ApiZodResponse } from '../common/swagger/api-zod.decorators';
import { HubsService } from './hubs.service';

@ApiTags('Reference')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse({
  description: 'Missing or expired access token.',
  schema: schemaRef('ErrorResponse'),
})
@Controller('hubs')
export class HubsController {
  constructor(private readonly hubsService: HubsService) {}

  @Get()
  @ApiOperation({
    summary: 'List selectable hubs',
    description: 'Populates the hub picker on the order-creation form.',
  })
  @ApiZodResponse({ status: 200, schema: 'HubDto', description: 'All hubs.', isArray: true })
  async list(): Promise<HubDto[]> {
    return this.hubsService.listHubs();
  }
}
