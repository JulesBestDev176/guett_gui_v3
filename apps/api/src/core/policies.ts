import { AbilityBuilder, createMongoAbility, type MongoAbility } from '@casl/ability';
import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@guettgui/contracts';
import { Context } from './context';
import { forbidden } from './errors';

/** Matrice de docs/fonctionnel/07-roles-et-permissions.md : CASL côté API = source de vérité. */
export type Action = 'manage' | 'read' | 'create' | 'update' | 'cancel' | 'force';
export type Subject =
  | 'all' | 'Farm' | 'Membership' | 'AuditLog' | 'Referential' | 'Breeding' | 'Eggs' | 'Hatchery' | 'ForceCapacity'
  | 'Flock' | 'Health' | 'Sales' | 'Money' | 'Report' | 'DemoData' | 'Alert' | 'Market' | 'Account' | 'Platform';
export type AppAbility = MongoAbility<[Action, Subject]>;

const BUSINESS: Subject[] = ['Referential', 'Breeding', 'Eggs', 'Hatchery', 'Flock', 'Health', 'Sales', 'Money', 'Alert', 'Market'];

export function abilityFor(role: Role): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);
  if (role === 'ADMIN') {
    can('manage', 'all');
  } else if (role === 'MANAGER') {
    can('read', 'all');
    can('manage', BUSINESS);
  } else {
    can('read', 'all');
  }
  return build();
}

export const IS_PUBLIC = 'gg:public';
export const POLICY = 'gg:policy';
export const ALLOW_INACTIVE = 'gg:allow-inactive';

/** Route accessible sans session (connexion, inscription, invitation). */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Toute route non publique déclare l'action et le sujet qu'elle exige (C-A-3). */
export const CheckPolicies = (action: Action, subject: Subject) => SetMetadata(POLICY, { action, subject });
/** Écriture permise même quand l'abonnement est terminé (ex. retirer un collaborateur pour payer moins de places). */
export const AllowWhenInactive = () => SetMetadata(ALLOW_INACTIVE, true);

@Injectable()
export class PoliciesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    const policy = this.reflector.getAllAndOverride<{ action: Action; subject: Subject } | undefined>(POLICY, targets);
    // Une route sans politique est refusée : on ne laisse rien ouvert par oubli.
    if (!policy) forbidden('Route sans politique d’accès');
    // La plateforme n'est pas un droit d'élevage : même un ADMIN (« all ») en est exclu.
    if (policy.subject === 'Platform') return Context.get().platformAdmin === true || forbidden('Réservé à l’administrateur de la plateforme');
    // Le compte de la personne elle-même (acheteur, session) : toute session suffit, avec ou sans élevage.
    if (policy.subject === 'Account') return true;
    if (Context.get().marketOnly && policy.subject !== 'Market') forbidden('Connectez-vous à l’application pour gérer votre élevage');
    const role = Context.get().role;
    if (!role || !abilityFor(role).can(policy.action, policy.subject)) forbidden();
    return true;
  }
}
