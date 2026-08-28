import { Injectable } from '@nestjs/common';
import type { CarrierDto } from '@freitty/contracts';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CarriersService {
  constructor(private readonly prisma: PrismaService) {}

  async listCarriers(): Promise<CarrierDto[]> {
    const carriers = await this.prisma.carrier.findMany({ orderBy: { name: 'asc' } });
    return carriers.map((carrier) => ({
      id: carrier.id,
      name: carrier.name,
      phone: carrier.phone ?? null,
    }));
  }
}
