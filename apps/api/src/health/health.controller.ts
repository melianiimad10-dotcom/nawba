import {
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Report process liveness without requiring a database connection.
   * GET /api/health
   */
  @Get()
  check(): {
    status: string;
    service: string;
    version: string;
    timestamp: string;
  } {
    return {
      status: 'ok',
      service: 'nawba-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Return HTTP 503 when the database probe cannot complete.
   * GET /api/health/ready
   */
  @Get('ready')
  async ready(): Promise<{
    status: string;
    database: string;
    timestamp: string;
  }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok',
        database: 'up',
        timestamp: new Date().toISOString(),
      };
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
  }
}
