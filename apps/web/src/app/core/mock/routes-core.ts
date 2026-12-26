import {
  acceptInvitationInput, changeRoleInput, forgotPasswordInput, inviteInput, loginInput, registerInput, resetPasswordInput, updateFarmInput,
  type ActivityItem, type FarmSubscriptionPage, type Alert, type HistoryEntry, type Me, type TodaySummary, type TodayTask,
} from '@guettgui/contracts';
import { addDays, batchCalendar, closeLotOnSettingChange, diffDays, eggAge, isLocalDate, localDateOf, STARTER_EGG_SETTINGS } from '@guettgui/domain';
import { newId } from './db';
import { ApiProblem, notFound, versionCheck, type Ctx, type MockServer } from './server';

/** Validité d'une invitation (R-M-3) — côté API : variable INVITATION_TTL_HOURS. */
const INVITATION_TTL_HOURS = 72;
import { COUNTRIES, PAYMENTS_BY_COUNTRY, STARTER_FARM_EXTRA } from './reference';

export function normalizePhone(raw: string, country: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  const dial: Record<string, string> = { SN: '221', CI: '225', ML: '223', BF: '226', GN: '224', CM: '237', FR: '33' };
  const code = dial[country];
  if (!code) return null;
  return `+${code}${digits.replace(/^0/, '')}`;
}

export function me(ctx: Ctx): Me {
  const u = ctx.db.users.find((x) => x.id === ctx.userId)!;
  return { user: { id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, language: u.language }, farm: ctx.v.farm(), role: ctx.role, today: ctx.today, subscription: ctx.v.subscription() };
}

