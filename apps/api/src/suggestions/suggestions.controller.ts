import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../common/jwt.guard';
import { HouseholdAccessService } from '../common/household-access.service';
import { SuggestionsService } from './suggestions.service';

@Controller('suggestions')
@UseGuards(JwtGuard)
export class SuggestionsController {
  constructor(
    private readonly suggestions: SuggestionsService,
    private readonly access: HouseholdAccessService,
  ) {}

  @Get()
  async getSuggestions(@Req() req: any, @Query('householdId') householdId?: string) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, householdId);
    return this.suggestions.computeForHousehold(hhId);
  }

  @Post('apply')
  async applySuggestions(
    @Req() req: any,
    @Body() body?: { householdId?: string; listId?: string },
  ) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, body?.householdId);
    if (body?.listId) {
      await this.access.assertListAccess(req.user.sub, body.listId);
    }
    return this.suggestions.applyLowStockToList(hhId, body?.listId);
  }
}
