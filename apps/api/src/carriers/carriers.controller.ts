import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { CarrierDto } from '@freitty/contracts';
import { schemaRef } from '../common/swagger/api-schemas';
import { ApiZodResponse } from '../common/swagger/api-zod.decorators';
import { CarriersService } from './carriers.service';

@ApiTags('Reference')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse({
  description: 'Missing or expired access token.',
  schema: schemaRef('ErrorResponse'),
})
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
