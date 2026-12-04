import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { JwtGuard } from '../common/jwt.guard';
import { HouseholdAccessService } from '../common/household-access.service';
import { normalizeUnit } from '../common/enums';
import { PrismaService } from '../prisma/prisma.service';

class RecipeIngredientDto {
  @IsOptional()
  @IsString()
  itemId?: string;

  @IsString()
  name!: string;

  @IsNumber()
  @Min(0.01)
  qty!: number;

  @IsString()
  unit!: string;
}

class CreateRecipeDto {
  @IsOptional()
  @IsString()
  householdId?: string;

  @IsString()
  title!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  servings?: number;

  @IsOptional()
  @IsString()
  stepsMd?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecipeIngredientDto)
  ingredients!: RecipeIngredientDto[];
}

@Controller('recipes')
@UseGuards(JwtGuard)
export class RecipesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: HouseholdAccessService,
  ) {}

  @Get()
  async list(@Req() req: any, @Query('householdId') householdId?: string) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, householdId);
    return this.prisma.recipe.findMany({
      where: { householdId: hhId },
      include: { ingredients: { include: { item: { include: { inventory: true } } } } },
      orderBy: { id: 'desc' },
    });
  }

  @Post()
  async create(@Req() req: any, @Body() dto: CreateRecipeDto) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, dto.householdId);
    return this.prisma.recipe.create({
      data: {
        householdId: hhId,
        title: dto.title.trim(),
        servings: dto.servings ?? 2,
        stepsMd: (dto.stepsMd ?? '').trim(),
        ingredients: {
          create: dto.ingredients.map((ing) => ({
            itemId: ing.itemId || null,
            name: ing.name.trim(),
            qty: ing.qty,
            unit: normalizeUnit(ing.unit),
          })),
        },
      },
      include: { ingredients: { include: { item: { include: { inventory: true } } } } },
    });
  }

  @Delete(':id')
  async remove(@Req() req: any, @Param('id') id: string) {
    const recipe = await this.prisma.recipe.findUnique({ where: { id } });
    if (!recipe) throw new NotFoundException('Recipe not found');
    await this.access.assertMember(req.user.sub, recipe.householdId);
    await this.prisma.recipe.delete({ where: { id } });
    return { deleted: true };
  }

  @Post(':id/add-to-list')
  async addMissingToList(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body?: { listId?: string; includeInStock?: boolean },
  ) {
    const recipe = await this.prisma.recipe.findUnique({
      where: { id },
      include: {
        ingredients: {
          include: {
            item: { include: { inventory: true } },
          },
        },
      },
    });
    if (!recipe) throw new NotFoundException('Recipe not found');
    await this.access.assertMember(req.user.sub, recipe.householdId);

    let listId = body?.listId;
    if (listId) {
      await this.access.assertListAccess(req.user.sub, listId);
    } else {
      let list = await this.prisma.groceryList.findFirst({
        where: { householdId: recipe.householdId },
        orderBy: { createdAt: 'asc' },
      });
      if (!list) {
        list = await this.prisma.groceryList.create({
          data: { householdId: recipe.householdId, title: 'Main List' },
        });
      }
      listId = list.id;
    }

    const added: any[] = [];
    const skippedInStock: string[] = [];

    for (const ing of recipe.ingredients) {
      const available = ing.item
        ? ing.item.inventory.reduce((acc, l) => acc + Math.max(0, l.qty - l.consumedQty), 0)
        : 0;
      const needed = body?.includeInStock ? ing.qty : Math.max(0, ing.qty - available);

      if (needed <= 0) {
        skippedInStock.push(ing.name);
        continue;
      }

      const entry = await this.prisma.groceryEntry.create({
        data: {
          listId,
          itemId: ing.itemId || null,
          customText: ing.itemId ? null : ing.name,
          qty: Number(needed.toFixed(2)),
          unit: normalizeUnit(ing.unit),
          source: 'recipe',
        },
      });
      added.push(entry);
    }

    return {
      recipeTitle: recipe.title,
      listId,
      addedCount: added.length,
      skippedInStock,
    };
  }
}
