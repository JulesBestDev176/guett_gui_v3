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
});
