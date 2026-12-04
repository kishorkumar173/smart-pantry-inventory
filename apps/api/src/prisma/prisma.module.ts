import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { HouseholdAccessService } from '../common/household-access.service';

@Global()
@Module({
  providers: [PrismaService, HouseholdAccessService],
  exports: [PrismaService, HouseholdAccessService],
})
export class PrismaModule {}
