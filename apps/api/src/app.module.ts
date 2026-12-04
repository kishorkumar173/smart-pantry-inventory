import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth/auth.controller';
import { HouseholdsController } from './households/households.controller';
import { ImportController } from './import/import.controller';
import { InventoryController } from './inventory/inventory.controller';
import { DigestService } from './jobs/digest.service';
import { ListController } from './list/list.controller';
import { NotificationsController } from './notifications/notifications.controller';
import { PricesController } from './prices/prices.controller';
import { PrismaModule } from './prisma/prisma.module';
import { RecipesController } from './recipes/recipes.controller';
import { SuggestionsController } from './suggestions/suggestions.controller';
import { SuggestionsService } from './suggestions/suggestions.service';

@Controller('health')
class HealthController {
  @Get()
  check() {
    return { status: 'ok', service: 'api', timestamp: new Date().toISOString() };
  }
}

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET || 'smart-pantry-dev-secret',
      signOptions: { expiresIn: '7d' },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 180,
      },
    ]),
  ],
  controllers: [
    HealthController,
    AuthController,
    HouseholdsController,
    InventoryController,
    ListController,
    RecipesController,
    SuggestionsController,
    PricesController,
    ImportController,
    NotificationsController,
  ],
  providers: [
    SuggestionsService,
    DigestService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