export function registerCore(s: MockServer): void {
  const r = s.router;

  r.public('GET', '/countries', () => COUNTRIES);

  r.public('POST', '/auth/login', (ctx) => {
    const input = ctx.parse(loginInput);
    const id = input.identifier.toLowerCase();
    const phone = normalizePhone(id, ctx.db.farm.countryCode);
    const u = ctx.db.users.find((x) => x.email?.toLowerCase() === id || (phone && x.phone === phone));
    const mem = u && ctx.db.memberships.find((m) => m.userId === u.id);
    if (!u || u.password !== input.password || !mem || mem.status !== 'ACTIVE') {
      throw new ApiProblem(401, 'UNAUTHENTICATED', 'Identifiant ou mot de passe incorrect');
    }
    mem.lastSeenAt = ctx.now;
    localStorage.setItem('gg.demo.refresh', u.id);
    return { accessToken: s.openSession(u.id) };
  });

  r.public('POST', '/auth/refresh', () => {
    const userId = localStorage.getItem('gg.demo.refresh');
    if (!userId || !s.db.memberships.some((m) => m.userId === userId && m.status === 'ACTIVE')) {
      throw new ApiProblem(401, 'UNAUTHENTICATED', 'Session expirée');
    }
    return { accessToken: s.openSession(userId) };
  });

  r.public('POST', '/auth/logout', (ctx) => {
    s.closeSession(ctx.req.headers['authorization']?.replace(/^Bearer /, '') ?? null);
    localStorage.removeItem('gg.demo.refresh');
    return null;
  });

  r.public('POST', '/auth/forgot-password', (ctx) => {
    ctx.parse(forgotPasswordInput);
    return { sent: true };
  });

  r.public('POST', '/auth/reset-password', (ctx) => {
    ctx.parse(resetPasswordInput);
    return { reset: true };
  });

  r.public('POST', '/auth/register', (ctx) => {
    const input = ctx.parse(registerInput);
    const country = COUNTRIES.find((c) => c.countryCode === input.countryCode) ?? COUNTRIES[0]!;
    // Le mode démo ne gère qu'un élevage : l'inscription repart d'un élevage vide.
    s.reset();
    const db = s.db;
    const now = ctx.now;
    const userId = newId();
    const isEmail = input.identifier.includes('@');
    db.users = [{ id: userId, fullName: input.fullName, email: isEmail ? input.identifier : null, phone: isEmail ? null : normalizePhone(input.identifier, country.countryCode), password: input.password, language: null }];
    const st = { createdAt: now, createdBy: userId, updatedAt: now, updatedBy: userId, version: 1 };
    db.farm = { id: newId(), ...st, name: input.farmName, countryCode: country.countryCode, currencyCode: country.currency.code, locale: country.locale, timezone: country.timezone, defaultLanguage: country.language, settings: { ...STARTER_EGG_SETTINGS, ...STARTER_FARM_EXTRA, femalesPerMaleTarget: 4, femalesPerMaleMax: 5, maleOriginPreference: 'BOTH', femaleOriginPreference: 'BOTH', traySize: 30 } };
    db.memberships = [{ id: newId(), ...st, userId, role: 'ADMIN', status: 'ACTIVE', lastSeenAt: now }];
    const keep = { channels: db.channels, brackets: db.brackets };
    for (const k of Object.keys(db) as Array<keyof typeof db>) {
      if (Array.isArray(db[k]) && !['users', 'memberships'].includes(k)) (db[k] as unknown[]) = [];
    }
    db.channels = keep.channels.map((c) => ({ ...c, ...st }));
    db.brackets = keep.brackets;
    db.paymentMethods = (PAYMENTS_BY_COUNTRY[country.countryCode] ?? PAYMENTS_BY_COUNTRY['SN']!).map(([code, label, requiresReference]) => ({ id: newId(), ...st, code, label, requiresReference, active: true }));
    db.seq = {};
    localStorage.setItem('gg.demo.refresh', userId);
    return { accessToken: s.openSession(userId) };
  });

  r.public('GET', '/invitations/:token', (ctx) => {
    const inv = ctx.db.invitations.find((i) => i.token === ctx.params['token']);
    if (!inv || inv.usedAt || inv.expiresAt < ctx.now) throw new ApiProblem(410, 'INVITATION_INVALID', 'Lien expiré ou déjà utilisé');
    return { farmName: ctx.db.farm.name, role: inv.role, invitedBy: ctx.v.actor(inv.createdBy).name };
  });

  r.public('POST', '/invitations/accept', (ctx) => {
    const input = ctx.parse(acceptInvitationInput);
    const inv = ctx.db.invitations.find((i) => i.token === input.token);
    if (!inv || inv.usedAt || inv.expiresAt < ctx.now) throw new ApiProblem(410, 'INVITATION_INVALID', 'Lien expiré ou déjà utilisé');
    const isEmail = input.identifier.includes('@');
    const userId = newId();
    ctx.db.users.push({ id: userId, fullName: input.fullName, email: isEmail ? input.identifier : null, phone: isEmail ? null : normalizePhone(input.identifier, ctx.db.farm.countryCode), password: input.password, language: null });
    const st = { createdAt: ctx.now, createdBy: userId, updatedAt: ctx.now, updatedBy: userId, version: 1 };
    ctx.db.memberships.push({ id: newId(), ...st, userId, role: inv.role, status: 'ACTIVE', lastSeenAt: ctx.now });
    inv.usedAt = ctx.now;
    inv.usedBy = userId;
    ctx.db.audit.push({ id: newId(), at: ctx.now, actorId: userId, entityType: 'Membership', entityId: userId, action: 'CREATE', summary: 'a rejoint l’élevage', reason: null, changes: [], route: null });
    localStorage.setItem('gg.demo.refresh', userId);
    return { accessToken: s.openSession(userId) };
  });

  r.get('/me', (ctx) => me(ctx));

  r.get('/farm', (ctx) => ctx.v.farm());
  r.patch('/farm', (ctx) => {
    ctx.admin();
    const input = ctx.parse(updateFarmInput);
    const f = ctx.db.farm;
    versionCheck(ctx, f);
    const changes: Array<{ field: string; before: unknown; after: unknown }> = [];
    if (input.currencyCode && input.currencyCode !== f.currencyCode) {
      if (ctx.v.farm().currencyLocked) throw new ApiProblem(409, 'CURRENCY_LOCKED', 'La devise ne peut plus changer après la première vente ou dépense');
      changes.push({ field: 'currencyCode', before: f.currencyCode, after: input.currencyCode });
      f.currencyCode = input.currencyCode;
    }
    if (input.name) { changes.push({ field: 'name', before: f.name, after: input.name }); f.name = input.name; }
    if (input.locale) f.locale = input.locale;
    if (input.timezone) f.timezone = input.timezone;
    if (input.settings) {
      if (input.settings.eggLotDays && input.settings.eggLotDays !== f.settings.eggLotDays) {
        // R-P-2b : les lots ouverts se terminent la veille du changement.
        const from = input.settingsEffectiveFrom ?? ctx.today;
        for (const lot of ctx.db.eggLots.filter((l) => l.endDate >= from)) {
          const closed = closeLotOnSettingChange(lot, from);
          lot.endDate = closed.endDate;
        }
      }
      for (const [k, val] of Object.entries(input.settings)) {
        const key = k as keyof typeof f.settings;
        if (val !== undefined && f.settings[key] !== val) {
          changes.push({ field: `settings.${k}`, before: f.settings[key], after: val });
          (f.settings as Record<string, unknown>)[key] = val;
        }
      }
    }
    ctx.touch(f);
    ctx.log('FarmSettings', f.id, 'a modifié les paramètres de l’élevage', '/parametres/elevage', 'UPDATE', null, changes);
    return ctx.v.farm();
  }, 'admin');

  r.get('/subscription', (ctx): FarmSubscriptionPage => ({
    subscription: ctx.v.subscription(),
    tariff: ctx.db.subscription ? { currency: ctx.v.farm().currency, baseMinor: 3000, perSeatMinor: 1000 } : null,
    durations: [{ months: 1, discountPercent: 0 }, { months: 12, discountPercent: 10 }],
    paymentInfo: '', contactPhone: null, payments: [],
  }));

  r.get('/members', (ctx) => ctx.db.memberships.map((m) => ctx.v.member(m)));
  r.patch('/members/:id', (ctx) => {
    const input = ctx.parse(changeRoleInput);
    const m = ctx.db.memberships.find((x) => x.id === ctx.params['id']) ?? notFound('Membre');
    const admins = ctx.db.memberships.filter((x) => x.role === 'ADMIN' && x.status === 'ACTIVE');
    if (m.role === 'ADMIN' && input.role !== 'ADMIN' && admins.length === 1) throw new ApiProblem(409, 'LAST_ADMIN', 'Il faut garder au moins un administrateur');
    const before = m.role;
    m.role = input.role;
    ctx.touch(m);
    ctx.log('Membership', m.id, `a changé le rôle de ${ctx.v.member(m).fullName}`, '/parametres/membres', 'UPDATE', null, [{ field: 'role', before, after: input.role }]);
    return ctx.v.member(m);
  }, 'admin');
  r.post('/members/:id/disable', (ctx) => {
    const m = ctx.db.memberships.find((x) => x.id === ctx.params['id']) ?? notFound('Membre');
    const admins = ctx.db.memberships.filter((x) => x.role === 'ADMIN' && x.status === 'ACTIVE');
    if (m.role === 'ADMIN' && admins.length === 1) throw new ApiProblem(409, 'LAST_ADMIN', 'Il faut garder au moins un administrateur');
    m.status = m.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    ctx.touch(m);
    ctx.log('Membership', m.id, `a ${m.status === 'ACTIVE' ? 'réactivé' : 'désactivé'} ${ctx.v.member(m).fullName}`, '/parametres/membres', 'UPDATE');
    return ctx.v.member(m);
  }, 'admin');

  r.get('/invitations', (ctx) => {
    ctx.admin();
    return ctx.db.invitations.map((i) => {
      const emailStatus = i.emailStatus ?? 'NOT_REQUESTED';
      const link = emailStatus === 'NOT_REQUESTED' || emailStatus === 'FAILED' ? `${location.origin}/invitation/${i.token}` : null;
      return { id: i.id, role: i.role, link, emailStatus, expiresAt: i.expiresAt, usedAt: i.usedAt, usedBy: i.usedBy ? ctx.v.actor(i.usedBy) : null, meta: ctx.v.meta(i) };
    });
  });
  r.post('/invitations', (ctx) => {
    const input = ctx.parse(inviteInput);
    const token = newId().replace(/-/g, '');
    const inv = { id: newId(), ...ctx.stamp(), token, role: input.role, emailStatus: 'NOT_REQUESTED' as const, expiresAt: new Date(Date.parse(ctx.now) + INVITATION_TTL_HOURS * 3_600_000).toISOString(), usedAt: null, usedBy: null };
    ctx.db.invitations.push(inv);
    ctx.log('Invitation', inv.id, 'a créé une invitation', '/parametres/membres');
    return { id: inv.id, role: inv.role, link: `${location.origin}/invitation/${token}`, emailStatus: inv.emailStatus, expiresAt: inv.expiresAt, usedAt: null, usedBy: null, meta: ctx.v.meta(inv) };
  }, 'admin');

  r.get('/payment-methods', (ctx) => ctx.db.paymentMethods.map((p) => ({ id: p.id, code: p.code, label: p.label, requiresReference: p.requiresReference, active: p.active })));
  r.get('/customer-channels', (ctx) => ctx.db.channels.map((c) => ({ id: c.id, code: c.code, label: c.label, active: c.active })));

  r.post('/demo/reset', () => { s.reset(); return { ok: true }; }, 'admin');

  r.get('/today', (ctx) => today(ctx, ctx.req.query.get('from')));
  // La démo n'a pas de service vocal : l'assistant garde la voix du navigateur.
  r.get('/assistant/voice', () => ({ listens: [], speaks: [] }));
  r.get('/alerts', (ctx) => alerts(ctx));
  r.post('/alerts/:id/done', (ctx) => setAlert(ctx, 'DONE'));
  r.post('/alerts/:id/snooze', (ctx) => setAlert(ctx, 'SNOOZED'));

  r.get('/activity', (ctx) => {
    const member = ctx.req.query.get('memberId');
    const items = ctx.db.audit
      .filter((a) => !member || a.actorId === member)
      .filter((a) => ctx.req.query.get('kind') !== 'alerts' || a.entityType === 'Alert')
      .filter((a) => ctx.role !== 'VIEWER' || !['Membership', 'Invitation', 'FarmSettings'].includes(a.entityType))
      .sort((a, b) => (a.at < b.at ? 1 : -1))
      .slice(0, ctx.req.query.has('page') ? undefined : Number(ctx.req.query.get('limit') ?? 50));
    return items.map<ActivityItem>((a) => ({ id: a.id, at: a.at, actor: ctx.v.actor(a.actorId), action: a.summary, entityType: a.entityType, entityId: a.entityId, route: a.route }));
  });

  r.get('/history/:type/:id', (ctx) => ctx.db.audit
    .filter((a) => a.entityType === ctx.params['type'] && a.entityId === ctx.params['id'])
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .map<HistoryEntry>((a) => ({ id: a.id, at: a.at, actor: ctx.v.actor(a.actorId), action: a.action, summary: a.summary, reason: a.reason, changes: a.changes })));
}

