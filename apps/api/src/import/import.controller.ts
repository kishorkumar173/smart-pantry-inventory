import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtGuard } from '../common/jwt.guard';
import { HouseholdAccessService } from '../common/household-access.service';
import { normalizeUnit } from '../common/enums';
import { PrismaService } from '../prisma/prisma.service';

interface ParsedLineItem {
  name: string;
  qty: number;
  unit: string;
  price: number;
  category?: string;
  preferredAisle?: string;
}

const LOCAL_BARCODE_FALLBACK: Record<
  string,
  { name: string; unit: string; defaultQty: number; category: string; preferredAisle: string }
> = {
  '8901262010016': {
    name: 'Amul Taaza Toned Milk',
    unit: 'L',
    defaultQty: 1,
    category: 'Dairy & Eggs',
    preferredAisle: 'Aisle 1 - Dairy',
  },
  '8901058851234': {
    name: 'Maggi 2-Minute Noodles',
    unit: 'PACK',
    defaultQty: 1,
    category: 'Snacks & Bakery',
    preferredAisle: 'Aisle 4 - Bakery & Snacks',
  },
  '8901719110016': {
    name: 'Parle-G Gold Biscuits',
    unit: 'PACK',
    defaultQty: 1,
    category: 'Snacks & Bakery',
    preferredAisle: 'Aisle 4 - Bakery & Snacks',
  },
  '8901725123456': {
    name: 'Aashirvaad Shudh Chakki Atta',
    unit: 'KG',
    defaultQty: 5,
    category: 'Grains & Staples',
    preferredAisle: 'Aisle 3 - Staples & Flour',
  },
};

function fallbackParseReceiptText(text?: string): ParsedLineItem[] {
  if (!text || !text.trim()) {
    return [
      { name: 'Amul Taaza Toned Milk', qty: 1, unit: 'L', price: 64, category: 'Dairy & Eggs', preferredAisle: 'Aisle 1 - Dairy' },
      { name: 'Fresh Tomatoes', qty: 1, unit: 'KG', price: 32, category: 'Produce', preferredAisle: 'Aisle 2 - Fresh Produce' },
      { name: 'Parle-G Gold Biscuits', qty: 1, unit: 'PACK', price: 10, category: 'Snacks & Bakery', preferredAisle: 'Aisle 4 - Bakery & Snacks' },
    ];
  }

  const out: ParsedLineItem[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /\b(total|subtotal|gst|tax|cash|upi)\b/i.test(line)) continue;
    const priceMatch = line.match(/(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d{1,2})?)\s*$/i);
    if (!priceMatch) continue;
    const price = Number(priceMatch[1]);
    const head = line.slice(0, priceMatch.index).trim();
    const qtyMatch = head.match(/(\d+(?:\.\d+)?)\s*(kg|g|gram|l|ltr|ml|pack|pkt|piece|pc)\b/i);
    const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
    const unit = qtyMatch ? normalizeUnit(qtyMatch[2]) : 'PIECE';
    const name = qtyMatch
      ? (head.slice(0, qtyMatch.index) + ' ' + head.slice((qtyMatch.index ?? 0) + qtyMatch[0].length)).trim()
      : head;
    if (name && price > 0) {
      out.push({ name: name.replace(/\s+/g, ' '), qty, unit, price });
    }
  }
  return out;
}

