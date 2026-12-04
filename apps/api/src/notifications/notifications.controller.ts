import { Body, Controller, Get, NotFoundException, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../common/jwt.guard';
import { HouseholdAccessService } from '../common/household-access.service';
import { DigestService } from '../jobs/digest.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('notifications')
@UseGuards(JwtGuard)
export class NotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: HouseholdAccessService,
    private readonly digest: DigestService,
  ) {}

  @Get()
  async list(@Req() req: any, @Query('householdId') householdId?: string) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, householdId);
    const items = await this.prisma.notification.findMany({
      where: { householdId: hhId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
    return {
      schedulerMode: this.digest.mode,
      notifications: items,
    };
  }

  @Patch(':id/read')
  async markRead(@Req() req: any, @Param('id') id: string) {
    const note = await this.prisma.notification.findUnique({ where: { id } });
    if (!note) throw new NotFoundException('Notification not found');
    await this.access.assertMember(req.user.sub, note.householdId);
    return this.prisma.notification.update({
      where: { id },
      data: { read: true },
    });
  }

  @Post('run-digest')
  async runDigest(@Req() req: any, @Body() body?: { householdId?: string }) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, body?.householdId);
    return this.digest.triggerDigest(hhId);
  }
}
