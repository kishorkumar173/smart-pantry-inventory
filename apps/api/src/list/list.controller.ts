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
import { IsBoolean, IsNumber, IsOptional, IsString } from 'class-validator';
import { JwtGuard } from '../common/jwt.guard';
import { HouseholdAccessService } from '../common/household-access.service';
import { normalizeUnit } from '../common/enums';
import { PrismaService } from '../prisma/prisma.service';

class AddListEntryDto {
  @IsOptional()
  @IsString()
  itemId?: string;

  @IsOptional()
  @IsString()
  customText?: string;

  @IsOptional()
  @IsNumber()
  qty?: number;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  neededBy?: string;
}

class ToggleEntryDto {
  @IsBoolean()
  checked!: boolean;
}

@Controller('list')
@UseGuards(JwtGuard)
export class ListController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: HouseholdAccessService,
  ) {}

  @Get('current')
  async current(@Req() req: any, @Query('householdId') householdId?: string) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, householdId);
    let list = await this.prisma.groceryList.findFirst({
      where: { householdId: hhId },
      orderBy: { createdAt: 'asc' },
      include: {
        entries: {
          include: {
            item: {
              include: {
                prices: { orderBy: { recordedAt: 'desc' }, take: 1 },
              },
            },
          },
          orderBy: [{ checked: 'asc' }, { id: 'asc' }],
        },
      },
    });

    if (!list) {
      list = await this.prisma.groceryList.create({
        data: { householdId: hhId, title: 'Main List' },
        include: {
          entries: {
            include: {
              item: { include: { prices: { orderBy: { recordedAt: 'desc' }, take: 1 } } },
            },
          },
        },
      });
    }

    return list;
  }

  @Post(':listId/add')
  async addEntry(
    @Req() req: any,
    @Param('listId') listId: string,
    @Body() dto: AddListEntryDto,
  ) {
    const list = await this.access.assertListAccess(req.user.sub, listId);
    if (!dto.itemId && !dto.customText?.trim()) {
      throw new BadRequestException('Either itemId or customText is required');
    }

    let unit = dto.unit ? normalizeUnit(dto.unit) : null;
    if (dto.itemId) {
      const item = await this.access.assertItemAccess(req.user.sub, dto.itemId);
      if (item.householdId !== list.householdId) {
        throw new BadRequestException('Item does not belong to this household');
      }
      unit = unit ?? normalizeUnit(item.defaultUnit);
    }

    return this.prisma.groceryEntry.create({
      data: {
        listId,
        itemId: dto.itemId || null,
        customText: dto.customText?.trim() || null,
        qty: dto.qty ?? 1,
        unit,
        source: dto.source || 'manual',
        neededBy: dto.neededBy ? new Date(dto.neededBy) : null,
      },
      include: { item: true },
    });
  }

  @Patch('entry/:id/check')
  async toggle(@Req() req: any, @Param('id') id: string, @Body() dto: ToggleEntryDto) {
    await this.access.assertEntryAccess(req.user.sub, id);
    return this.prisma.groceryEntry.update({
      where: { id },
      data: { checked: dto.checked },
      include: { item: true },
    });
  }

  @Delete('entry/:id')
  async deleteEntry(@Req() req: any, @Param('id') id: string) {
    await this.access.assertEntryAccess(req.user.sub, id);
    await this.prisma.groceryEntry.delete({ where: { id } });
    return { deleted: true };
  }

  @Post(':listId/clear-checked')
  async clearChecked(@Req() req: any, @Param('listId') listId: string) {
    await this.access.assertListAccess(req.user.sub, listId);
    const res = await this.prisma.groceryEntry.deleteMany({
      where: { listId, checked: true },
    });
    return { removed: res.count };
  }

  @Post(':listId/checkout-checked')
  async checkoutChecked(@Req() req: any, @Param('listId') listId: string) {
    const list = await this.access.assertListAccess(req.user.sub, listId);
    const checkedEntries = await this.prisma.groceryEntry.findMany({
      where: { listId, checked: true },
      include: { item: true },
    });

    let stockedLots = 0;
    for (const entry of checkedEntries) {
      let itemId = entry.itemId;
      if (!itemId && entry.customText) {
        const createdItem = await this.prisma.item.create({
          data: {
            householdId: list.householdId,
            name: entry.customText,
            defaultUnit: normalizeUnit(entry.unit ?? 'PIECE'),
            category: 'Pantry Misc',
            preferredAisle: 'Aisle 7 - General',
          },
        });
        itemId = createdItem.id;
      }
      if (itemId) {
        await this.prisma.inventoryLot.create({
          data: {
            itemId,
            qty: entry.qty ?? 1,
            unit: normalizeUnit(entry.unit ?? entry.item?.defaultUnit ?? 'PIECE'),
            notes: 'Added from grocery checkout',
            expiryAt: new Date(Date.now() + 14 * 86400000),
          },
        });
        stockedLots += 1;
      }
    }

    await this.prisma.groceryEntry.deleteMany({
      where: { listId, checked: true },
    });

    return { stockedLots, cleared: checkedEntries.length };
  }
}
