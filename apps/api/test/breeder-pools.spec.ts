import { expect, it } from 'vitest';
import type { Breed, BreederPool } from '@guettgui/contracts';
import { addDays, newFarm } from './client';

it('crée un groupe vide avec la race puis ajoute les reproducteurs dans ce même groupe', async () => {
  const { c, today } = await newFarm();
  const breed = await c.ok<Breed>('POST', '/breeds', {
    name: 'Race de test',
    params: { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 },
  });

  const byBreed = (pools: BreederPool[]) => pools.filter((pool) => pool.breedId === breed.id);
  const groups = byBreed(await c.ok<BreederPool[]>('GET', '/breeder-pools'));
  expect(groups).toHaveLength(1);
  const pool = groups[0]!;
  expect(pool).toMatchObject({ males: 0, females: 0, status: 'ACTIVE' });

  const hatchedOn = addDays(today, -20);
  const updated = await c.ok<BreederPool>('POST', `/breeder-pools/${pool.id}/add`, {
    date: today, type: 'PURCHASE', males: 1, females: 1, hatchedOn,
  });
  expect(updated).toMatchObject({ id: pool.id, males: 1, females: 1 });
  expect(updated.events).toHaveLength(2);
  expect(updated.events.every((event) => event.hatchedOn === hatchedOn)).toBe(true);
  expect(byBreed(await c.ok<BreederPool[]>('GET', '/breeder-pools'))).toHaveLength(1);

  const male = updated.events.find((event) => event.sex === 'MALE')!;
  const endpoint = `/breeder-pools/${pool.id}/events/${male.id}`;
  const correction = { quantity: 2, date: today, sex: 'MALE', reason: 'Recomptage' };
  const corrected = await c.ok<BreederPool>('PATCH', endpoint, correction);
  expect(corrected).toMatchObject({ males: 2, females: 1 });
  expect(corrected.events.find((event) => event.id === male.id)).toMatchObject({ quantity: 2, reason: 'Recomptage' });

  await c.ok('POST', `/breeder-pools/${pool.id}/exits`, { date: today, type: 'SALE', sex: 'MALE', quantity: 2 });
  expect((await c.patch(endpoint, { ...correction, quantity: 1 })).status).toBe(409);
  const after = await c.ok<BreederPool>('GET', `/breeder-pools/${pool.id}`);
  expect(after.males).toBe(0);
  expect(after.events.find((event) => event.id === male.id)?.quantity).toBe(2);
});
