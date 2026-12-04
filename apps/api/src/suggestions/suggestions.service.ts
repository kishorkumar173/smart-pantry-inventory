import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeUnit } from '../common/enums';

export interface SuggestionItem {
  itemId: string;
  itemName: string;
  reason: 'lowstock' | 'expiry' | 'velocity';
  severity: 'high' | 'medium' | 'low';
  currentStock: number;
  minQty: number;
  suggestedQty: number;
  unit: string;
  daysLeft?: number | null;
  estimatedDaysToStockout?: number | null;
  message: string;
}

@Injectable()
export class SuggestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async computeForHousehold(householdId: string): Promise<{
    lowStock: SuggestionItem[];
    expiringSoon: SuggestionItem[];
    usageForecast: SuggestionItem[];
  }> {
    const items = await this.prisma.item.findMany({
      where: { householdId },
      include: { inventory: true },
    });

    const lowStock: SuggestionItem[] = [];
    const expiringSoon: SuggestionItem[] = [];
    const usageForecast: SuggestionItem[] = [];

    const now = Date.now();
    for (const it of items) {
      const currentStock = Number(
        it.inventory.reduce((acc, l) => acc + Math.max(0, l.qty - l.consumedQty), 0).toFixed(2),
      );
      const totalConsumed = it.inventory.reduce((acc, l) => acc + l.consumedQty, 0);

      // Estimate daily consumption rate across bought lots
      let dailyBurn = 0;
      if (totalConsumed > 0 && it.inventory.length > 0) {
        const earliest = Math.min(...it.inventory.map((l) => new Date(l.boughtAt).getTime()));
        const daysElapsed = Math.max(1, (now - earliest) / 86400000);
        dailyBurn = totalConsumed / daysElapsed;
      }

      const estimatedDaysToStockout =
        dailyBurn > 0.01 && currentStock > 0 ? Math.round(currentStock / dailyBurn) : null;

      if (currentStock < it.minQty) {
        const needed = Number(Math.max(1, it.minQty - currentStock).toFixed(2));
        lowStock.push({
          itemId: it.id,
          itemName: it.name,
          reason: 'lowstock',
          severity: currentStock === 0 ? 'high' : 'medium',
          currentStock,
          minQty: it.minQty,
          suggestedQty: needed,
          unit: it.defaultUnit,
          estimatedDaysToStockout,
          message:
            currentStock === 0
              ? `Out of stock — restock ${needed} ${it.defaultUnit}`
              : `Only ${currentStock} ${it.defaultUnit} left (min ${it.minQty})`,
        });
      }

      const activeLots = it.inventory.filter((l) => l.qty - l.consumedQty > 0 && l.expiryAt);
      for (const lot of activeLots) {
        const daysLeft = Math.ceil((new Date(lot.expiryAt!).getTime() - now) / 86400000);
        if (daysLeft <= 3) {
          expiringSoon.push({
            itemId: it.id,
            itemName: it.name,
            reason: 'expiry',
            severity: daysLeft < 0 ? 'high' : 'medium',
            currentStock: Number((lot.qty - lot.consumedQty).toFixed(2)),
            minQty: it.minQty,
            suggestedQty: 1,
            unit: lot.unit,
            daysLeft,
            message:
              daysLeft < 0
                ? `Expired ${Math.abs(daysLeft)}d ago (${(lot.qty - lot.consumedQty).toFixed(1)} ${lot.unit}) — inspect or discard`
                : `Expires in ${daysLeft}d — prioritize in a recipe or buy smaller pack next time`,
          });
        }
      }

      if (estimatedDaysToStockout !== null && estimatedDaysToStockout <= 5 && currentStock >= it.minQty) {
        usageForecast.push({
          itemId: it.id,
          itemName: it.name,
          reason: 'velocity',
          severity: 'low',
          currentStock,
          minQty: it.minQty,
          suggestedQty: Number(Math.max(1, it.minQty).toFixed(2)),
          unit: it.defaultUnit,
          estimatedDaysToStockout,
          message: `Predicted stockout in ~${estimatedDaysToStockout}d based on usage rate (${dailyBurn.toFixed(2)} ${it.defaultUnit}/day)`,
        });
      }
    }

    return { lowStock, expiringSoon, usageForecast };
  }

  async applyLowStockToList(householdId: string, listId?: string) {
    let targetListId = listId;
    if (!targetListId) {
      let list = await this.prisma.groceryList.findFirst({
        where: { householdId },
        orderBy: { createdAt: 'asc' },
      });
      if (!list) {
        list = await this.prisma.groceryList.create({
          data: { householdId, title: 'Main List' },
        });
      }
      targetListId = list.id;
    }

    const { lowStock } = await this.computeForHousehold(householdId);
    const existingEntries = await this.prisma.groceryEntry.findMany({
      where: { listId: targetListId, checked: false },
    });
    const existingItemIds = new Set(existingEntries.map((e) => e.itemId).filter(Boolean));

    let addedCount = 0;
    for (const s of lowStock) {
      if (existingItemIds.has(s.itemId)) continue;
      await this.prisma.groceryEntry.create({
        data: {
          listId: targetListId,
          itemId: s.itemId,
          qty: s.suggestedQty,
          unit: normalizeUnit(s.unit),
          source: 'lowstock',
        },
      });
      addedCount += 1;
    }

    return { listId: targetListId, addedCount, totalLowStock: lowStock.length };
  }
}
