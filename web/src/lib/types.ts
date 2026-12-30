import type { Widget } from './widgets';

export type Tag = 'today' | 'week' | 'backlog';
export interface Person { id: string; name: string; role: 'adult' | 'child'; tone: number; avatar: string | null; email: string | null }
/** `from` is any date in a week (biweekly) or month (quarterly) that counts; for yearly it is the date itself, in any year. */
export interface Repeat { freq: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'; days: number[]; from?: string }
export interface Item { repeat?: Repeat | null; id: string; title: string; tag: Tag; done: boolean; doneAt: string | null; createdAt: string; pos?: number; assignees: string[] }
export interface Place { name: string; lat: number; lon: number }
export interface Settings { place: Place | null; units: 'f' | 'c'; /** null: the standard layout */ layout: Widget[] | null }
export interface CalendarRow { canAdd: boolean; id: string; accountId: string; name: string; color: string | null; personId: string | null; enabled: boolean }
export interface Account { id: string; email: string; canWrite: boolean }
export interface AppState {
  people: Person[]; tasks: Item[]; groceries: Item[]; calendars: CalendarRow[]; accounts: Account[];
  settings: Settings; google: { configured: boolean }; demo: boolean;
}
export interface Me { authenticated: boolean; kind: 'person' | 'display' | null; email?: string; name?: string; googleConfigured: boolean; demo: boolean }
export interface CalEvent { id: string; calendarId: string; personId: string | null; title: string; start: string; end: string; allDay: boolean; location?: string; eventId?: string; seriesId?: string }
export interface Device { id: string; name: string; created_at: string; last_seen: string | null }

export interface Amount { currency: string; value: number }
/** `duplicate`: the same account seems to be connected under another login too. */
export interface MoneyAccount { id: string; bankId: string; name: string; mask: string | null; type: string; balance: Amount | null; counted: boolean; duplicate: boolean }
/** pending: transactions are still on their way. login: the bank wants its sign-in again. */
export interface Bank { id: string; name: string; status: 'pending' | 'ok' | 'login' | 'error'; syncedAt: string | null }
export interface Money { configured: boolean; banks: Bank[]; accounts: MoneyAccount[]; cards: Amount[]; spent: Amount[]; spentReady: boolean; month: string; asOf: string | null }

/** `reportedAt`: when the car itself last said something new. `receivedAt`: when home last got in touch, which happens even while the car sleeps. */
export interface Car { id: string; name: string; battery: number | null; rangeKm: number | null; charging: string | null; state: string | null; pluggedIn: boolean | null; reportedAt: string | null; receivedAt: string }
export interface Cars { connected: boolean; cars: Car[] }

/** Watts as Tesla counts them: `batteryW` is positive when the battery is giving power, `gridW` when power is coming in. */
export interface HomeEnergy { battery: number; batteryW: number | null; solarW: number | null; homeW: number | null; gridW: number | null; receivedAt: string }
export interface Energy { connected: boolean; home: HomeEnergy | null }
