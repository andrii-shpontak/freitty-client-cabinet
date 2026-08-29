import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { ApiZodResponse } from '../common/swagger/api-zod.decorators';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
@Public()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Report API liveness and database reachability' })
  @ApiZodResponse({
    status: 200,
    schema: 'HealthResponse',
    description: 'API is up and the database answered the probe.',
  })
  @ApiResponse({
    status: 503,
    description: 'The `SELECT 1` database probe failed.',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['error'] },
        db: { type: 'string', enum: ['down'] },
      },
    },
  })
  async check(): Promise<{ status: 'ok'; db: 'up' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ status: 'error', db: 'down' });
    }
    return { status: 'ok', db: 'up' };
  }
}