function setAlert(ctx: Ctx, status: 'DONE' | 'SNOOZED') {
  const id = ctx.params['id']!;
  const existing = ctx.db.alertStates.find((a) => a.id === id);
  const until = status === 'SNOOZED' ? addDays(ctx.today, 1) : null;
  if (existing) { existing.status = status; existing.until = until; } else ctx.db.alertStates.push({ id, status, until });
  ctx.log('Alert', id, status === 'DONE' ? 'a traité une alerte' : 'a reporté une alerte', '/alertes', 'ACTION');
  return { ok: true };
}

export function alerts(ctx: Ctx): Alert[] {
  const { db, v, today: t } = ctx;
  const s = db.farm.settings;
  const list: Alert[] = [];
  const push = (code: string, ref: string, severity: Alert['severity'], title: string, route: string) => {
    const id = `${code}:${ref}`;
    const st = db.alertStates.find((a) => a.id === id);
    if (st && (st.status !== 'SNOOZED' || (st.until && st.until > t))) return;
    list.push({ id, code, severity, title, route, createdAt: ctx.now, status: 'OPEN' });
  };
  const stock = v.inStock();
  const expiringTomorrow = stock.filter((c) => c.fertility === 'FERTILE_EXPECTED' && eggAge(c.date, t) === s.hatchingMaxAgeDays).reduce((a, c) => a + v.available(c), 0);
  if (expiringTomorrow > 0) push('EGGS_EXPIRING', t, 'WARNING', `${expiringTomorrow} œufs ne seront plus bons à couver demain`, '/couveuses');
  const expired = stock.filter((c) => c.fertility === 'FERTILE_EXPECTED' && eggAge(c.date, t) > s.hatchingMaxAgeDays).reduce((a, c) => a + v.available(c), 0);
  if (expired > 0) push('EGGS_EXPIRED', t, 'INFO', `${expired} œufs trop vieux pour couver : à vendre ou consommer`, '/oeufs');
  for (const p of db.breederPools.filter((x) => x.status === 'ACTIVE')) {
    const dto = v.breederPool(p);
    const breed = db.breeds.find((b) => b.id === p.breedId);
    if (dto.noMale) push('GROUP_NO_MALE', p.id, 'INFO', `Reproducteurs ${breed?.name ?? ''} sans coq : œufs non fecondés`, `/reproducteurs/${p.id}`);
  }

  for (const e of db.episodes.filter((x) => !x.endedOn)) {
    const dto = v.episode(e);
    if (dto.severe) push('HEALTH_SEVERE', e.id, 'CRITICAL', `Signes graves sur ${dto.target.label} : appeler un vétérinaire`, `/sante/episodes/${e.id}`);
  }
  for (const l of db.rearingLots.filter((x) => x.status === 'ACTIVE')) {
    if (v.rearingLot(l).healthAlert && !db.episodes.some((e) => e.targetRef === l.id && !e.endedOn)) push('MORTALITY', l.id, 'WARNING', `Mortalité élevée sur ${l.code}`, `/lots/${l.id}`);
  }
  return list;
}

