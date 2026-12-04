import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { JwtGuard } from '../common/jwt.guard';
import { HouseholdAccessService } from '../common/household-access.service';
import { normalizeUnit } from '../common/enums';
import { PrismaService } from '../prisma/prisma.service';

class CreateItemDto {
  @IsOptional()
  @IsString()
  householdId?: string;

  @IsString()
  name!: string;

  @IsString()
  defaultUnit!: string;

  @IsOptional()
  @IsString()
  barcode?: string;

  @IsOptional()
  @IsNumber()
  minQty?: number;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  preferredAisle?: string;

  @IsOptional()
  @IsString()
  preferredStore?: string;
}

class UpdateItemDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  defaultUnit?: string;

  @IsOptional()
  @IsNumber()
  minQty?: number;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  preferredAisle?: string;

  @IsOptional()
  @IsString()
  preferredStore?: string;

  @IsOptional()
  @IsString()
  barcode?: string;
}

class AddLotDto {
  @IsString()
  itemId!: string;

  @IsNumber()
  @Min(0.01)
  qty!: number;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  expiryAt?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class ConsumeDto {
  @IsString()
  lotId!: string;

  @IsNumber()
  @Min(0.01)
  qty!: number;
}

@Controller('inventory')
@UseGuards(JwtGuard)
export class InventoryController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: HouseholdAccessService,
  ) {}

  @Get('overview')
  async overview(@Req() req: any, @Query('householdId') householdId?: string) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, householdId);
    const lots = await this.prisma.inventoryLot.findMany({
      where: { item: { householdId: hhId } },
      include: { item: true },
      orderBy: [{ expiryAt: 'asc' }, { boughtAt: 'desc' }],
    });

    return lots.map((lot) => {
      const remaining = Math.max(0, Number((lot.qty - lot.consumedQty).toFixed(2)));
      const daysLeft = lot.expiryAt
        ? Math.ceil((new Date(lot.expiryAt).getTime() - Date.now()) / 86400000)
        : null;
      return {
        lotId: lot.id,
        itemId: lot.itemId,
        itemName: lot.item.name,
        category: lot.item.category,
        preferredAisle: lot.item.preferredAisle,
        qty: remaining,
        initialQty: lot.qty,
        consumedQty: lot.consumedQty,
        unit: lot.unit,
        boughtAt: lot.boughtAt,
        expiryAt: lot.expiryAt,
        daysLeft,
        notes: lot.notes,
      };
    });
  }

  @Get('items')
  async listItems(@Req() req: any, @Query('householdId') householdId?: string) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, householdId);
    const items = await this.prisma.item.findMany({
      where: { householdId: hhId },
      include: {
        inventory: true,
        prices: { orderBy: { recordedAt: 'desc' }, take: 2 },
      },
      orderBy: { name: 'asc' },
    });

    return items.map((item) => {
      const currentStock = Number(
        item.inventory.reduce((acc, l) => acc + Math.max(0, l.qty - l.consumedQty), 0).toFixed(2),
      );
      const latestPrice = item.prices[0] ?? null;
      return {
        ...item,
        currentStock,
        lowStock: currentStock < item.minQty,
        latestPrice,
      };
    });
  }

  @Post('items')
  async createItem(@Req() req: any, @Body() dto: CreateItemDto) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, dto.householdId);
    return this.prisma.item.create({
      data: {
        householdId: hhId,
        name: dto.name.trim(),
        defaultUnit: normalizeUnit(dto.defaultUnit),
        minQty: dto.minQty ?? 1,
        barcode: dto.barcode?.trim() || null,
        category: dto.category?.trim() || 'Pantry Misc',
        preferredAisle: dto.preferredAisle?.trim() || 'Aisle 7 - General',
        preferredStore: dto.preferredStore?.trim() || null,
      },
    });
  }

  @Patch('items/:id')
  async updateItem(@Req() req: any, @Param('id') id: string, @Body() dto: UpdateItemDto) {
    await this.access.assertItemAccess(req.user.sub, id);
    return this.prisma.item.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        defaultUnit: dto.defaultUnit ? normalizeUnit(dto.defaultUnit) : undefined,
        minQty: dto.minQty,
        category: dto.category,
        preferredAisle: dto.preferredAisle,
        preferredStore: dto.preferredStore,
        barcode: dto.barcode,
      },
    });
  }

  @Delete('items/:id')
  async deleteItem(@Req() req: any, @Param('id') id: string) {
    await this.access.assertItemAccess(req.user.sub, id);
    await this.prisma.item.delete({ where: { id } });
    return { deleted: true };
  }

  @Post('lots')
  async addLot(@Req() req: any, @Body() dto: AddLotDto) {
    const item = await this.access.assertItemAccess(req.user.sub, dto.itemId);
    return this.prisma.inventoryLot.create({
      data: {
        itemId: item.id,
        qty: dto.qty,
        unit: normalizeUnit(dto.unit || item.defaultUnit),
        expiryAt: dto.expiryAt ? new Date(dto.expiryAt) : null,
        notes: dto.notes?.trim() || null,
      },
      include: { item: true },
    });
  }

  @Post('consume')
  async consume(@Req() req: any, @Body() dto: ConsumeDto) {
    const lot = await this.access.assertLotAccess(req.user.sub, dto.lotId);
    const remaining = Math.max(0, lot.qty - lot.consumedQty);
    if (remaining <= 0) {
      throw new BadRequestException('This inventory lot is already empty');
    }
    const delta = Math.min(dto.qty, remaining);
    const updated = await this.prisma.inventoryLot.update({
      where: { id: lot.id },
      data: { consumedQty: { increment: delta } },
    });
    return {
      ...updated,
      remainingQty: Math.max(0, Number((updated.qty - updated.consumedQty).toFixed(2))),
    };
  }

  @Delete('lots/:id')
  async deleteLot(@Req() req: any, @Param('id') id: string) {
    await this.access.assertLotAccess(req.user.sub, id);
    await this.prisma.inventoryLot.delete({ where: { id } });
    return { deleted: true };
  }
}
