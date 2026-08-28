import { Controller, Get } from '@nestjs/common';
import type { CarrierDto } from '@freitty/contracts';
import { CarriersService } from './carriers.service';

@Controller('carriers')
export class CarriersController {
  constructor(private readonly carriersService: CarriersService) {}

  @Get()
  async list(): Promise<CarrierDto[]> {
    return this.carriersService.listCarriers();
  }
}