export function tasks(ctx: Ctx): TodayTask[] {
  const { db, v, today: t } = ctx;
  const out: TodayTask[] = [];
  const activePools = (db as typeof db & { pools?: { id: string; status?: string }[] }).pools?.filter((p) => !p.status || p.status === 'ACTIVE') ?? [];
  const collectedPoolIds = new Set(db.collections.filter((c) => c.date === t).map((c) => c.poolId));
  const done = activePools.filter((p) => collectedPoolIds.has(p.id));
  out.push({ id: `LAYING:${t}`, kind: 'LAYING', label: 'Ponte', detail: `${done.length} / ${activePools.length} pools`, route: '/oeufs/ponte', status: done.length === activePools.length ? 'DONE' : 'TODO', time: null });
  for (const b of db.batches.filter((x) => x.status !== 'CLOSED' && x.status !== 'CANCELLED')) {
    const cal = batchCalendar(b.loadedOn, b.params);
    const k = v.batchCounts(b);
    const inc = db.incubators.find((i) => i.id === b.incubatorId)?.name ?? '';
    const candled = db.candlings.some((c) => c.batchId === b.id);
    if (!candled && cal.candlingOn <= t) out.push({ id: `CANDLING:${b.id}`, kind: 'CANDLING', label: `Mirage · ${inc}`, detail: `n° ${b.number}`, route: `/chargements/${b.id}/mirage`, status: cal.candlingOn < t ? 'LATE' : 'TODO', time: null });
    if (candled && k.hatched === 0 && cal.hatchStartOn <= t) out.push({ id: `HATCH:${b.id}`, kind: 'HATCH', label: `Éclosions · ${inc}`, detail: `n° ${b.number}`, route: `/chargements/${b.id}/eclosions`, status: 'TODO', time: null });
    if (k.ready > 0 && addDays(db.hatches.filter((h) => h.batchId === b.id).map((h) => h.date).sort()[0] ?? t, 1) <= t) out.push({ id: `TRANSFER:${b.id}`, kind: 'TRANSFER', label: `Sortir ${k.ready} poussins`, detail: inc, route: `/sorties/nouvelle?batch=${b.id}`, status: 'TODO', time: null });
    if (cal.closeOn <= t) out.push({ id: `CLOSE:${b.id}`, kind: 'CLOSE', label: `Clôturer n° ${b.number}`, detail: inc, route: `/chargements/${b.id}/cloture`, status: cal.closeOn < t ? 'LATE' : 'TODO', time: null });
  }
  for (const i of db.incubators) {
    const dto = v.incubator(i);
    const next = dto.turningToday.find((x) => !x.done);
    if (next) out.push({ id: `TURNING:${i.id}:${next.time}`, kind: 'TURNING', label: `Retourner · ${i.name}`, detail: null, route: '/couveuses', status: 'TODO', time: next.time });
  }
  for (const o of db.orders.filter((x) => ['RESERVED', 'CONFIRMED', 'PARTIALLY_DELIVERED'].includes(x.status) && x.wantedOn <= t)) {
    const c = db.customers.find((x) => x.id === o.customerId);
    out.push({ id: `DELIVERY:${o.id}`, kind: 'DELIVERY', label: `Livrer ${c?.name ?? ''}`.trim(), detail: o.code, route: `/ventes/commandes/${o.id}`, status: o.wantedOn < t ? 'LATE' : 'TODO', time: null });
  }
  for (const vac of db.vaccinations.filter((x) => !x.doneOn && x.dueOn <= t)) {
    const lot = db.rearingLots.find((l) => l.id === vac.lotId);
    out.push({ id: `VACCINATION:${vac.id}`, kind: 'VACCINATION', label: `Vacciner ${lot?.code ?? ''} · ${vac.vaccine}`, detail: null, route: '/sante', status: vac.dueOn < t ? 'LATE' : 'TODO', time: null });
  }
  for (const e of db.expenses.filter((x) => x.status === 'PENDING_CONFIRMATION')) {
    out.push({ id: `RECURRING_EXPENSE:${e.id}`, kind: 'RECURRING_EXPENSE', label: `Confirmer : ${e.description ?? 'dépense'}`, detail: null, route: '/argent', status: 'TODO', time: null });
  }
  return out;
}

