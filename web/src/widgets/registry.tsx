import type { Widget, WidgetType } from '../lib/widgets';
import { go } from '../lib/router';
import { useData } from '../data';
import { Banner } from '../components/Banner';
import { Calendar } from '../components/Calendar';
import { Agenda } from '../components/Agenda';
import { WeekWeather } from '../components/WeekWeather';
import { GroceriesWidget, TasksWidget } from '../components/Lists';
import { AccountsWidget, CardsWidget, SpentWidget } from './Money';
import { CarWidget } from './Car';
import { PowerwallWidget } from './Powerwall';
import { useWall } from './context';

const setup = () => go('/setup');

function WeatherNow() {
  const { state: { settings } } = useData(), { wx } = useWall();
  return <Banner wx={wx} units={settings.units} hasPlace={!!settings.place} onSetup={setup} />;
}
function Week() {
  const { state: { settings } } = useData(), { wx, today } = useWall();
  return <WeekWeather wx={wx} today={today} hasPlace={!!settings.place} onSetup={setup} />;
}
function Month() {
  const w = useWall();
  return <Calendar view={w.view} today={w.today} selected={w.selected} counts={w.counts} onPick={w.pick} onNav={w.navMonth} onToday={() => w.pick(w.today)} />;
}
function ComingUp() {
  const { state } = useData(), w = useWall();
  return <Agenda today={w.today} jump={w.jump} onVisible={w.follow} days={w.wx?.days ?? {}} version={w.calKey} hasCalendar={state.accounts.length > 0 || state.demo} onSetup={setup} />;
}

/** How each kind of widget is drawn. Names, icons and sizes are in lib/widgets.ts. */
export const RENDER: Record<WidgetType, (p: { widget: Widget }) => JSX.Element> = {
  weather: WeatherNow, calendar: Month, agenda: ComingUp, week: Week, tasks: TasksWidget, groceries: GroceriesWidget,
  cards: CardsWidget, spent: SpentWidget, accounts: AccountsWidget, car: CarWidget, powerwall: PowerwallWidget,
};