@Controller('import')
@UseGuards(JwtGuard)
export class ImportController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: HouseholdAccessService,
  ) {}

  @Post('receipt')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const ok =
          !file ||
          /^(image\/(png|jpeg|jpg|webp)|text\/(plain|csv)|application\/octet-stream)$/i.test(
            file.mimetype,
          );
        cb(ok ? null : new BadRequestException('Unsupported receipt file type'), ok);
      },
    }),
  )
  async importReceipt(
    @Req() req: any,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: { householdId?: string; store?: string; rawText?: string },
  ) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, dto?.householdId);
    const ingestUrl = process.env.INGEST_URL || 'http://localhost:8000';

    let parsedItems: ParsedLineItem[] = [];
    let engine = 'local-fallback';

    try {
      if (dto?.rawText?.trim() && !file) {
        const resp = await fetch(`${ingestUrl}/ocr/parse-text`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: dto.rawText }),
          signal: AbortSignal.timeout(4000),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { items: ParsedLineItem[]; engine?: string };
          parsedItems = data.items || [];
          engine = data.engine || 'ingest-text';
        }
      } else {
        const form = new FormData();
        if (file) {
          const blob = new Blob([new Uint8Array(file.buffer)], {
            type: file.mimetype || 'application/octet-stream',
          });
          form.append('file', blob, file.originalname || 'receipt.png');
        }
        if (dto?.rawText) {
          form.append('raw_text', dto.rawText);
        }
        const resp = await fetch(`${ingestUrl}/ocr/receipt`, {
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(4000),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { items: ParsedLineItem[]; engine?: string };
          parsedItems = data.items || [];
          engine = data.engine || 'ingest-ocr';
        }
      }
    } catch {
      parsedItems = fallbackParseReceiptText(dto?.rawText);
    }

    if (!parsedItems.length) {
      parsedItems = fallbackParseReceiptText(dto?.rawText);
    }

    const store = dto?.store?.trim() || 'Receipt Import';
    const created: any[] = [];

    for (const row of parsedItems) {
      const unit = normalizeUnit(row.unit);
      let item = await this.prisma.item.findFirst({
        where: { householdId: hhId, name: row.name },
      });
      if (!item) {
        item = await this.prisma.item.create({
          data: {
            householdId: hhId,
            name: row.name,
            defaultUnit: unit,
            category: row.category || 'Pantry Misc',
            preferredAisle: row.preferredAisle || 'Aisle 7 - General',
            preferredStore: store,
          },
        });
      }

      const lot = await this.prisma.inventoryLot.create({
        data: {
          itemId: item.id,
          qty: row.qty || 1,
          unit,
          notes: `Imported from ${store}`,
          expiryAt: new Date(Date.now() + 14 * 86400000),
        },
      });

      if (row.price && row.price > 0) {
        await this.prisma.priceHistory.create({
          data: {
            itemId: item.id,
            store,
            price: row.price,
            currency: 'INR',
          },
        });
      }

      created.push({
        itemId: item.id,
        lotId: lot.id,
        name: item.name,
        qty: row.qty,
        unit,
        price: row.price,
      });
    }

    return {
      imported: created.length,
      engine,
      store,
      items: created,
    };
  }

  @Get('barcode/:code')
  async lookupBarcode(
    @Req() req: any,
    @Param('code') code: string,
    @Query('householdId') householdId?: string,
  ) {
    const hhId = await this.access.resolveHouseholdId(req.user.sub, householdId);
    const existingItem = await this.prisma.item.findFirst({
      where: { householdId: hhId, barcode: code },
    });

    if (existingItem) {
      return {
        foundInHousehold: true,
        existingItemId: existingItem.id,
        barcode: code,
        name: existingItem.name,
        unit: existingItem.defaultUnit,
        defaultQty: 1,
        category: existingItem.category,
        preferredAisle: existingItem.preferredAisle,
        source: 'household-catalog',
      };
    }

    const ingestUrl = process.env.INGEST_URL || 'http://localhost:8000';
    try {
      const resp = await fetch(`${ingestUrl}/barcode/${encodeURIComponent(code)}`, {
        signal: AbortSignal.timeout(3500),
      });
      if (resp.ok) {
        const data = (await resp.json()) as Record<string, any>;
        return { foundInHousehold: false, ...data };
      }
    } catch {
      // Fall through to local fallback
    }

    const local = LOCAL_BARCODE_FALLBACK[code];
    if (local) {
      return { foundInHousehold: false, barcode: code, source: 'api-fallback', ...local };
    }

    return {
      foundInHousehold: false,
      barcode: code,
      source: 'unknown',
      name: `Scanned Item (${code})`,
      unit: 'PIECE',
      defaultQty: 1,
      category: 'Pantry Misc',
      preferredAisle: 'Aisle 7 - General',
    };
  }
}
