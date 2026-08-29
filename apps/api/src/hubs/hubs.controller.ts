import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HubDto } from '@freitty/contracts';
import { ApiAuthenticated, ApiZodResponse } from '../common/swagger/api-zod.decorators';
import { HubsService } from './hubs.service';

@ApiTags('Reference')
@ApiAuthenticated()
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
