import { Controller, Get } from '@nestjs/common';
import type { HubDto } from '@freitty/contracts';
import { HubsService } from './hubs.service';

@Controller('hubs')
export class HubsController {
  constructor(private readonly hubsService: HubsService) {}

  @Get()
  async list(): Promise<HubDto[]> {
    return this.hubsService.listHubs();
  }
}
