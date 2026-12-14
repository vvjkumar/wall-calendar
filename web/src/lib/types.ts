export type Tag = 'today' | 'week' | 'backlog';
export interface Task { id: string; title: string; tag: Tag; done: boolean; created: number }
export interface Grocery { id: string; name: string; done: boolean; created: number }
export interface Place { name: string; lat: number; lon: number }
export interface Settings { place?: Place; units: 'f' | 'c'; calendarIds: string[] }
export interface AppState {
  tasks: Task[]; groceries: Grocery[]; settings: Settings; demo: boolean;
  google: { configured: boolean; connected: boolean; email?: string };
}
export interface CalEvent { id: string; calendarId: string; title: string; start: string; end: string; allDay: boolean; location?: string }
export interface CalendarInfo { id: string; name: string; primary: boolean; color?: string }