export function today(ctx: Ctx, fromParam?: string | null): TodaySummary {
  const { db, v } = ctx;
  const all = tasks(ctx);
  const eggsInStock = v.inStock().reduce((a, c) => a + v.available(c), 0);
  const freePlaces = db.incubators.filter((i) => i.status === 'ACTIVE').reduce((a, i) => a + v.incubator(i).free, 0);
  // R-L-6 : seuls les lots en poussinière (BROODER) ou sans bâtiment sont des « poussins » à l'accueil.
  const chicks = db.rearingLots
    .filter((l) => l.status === 'ACTIVE')
    .filter((l) => { const h = db.housings.find((x) => x.id === l.housingId); return !l.housingId || h?.kind === 'BROODER'; })
    .reduce((a, l) => a + v.lotCounts(l).current, 0)
    + db.batches.reduce((a, b) => a + Math.max(0, v.batchCounts(b).ready), 0);
  const toCollect = db.orders.filter((o) => o.status !== 'CANCELLED').reduce((a, o) => a + v.order(o).restMinor, 0);
  const from = fromParam && isLocalDate(fromParam) && fromParam <= ctx.today ? fromParam : addDays(ctx.today, -1);
  const activity = db.audit.filter((a) => localDateOf(new Date(a.at), db.farm.timezone) >= from)
    .filter((a) => ctx.role !== 'VIEWER' || !['Membership', 'Invitation', 'FarmSettings'].includes(a.entityType)).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 6)
    .map<ActivityItem>((a) => ({ id: a.id, at: a.at, actor: v.actor(a.actorId), action: a.summary, entityType: a.entityType, entityId: a.entityId, route: a.route }));
  return {
    date: ctx.today,
    kpis: { eggsInStock, freePlaces, chicks, toCollectMinor: toCollect },
    urgent: alerts(ctx).filter((a) => a.severity !== 'INFO'),
    tasks: all.filter((x) => x.status !== 'DONE').sort((a, b) => (a.status === 'LATE' ? -1 : 0) - (b.status === 'LATE' ? -1 : 0)),
    doneCount: all.filter((x) => x.status === 'DONE').length + db.audit.filter((a) => a.at.slice(0, 10) === ctx.today && a.entityType === 'TurningCheck').length,
    activity,
  };
}

export const daysBetween = diffDays;
