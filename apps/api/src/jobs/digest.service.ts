import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { SuggestionsService } from '../suggestions/suggestions.service';

@Injectable()
export class DigestService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DigestService.name);
  private redisConn: IORedis | null = null;
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private localTimer: NodeJS.Timeout | null = null;
  public mode: 'bullmq-redis' | 'in-process' = 'in-process';

  constructor(
    private readonly prisma: PrismaService,
    private readonly suggestions: SuggestionsService,
  ) {}

  async onModuleInit() {
    const redisHost = process.env.REDIS_HOST;
    if (redisHost) {
      try {
        const conn = new IORedis({
          host: redisHost,
          port: Number(process.env.REDIS_PORT || 6379),
          maxRetriesPerRequest: null,
          enableReadyCheck: true,
          lazyConnect: true,
          retryStrategy: () => null,
        });
        await conn.connect();
        await conn.ping();

        this.redisConn = conn;
        this.queue = new Queue('digest', { connection: conn as any });
        this.worker = new Worker(
          'digest',
          async (job) => {
            if (job.data?.householdId) {
              await this.computeAndStoreDigest(job.data.householdId);
            }
          },
          { connection: conn.duplicate() as any },
        );
        this.mode = 'bullmq-redis';
        this.logger.log(`BullMQ digest worker active on Redis (${redisHost})`);

        const households = await this.prisma.household.findMany({ select: { id: true } });
        for (const hh of households) {
          await this.scheduleDaily(hh.id);
        }
        return;
      } catch (err) {
        this.logger.warn(`Redis unavailable (${(err as Error).message}); falling back to in-process digest scheduler.`);
      }
    }

    this.mode = 'in-process';
    // Run periodic local digest every 12 hours when Redis is not configured
    this.localTimer = setInterval(() => {
      this.runAllHouseholds().catch((e) => this.logger.error(e));
    }, 12 * 60 * 60 * 1000);
    this.localTimer.unref();
  }

  async onModuleDestroy() {
    if (this.localTimer) clearInterval(this.localTimer);
    if (this.worker) await this.worker.close().catch(() => undefined);
    if (this.queue) await this.queue.close().catch(() => undefined);
    if (this.redisConn) await this.redisConn.quit().catch(() => undefined);
  }

  async scheduleDaily(householdId: string) {
    if (this.queue) {
      await this.queue.add(
        'daily',
        { householdId },
        {
          jobId: `daily-${householdId}`,
          repeat: { pattern: '0 7 * * *' },
        },
      );
    }
  }

  async triggerDigest(householdId: string) {
    if (this.queue) {
      await this.queue.add('manual-digest', { householdId });
    }
    return this.computeAndStoreDigest(householdId);
  }

  async runAllHouseholds() {
    const households = await this.prisma.household.findMany({ select: { id: true } });
    for (const hh of households) {
      await this.computeAndStoreDigest(hh.id);
    }
  }

  async computeAndStoreDigest(householdId: string) {
    const { lowStock, expiringSoon, usageForecast } =
      await this.suggestions.computeForHousehold(householdId);

    const summaryParts: string[] = [];
    if (expiringSoon.length > 0) {
      summaryParts.push(
        `Expiring/Expired (${expiringSoon.length}): ${expiringSoon
          .slice(0, 3)
          .map((e) => e.itemName)
          .join(', ')}`,
      );
    }
    if (lowStock.length > 0) {
      summaryParts.push(
        `Low stock (${lowStock.length}): ${lowStock
          .slice(0, 3)
          .map((e) => e.itemName)
          .join(', ')}`,
      );
    }
    if (usageForecast.length > 0) {
      summaryParts.push(
        `Forecasted stockouts (${usageForecast.length}): ${usageForecast
          .slice(0, 2)
          .map((e) => `${e.itemName} (~${e.estimatedDaysToStockout}d)`)
          .join(', ')}`,
      );
    }

    const message =
      summaryParts.length > 0
        ? summaryParts.join(' • ')
        : 'All pantry items are well-stocked with no urgent expiries.';

    const notification = await this.prisma.notification.create({
      data: {
        householdId,
        kind: 'digest',
        title: `Daily Pantry Digest (${expiringSoon.length} expiry, ${lowStock.length} low stock)`,
        message,
      },
    });

    return {
      mode: this.mode,
      notification,
      counts: {
        expiringSoon: expiringSoon.length,
        lowStock: lowStock.length,
        usageForecast: usageForecast.length,
      },
    };
  }
}
