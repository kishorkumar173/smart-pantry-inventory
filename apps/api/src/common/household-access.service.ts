import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HouseholdAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertMember(userId: string, householdId: string) {
    const membership = await this.prisma.householdMember.findFirst({
      where: { userId, householdId },
    });
    if (!membership) {
      throw new ForbiddenException('You do not have access to this household');
    }
    return membership;
  }

  async resolveHouseholdId(userId: string, requestedId?: string): Promise<string> {
    if (requestedId) {
      await this.assertMember(userId, requestedId);
      return requestedId;
    }
    const first = await this.prisma.householdMember.findFirst({
      where: { userId },
      orderBy: { id: 'asc' },
    });
    if (!first) {
      throw new NotFoundException('No household found for user');
    }
    return first.householdId;
  }

  async assertItemAccess(userId: string, itemId: string) {
    const item = await this.prisma.item.findUnique({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Item not found');
    await this.assertMember(userId, item.householdId);
    return item;
  }

  async assertLotAccess(userId: string, lotId: string) {
    const lot = await this.prisma.inventoryLot.findUnique({
      where: { id: lotId },
      include: { item: true },
    });
    if (!lot) throw new NotFoundException('Inventory lot not found');
    await this.assertMember(userId, lot.item.householdId);
    return lot;
  }

  async assertListAccess(userId: string, listId: string) {
    const list = await this.prisma.groceryList.findUnique({ where: { id: listId } });
    if (!list) throw new NotFoundException('Grocery list not found');
    await this.assertMember(userId, list.householdId);
    return list;
  }

  async assertEntryAccess(userId: string, entryId: string) {
    const entry = await this.prisma.groceryEntry.findUnique({
      where: { id: entryId },
      include: { list: true },
    });
    if (!entry) throw new NotFoundException('Grocery entry not found');
    await this.assertMember(userId, entry.list.householdId);
    return entry;
  }
}
