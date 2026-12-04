import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { JwtGuard } from '../common/jwt.guard';

class RegisterDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  householdName?: string;
}

class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  password!: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email,
        password: passwordHash,
        name: dto.name?.trim() || email.split('@')[0],
      },
    });

    const household = await this.prisma.household.create({
      data: {
        name: dto.householdName?.trim() || `${user.name}'s Pantry`,
        members: {
          create: { userId: user.id, role: 'OWNER' },
        },
        lists: {
          create: { title: 'Main List' },
        },
      },
    });

    const token = await this.signToken(user.id, user.email);
    return {
      accessToken: token,
      user: { id: user.id, email: user.email, name: user.name },
      defaultHouseholdId: household.id,
    };
  }

  @Post('login')
  async login(@Body() dto: LoginDto) {
    const email = dto.email?.trim().toLowerCase();
    if (!email || !dto.password) {
      throw new BadRequestException('Email and password are required');
    }
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { households: true },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await bcrypt.compare(dto.password, user.password);
    if (!ok) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const token = await this.signToken(user.id, user.email);
    return {
      accessToken: token,
      user: { id: user.id, email: user.email, name: user.name },
      defaultHouseholdId: user.households[0]?.householdId ?? null,
    };
  }

  @Get('me')
  @UseGuards(JwtGuard)
  async me(@Req() req: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: req.user.sub },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        households: {
          include: {
            household: {
              include: {
                members: {
                  include: {
                    user: { select: { id: true, email: true, name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    return user;
  }

  private signToken(userId: string, email: string) {
    return this.jwtService.signAsync(
      { sub: userId, email },
      { secret: process.env.JWT_SECRET || 'smart-pantry-dev-secret', expiresIn: '7d' },
    );
  }
}
