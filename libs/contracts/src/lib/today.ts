import type { ActorRef } from './common';

export type TaskKind =
  | 'LAYING'
  | 'CANDLING'
  | 'TURNING'
  | 'HATCH'
  | 'TRANSFER'
  | 'CLOSE'
  | 'DELIVERY'
  | 'VACCINATION'
  | 'RECURRING_EXPENSE'
  | 'FILL_INCUBATOR';

export interface TodayTask {
  id: string;
  kind: TaskKind;
  label: string;
  detail: string | null;
  route: string;
  status: 'TODO' | 'DONE' | 'LATE';
  time: string | null;
}

export interface Alert {
  id: string;
  code: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  route: string;
  createdAt: string;
  status: 'OPEN' | 'DONE' | 'SNOOZED' | 'DISMISSED';
}

export interface ActivityItem {
  id: string;
  at: string;
  actor: ActorRef;
  action: string;
  entityType: string;
  entityId: string;
  route: string | null;
}

export interface TodaySummary {
  date: string;
  kpis: { eggsInStock: number; freePlaces: number; chicks: number; toCollectMinor: number };
  urgent: Alert[];
  tasks: TodayTask[];
  doneCount: number;
  activity: ActivityItem[];
}

export interface HistoryEntry {
  id: string;
  at: string;
  actor: ActorRef;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'ACTION';
  summary: string;
  reason: string | null;
  changes: Array<{ field: string; before: unknown; after: unknown }>;
}
