import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: 'aarav@pantry.local' } });
  if (existing) {
    console.log('Seed data already exists, skipping.');
    return;
  }

  const passwordHash = await bcrypt.hash('Password123!', 10);

  const aarav = await prisma.user.create({
    data: {
      email: 'aarav@pantry.local',
      name: 'Aarav Sharma',
      password: passwordHash,
    },
  });

  const meera = await prisma.user.create({
    data: {
      email: 'meera@pantry.local',
      name: 'Meera Sharma',
      password: passwordHash,
    },
  });

  const household = await prisma.household.create({
    data: {
      name: 'Sharma Family Pantry',
      members: {
        create: [
          { userId: aarav.id, role: 'OWNER' },
          { userId: meera.id, role: 'MEMBER' },
        ],
      },
    },
  });

  const list = await prisma.groceryList.create({
    data: {
      householdId: household.id,
      title: 'Main List',
    },
  });

  // Create catalog items
  const milk = await prisma.item.create({
    data: {
      householdId: household.id,
      name: 'Amul Taaza Toned Milk',
      barcode: '8901262010016',
      defaultUnit: 'L',
      minQty: 2,
      category: 'Dairy & Eggs',
      preferredAisle: 'Aisle 1 - Dairy',
      preferredStore: 'BigBasket',
    },
  });

  const tomatoes = await prisma.item.create({
    data: {
      householdId: household.id,
      name: 'Fresh Tomatoes',
      defaultUnit: 'KG',
      minQty: 1.5,
      category: 'Produce',
      preferredAisle: 'Aisle 2 - Fresh Produce',
      preferredStore: 'Local Mandi',
    },
  });

  const atta = await prisma.item.create({
    data: {
      householdId: household.id,
      name: 'Aashirvaad Shudh Chakki Atta',
      barcode: '8901725123456',
      defaultUnit: 'KG',
      minQty: 2,
      category: 'Grains & Staples',
      preferredAisle: 'Aisle 3 - Staples & Flour',
      preferredStore: 'DMart',
    },
  });

  const paneer = await prisma.item.create({
    data: {
      householdId: household.id,
      name: 'Mother Dairy Malai Paneer',
      defaultUnit: 'G',
      minQty: 200,
      category: 'Dairy & Eggs',
      preferredAisle: 'Aisle 1 - Dairy',
      preferredStore: 'Zepto',
    },
  });

  const bread = await prisma.item.create({
    data: {
      householdId: household.id,
      name: 'Britannia Whole Wheat Bread',
      barcode: '8901063141117',
      defaultUnit: 'PACK',
      minQty: 1,
      category: 'Snacks & Bakery',
      preferredAisle: 'Aisle 4 - Bakery & Snacks',
      preferredStore: 'Zepto',
    },
  });

  const oil = await prisma.item.create({
    data: {
      householdId: household.id,
      name: 'Fortune Sunlite Refined Oil',
      barcode: '8901396311119',
      defaultUnit: 'L',
      minQty: 1,
      category: 'Oils & Condiments',
      preferredAisle: 'Aisle 6 - Oils & Spices',
      preferredStore: 'DMart',
    },
  });

  const tea = await prisma.item.create({
    data: {
      householdId: household.id,
      name: 'Brooke Bond Red Label Tea',
      barcode: '8901030654321',
      defaultUnit: 'G',
      minQty: 150,
      category: 'Beverages',
      preferredAisle: 'Aisle 5 - Beverages',
      preferredStore: 'BigBasket',
    },
  });

  // Create inventory lots with diverse expiry heat states
  await prisma.inventoryLot.createMany({
    data: [
      { itemId: milk.id, qty: 1, unit: 'L', consumedQty: 0.5, boughtAt: daysFromNow(-2), expiryAt: daysFromNow(1), notes: 'Zepto morning delivery' },
      { itemId: tomatoes.id, qty: 1, unit: 'KG', consumedQty: 0.4, boughtAt: daysFromNow(-3), expiryAt: daysFromNow(2), notes: 'Local Mandi' },
      { itemId: atta.id, qty: 5, unit: 'KG', consumedQty: 1.5, boughtAt: daysFromNow(-12), expiryAt: daysFromNow(60), notes: 'DMart bulk bag' },
      { itemId: paneer.id, qty: 200, unit: 'G', consumedQty: 200, boughtAt: daysFromNow(-4), expiryAt: daysFromNow(-1), notes: 'Finished yesterday' },
      { itemId: bread.id, qty: 1, unit: 'PACK', consumedQty: 0.2, boughtAt: daysFromNow(-3), expiryAt: daysFromNow(-1), notes: 'Check for freshness' },
      { itemId: oil.id, qty: 2, unit: 'L', consumedQty: 0.5, boughtAt: daysFromNow(-20), expiryAt: daysFromNow(120), notes: 'DMart' },
      { itemId: tea.id, qty: 250, unit: 'G', consumedQty: 180, boughtAt: daysFromNow(-25), expiryAt: daysFromNow(180), notes: 'Low stock soon' },
    ],
  });

  // Price history for trend analytics
  await prisma.priceHistory.createMany({
    data: [
      { itemId: milk.id, store: 'DMart', price: 60, recordedAt: daysFromNow(-30) },
      { itemId: milk.id, store: 'BigBasket', price: 62, recordedAt: daysFromNow(-18) },
      { itemId: milk.id, store: 'Zepto', price: 64, recordedAt: daysFromNow(-7) },
      { itemId: milk.id, store: 'BigBasket', price: 64, recordedAt: daysFromNow(-2) },

      { itemId: tomatoes.id, store: 'Local Mandi', price: 40, recordedAt: daysFromNow(-21) },
      { itemId: tomatoes.id, store: 'BigBasket', price: 38, recordedAt: daysFromNow(-10) },
      { itemId: tomatoes.id, store: 'Local Mandi', price: 32, recordedAt: daysFromNow(-3) },

      { itemId: atta.id, store: 'BigBasket', price: 279, recordedAt: daysFromNow(-45) },
      { itemId: atta.id, store: 'DMart', price: 255, recordedAt: daysFromNow(-25) },
      { itemId: atta.id, store: 'DMart', price: 265, recordedAt: daysFromNow(-12) },

      { itemId: oil.id, store: 'DMart', price: 142, recordedAt: daysFromNow(-20) },
      { itemId: tea.id, store: 'BigBasket', price: 140, recordedAt: daysFromNow(-25) },
    ],
  });

  // Grocery list entries
  await prisma.groceryEntry.createMany({
    data: [
      { listId: list.id, itemId: milk.id, qty: 2, unit: 'L', source: 'lowstock', checked: false },
      { listId: list.id, itemId: paneer.id, qty: 400, unit: 'G', source: 'lowstock', checked: false },
      { listId: list.id, itemId: tomatoes.id, qty: 1, unit: 'KG', source: 'manual', checked: true },
      { listId: list.id, customText: 'Fresh Coriander Bunch', qty: 1, unit: 'PACK', source: 'manual', checked: false },
    ],
  });

  // Recipes
  await prisma.recipe.create({
    data: {
      householdId: household.id,
      title: 'Paneer Butter Masala & Roti',
      servings: 4,
      stepsMd: '1. Sauté onions & tomatoes.\n2. Blend into smooth puree with spices.\n3. Simmer paneer cubes and serve hot with whole-wheat rotis.',
      ingredients: {
        create: [
          { itemId: paneer.id, name: 'Mother Dairy Malai Paneer', qty: 400, unit: 'G' },
          { itemId: tomatoes.id, name: 'Fresh Tomatoes', qty: 1, unit: 'KG' },
          { itemId: atta.id, name: 'Aashirvaad Shudh Chakki Atta', qty: 1, unit: 'KG' },
          { name: 'Kasuri Methi', qty: 1, unit: 'TBSP' },
        ],
      },
    },
  });

  await prisma.recipe.create({
    data: {
      householdId: household.id,
      title: 'Masala Chai & Toast Breakfast',
      servings: 2,
      stepsMd: '1. Boil water with crushed ginger & tea leaves.\n2. Add milk and simmer.\n3. Serve alongside toasted whole wheat bread.',
      ingredients: {
        create: [
          { itemId: milk.id, name: 'Amul Taaza Toned Milk', qty: 1, unit: 'L' },
          { itemId: tea.id, name: 'Brooke Bond Red Label Tea', qty: 50, unit: 'G' },
          { itemId: bread.id, name: 'Britannia Whole Wheat Bread', qty: 1, unit: 'PACK' },
        ],
      },
    },
  });

  await prisma.notification.createMany({
    data: [
      {
        householdId: household.id,
        kind: 'expiry',
        title: 'Milk & Bread need attention',
        message: 'Amul Taaza Toned Milk expires in 1 day, and Britannia Whole Wheat Bread is past its best-by date.',
      },
      {
        householdId: household.id,
        kind: 'lowstock',
        title: 'Low stock detected (3 items)',
        message: 'Milk, Paneer, and Red Label Tea are below their minimum pantry thresholds.',
      },
    ],
  });

  console.log('Seeded Smart Grocery Pantry demo data successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
