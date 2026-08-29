import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CarrierDto } from '@freitty/contracts';
import { ApiAuthenticated, ApiZodResponse } from '../common/swagger/api-zod.decorators';
import { CarriersService } from './carriers.service';

@ApiTags('Reference')
@ApiAuthenticated()
@Controller('carriers')
export class CarriersController {
  constructor(private readonly carriersService: CarriersService) {}

  @Get()
  @ApiOperation({
    summary: 'List selectable carriers',
    description: 'Populates the carrier picker on the order-creation form.',
  })
  @ApiZodResponse({
    status: 200,
    schema: 'CarrierDto',
    description: 'All carriers.',
    isArray: true,
  })
  async list(): Promise<CarrierDto[]> {
    return this.carriersService.listCarriers();
  }
}
