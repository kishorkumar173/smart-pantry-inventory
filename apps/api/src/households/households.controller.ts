import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { JwtGuard } from '../common/jwt.guard';
import { HouseholdAccessService } from '../common/household-access.service';
import { PrismaService } from '../prisma/prisma.service';

class CreateHouseholdDto {
  @IsString()
  @MinLength(2)
  name!: string;
}

class InviteDto {
  @IsEmail()
  email!: string;
}

@Controller('households')
@UseGuards(JwtGuard)
export class HouseholdsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: HouseholdAccessService,
  ) {}

  @Get()
  async listMyHouseholds(@Req() req: any) {
    const memberships = await this.prisma.householdMember.findMany({
      where: { userId: req.user.sub },
      include: {
        household: {
          include: {
            members: {
              include: { user: { select: { id: true, email: true, name: true } } },
            },
            lists: { select: { id: true, title: true } },
          },
        },
      },
    });
    return memberships.map((m) => ({
      role: m.role,
      ...m.household,
    }));
  }

  @Post()
  async create(@Req() req: any, @Body() dto: CreateHouseholdDto) {
    return this.prisma.household.create({
      data: {
        name: dto.name.trim(),
        members: { create: { userId: req.user.sub, role: 'OWNER' } },
        lists: { create: { title: 'Main List' } },
      },
      include: {
        members: { include: { user: { select: { id: true, email: true, name: true } } } },
        lists: true,
      },
    });
  }

  @Post(':id/invite')
  async invite(@Req() req: any, @Param('id') id: string, @Body() dto: InviteDto) {
    await this.access.assertMember(req.user.sub, id);
    const email = dto.email.trim().toLowerCase();
    const targetUser = await this.prisma.user.findUnique({ where: { email } });
    if (!targetUser) {
      throw new NotFoundException(
        `No registered user with email ${email}. Ask them to sign up first, then invite again.`,
      );
    }

    const existing = await this.prisma.householdMember.findFirst({
      where: { householdId: id, userId: targetUser.id },
    });
    if (existing) {
      throw new BadRequestException('User is already a member of this household');
    }

    const member = await this.prisma.householdMember.create({
      data: {
        householdId: id,
        userId: targetUser.id,
        role: 'MEMBER',
      },
      include: {
        user: { select: { id: true, email: true, name: true } },
      },
    });
    return member;
  }

  @Delete(':id/members/:memberId')
  async removeMember(
    @Req() req: any,
    @Param('id') id: string,
    @Param('memberId') memberId: string,
  ) {
    const actor = await this.access.assertMember(req.user.sub, id);
    if (actor.role !== 'OWNER') {
      throw new ForbiddenException('Only household owners can remove members');
    }
    const target = await this.prisma.householdMember.findUnique({ where: { id: memberId } });
    if (!target || target.householdId !== id) {
      throw new NotFoundException('Member not found');
    }
    if (target.userId === req.user.sub) {
      throw new BadRequestException('Cannot remove yourself as owner');
    }
    await this.prisma.householdMember.delete({ where: { id: memberId } });
    return { removed: true };
  }
}
