import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { JwtGuard } from '../common/jwt.guard';
import { HouseholdAccessService } from '../common/household-access.service';
import { PrismaService } from '../prisma/prisma.service';

class RecordPriceDto {
  @IsString()
  itemId!: string;

  @IsNumber()
  @Min(0.01)
  price!: number;

  @IsOptional()
  @IsString()
  store?: string;

  @IsOptional()
  @IsString()
  currency?: string;
}

@Controller('prices')
@UseGuards(JwtGuard)
export class PricesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: HouseholdAccessService,
  ) {}

  @Get('item/:itemId/history')
  async history(@Req() req: any, @Param('itemId') itemId: string) {
    const item = await this.access.assertItemAccess(req.user.sub, itemId);
    const records = await this.prisma.priceHistory.findMany({
      where: { itemId },
      orderBy: { recordedAt: 'desc' },
      take: 10,
    });

    const latest = records[0]?.price ?? null;
    const prev = records[1]?.price ?? null;
    const delta = latest !== null && prev !== null ? Number((latest - prev).toFixed(2)) : 0;
    const trend = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';

    return {
      itemId: item.id,
      itemName: item.name,
      latestPrice: latest,
      delta,
      trend,
      records,
    };
  }

  @Get('overview')
  async overview(@Req() req: any, @Query('householdId') householdId?: string) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, householdId);
    const items = await this.prisma.item.findMany({
      where: { householdId: hhId },
      include: {
        prices: {
          orderBy: { recordedAt: 'desc' },
          take: 5,
        },
      },
      orderBy: { name: 'asc' },
    });

    return items.map((it) => {
      const latest = it.prices[0] ?? null;
      const previous = it.prices[1] ?? null;
      const delta =
        latest && previous ? Number((latest.price - previous.price).toFixed(2)) : 0;
      const minPrice = it.prices.length
        ? Math.min(...it.prices.map((p) => p.price))
        : null;
      const bestStore = it.prices.find((p) => p.price === minPrice)?.store ?? null;

      return {
        itemId: it.id,
        itemName: it.name,
        unit: it.defaultUnit,
        preferredStore: it.preferredStore,
        latestPrice: latest?.price ?? null,
        latestStore: latest?.store ?? null,
        delta,
        trend: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
        bestPrice: minPrice,
        bestStore,
        history: it.prices,
      };
    });
  }

  @Post()
  async record(@Req() req: any, @Body() dto: RecordPriceDto) {
    await this.access.assertItemAccess(req.user.sub, dto.itemId);
    return this.prisma.priceHistory.create({
      data: {
        itemId: dto.itemId,
        price: dto.price,
        store: dto.store?.trim() || 'Manual Entry',
        currency: dto.currency || 'INR',
      },
    });
  }
}
