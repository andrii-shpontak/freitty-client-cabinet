import { Injectable } from '@nestjs/common';
import type { HubDto } from '@freitty/contracts';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HubsService {
  constructor(private readonly prisma: PrismaService) {}

  async listHubs(): Promise<HubDto[]> {
    const hubs = await this.prisma.hub.findMany({ orderBy: { name: 'asc' } });
    return hubs.map((hub) => ({
      code: hub.code,
      name: hub.name,
      province: hub.province,
      city: hub.city,
    }));
  }
}
