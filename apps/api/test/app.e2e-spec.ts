import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Smart Grocery API (e2e)', () => {
  let app: INestApplication;
  let token = '';
  let householdId = '';
  let itemId = '';
  let lotId = '';
  let listId = '';
  let entryId = '';
  let recipeId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health returns ok', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('POST /auth/register & POST /auth/login work with JWT', async () => {
    const uniqueEmail = `test_${Date.now()}@pantry.local`;
    const reg = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: uniqueEmail, password: 'Password123!', name: 'Tester' })
      .expect(201);

    expect(reg.body.accessToken).toBeDefined();
    householdId = reg.body.defaultHouseholdId;

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: uniqueEmail, password: 'Password123!' })
      .expect(201);

    token = login.body.accessToken;
    expect(token).toBeTruthy();
  });

  it('Inventory CRUD: create item, add lot, consume stock, and inspect overview', async () => {
    const itemRes = await request(app.getHttpServer())
      .post('/inventory/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        householdId,
        name: 'Oat Milk',
        defaultUnit: 'L',
        minQty: 2,
        category: 'Dairy & Eggs',
        preferredAisle: 'Aisle 1 - Dairy',
      })
      .expect(201);
    itemId = itemRes.body.id;

    const lotRes = await request(app.getHttpServer())
      .post('/inventory/lots')
      .set('Authorization', `Bearer ${token}`)
      .send({
        itemId,
        qty: 1,
        unit: 'L',
        expiryAt: new Date(Date.now() + 2 * 86400000).toISOString(),
      })
      .expect(201);
    lotId = lotRes.body.id;

    const consumeRes = await request(app.getHttpServer())
      .post('/inventory/consume')
      .set('Authorization', `Bearer ${token}`)
      .send({ lotId, qty: 0.4 })
      .expect(201);
    expect(consumeRes.body.remainingQty).toBeCloseTo(0.6, 1);

    const overview = await request(app.getHttpServer())
      .get(`/inventory/overview?householdId=${householdId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(overview.body.length).toBeGreaterThan(0);
  });

  it('Suggestions & Grocery List: compute low-stock, add entry, toggle check, and checkout', async () => {
    const sugg = await request(app.getHttpServer())
      .get(`/suggestions?householdId=${householdId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(sugg.body.lowStock.length).toBeGreaterThan(0);
    expect(sugg.body.expiringSoon.length).toBeGreaterThan(0);

    const listRes = await request(app.getHttpServer())
      .get(`/list/current?householdId=${householdId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    listId = listRes.body.id;

    const addRes = await request(app.getHttpServer())
      .post(`/list/${listId}/add`)
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId, qty: 2, unit: 'L', source: 'manual' })
      .expect(201);
    entryId = addRes.body.id;

    await request(app.getHttpServer())
      .patch(`/list/entry/${entryId}/check`)
      .set('Authorization', `Bearer ${token}`)
      .send({ checked: true })
      .expect(200);

    const checkout = await request(app.getHttpServer())
      .post(`/list/${listId}/checkout-checked`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    expect(checkout.body.stockedLots).toBe(1);
  });

  it('Recipes, Prices, Receipt Import & Digest notifications work end-to-end', async () => {
    const recipe = await request(app.getHttpServer())
      .post('/recipes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        householdId,
        title: 'Oat Smoothie',
        servings: 2,
        stepsMd: 'Blend oat milk and banana.',
        ingredients: [{ name: 'Banana', qty: 2, unit: 'PIECE' }],
      })
      .expect(201);
    recipeId = recipe.body.id;

    const addRecipe = await request(app.getHttpServer())
      .post(`/recipes/${recipeId}/add-to-list`)
      .set('Authorization', `Bearer ${token}`)
      .send({ listId })
      .expect(201);
    expect(addRecipe.body.addedCount).toBe(1);

    await request(app.getHttpServer())
      .post('/prices')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId, price: 110, store: 'BigBasket' })
      .expect(201);

    const priceHist = await request(app.getHttpServer())
      .get(`/prices/item/${itemId}/history`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(priceHist.body.latestPrice).toBe(110);

    const receipt = await request(app.getHttpServer())
      .post('/import/receipt')
      .set('Authorization', `Bearer ${token}`)
      .field('householdId', householdId)
      .field('store', 'DMart')
      .field('rawText', 'Amul Milk 1L 64.00\nTomato 1kg 32.00')
      .expect(201);
    expect(receipt.body.imported).toBe(2);

    const digest = await request(app.getHttpServer())
      .post('/notifications/run-digest')
      .set('Authorization', `Bearer ${token}`)
      .send({ householdId })
      .expect(201);
    expect(digest.body.notification).toBeDefined();
  });
});
