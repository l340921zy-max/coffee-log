import { useEffect, useState } from 'react';
import { Coffee, Database, History, Package, ArrowLeft } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import BeanForm from './components/BeanForm';
import BeanShelf from './components/BeanShelf';
import BeanDetail from './components/BeanDetail';
import BrewRecorder from './components/BrewRecorder';
import DataControls from './components/DataControls';
import HistoryList from './components/HistoryList';
import { Button } from './components/ui/button';
import { migrateStockModel } from './lib/db';

type Tab = 'beans' | 'brew' | 'history' | 'data';
type BeanView = { kind: 'shelf' } | { kind: 'add' } | { kind: 'detail'; id: string };
type Route = { tab: Tab; beanView: BeanView };

const TABS: Array<{ id: Tab; label: string; icon: LucideIcon }> = [
  { id: 'beans', label: '豆仓', icon: Package },
  { id: 'brew', label: '饮一杯', icon: Coffee },
  { id: 'history', label: '历史', icon: History },
  { id: 'data', label: '数据', icon: Database },
];

const DEFAULT_ROUTE: Route = { tab: 'beans', beanView: { kind: 'shelf' } };

function readRoute(): Route {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'beans' && parts[1] === 'new') return { tab: 'beans', beanView: { kind: 'add' } };
  if (parts[0] === 'beans' && parts[1]) {
    try {
      return { tab: 'beans', beanView: { kind: 'detail', id: decodeURIComponent(parts[1]) } };
    } catch {
      return DEFAULT_ROUTE;
    }
  }
  if (parts[0] === 'brew' || parts[0] === 'history' || parts[0] === 'data') {
    return { tab: parts[0], beanView: { kind: 'shelf' } };
  }
  return DEFAULT_ROUTE;
}

function routeHash(route: Route): string {
  if (route.beanView.kind === 'add') return '#/beans/new';
  if (route.beanView.kind === 'detail') return `#/beans/${encodeURIComponent(route.beanView.id)}`;
  return `#/${route.tab}`;
}

export default function App() {
  const [route, setRoute] = useState<Route>(readRoute);
  const [presetBeanId, setPresetBeanId] = useState<string | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);
  const bump = () => setRefreshKey((value) => value + 1);
  const { tab, beanView } = route;

  useEffect(() => {
    window.history.replaceState({ ...window.history.state, coffeeLogDepth: 0 }, '', routeHash(readRoute()));
    const syncRoute = () => setRoute(readRoute());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    void migrateStockModel();
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  function navigate(next: Route, replace = false) {
    const depth = Number(window.history.state?.coffeeLogDepth ?? 0);
    const state = { ...window.history.state, coffeeLogDepth: replace ? depth : depth + 1 };
    window.history[replace ? 'replaceState' : 'pushState'](state, '', routeHash(next));
    setRoute(next);
  }

  function goBack(fallback: Route) {
    if (Number(window.history.state?.coffeeLogDepth ?? 0) > 0) window.history.back();
    else navigate(fallback, true);
  }

  function openDetail(id: string) {
    navigate({ tab: 'beans', beanView: { kind: 'detail', id } });
  }

  function recordForBean(id: string) {
    setPresetBeanId(id);
    navigate({ tab: 'brew', beanView: { kind: 'shelf' } });
  }

  function switchTab(next: Tab) {
    if (next === tab) return;
    if (next !== 'brew') setPresetBeanId(undefined);
    navigate({ tab: next, beanView: { kind: 'shelf' } });
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-5 sm:px-6 sm:pt-8">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Coffee className="size-5" /></div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">快饮</h1>
              <p className="text-xs text-muted-foreground">快点记录，慢慢喝咖啡</p>
            </div>
          </div>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] text-secondary-foreground">数据保存在本机</span>
        </header>

        <div className="mt-6 sm:mt-8">
          {tab === 'beans' && beanView.kind === 'shelf' && (
            <BeanShelf refreshKey={refreshKey} onAdd={() => navigate({ tab: 'beans', beanView: { kind: 'add' } })} onOpen={openDetail} />
          )}
          {tab === 'beans' && beanView.kind === 'add' && (
            <div className="space-y-4">
              <Button type="button" variant="ghost" className="-ml-2" onClick={() => goBack(DEFAULT_ROUTE)}><ArrowLeft /> 返回豆仓</Button>
              <BeanForm onCancel={() => goBack(DEFAULT_ROUTE)} onSaved={() => {
                bump();
                navigate(DEFAULT_ROUTE, true);
              }} />
            </div>
          )}
          {tab === 'beans' && beanView.kind === 'detail' && (
            <div className="space-y-4">
              <Button type="button" variant="ghost" className="-ml-2" onClick={() => goBack(DEFAULT_ROUTE)}><ArrowLeft /> 返回豆仓</Button>
              <BeanDetail beanId={beanView.id} onRecord={recordForBean} onDelete={() => {
                bump();
                navigate(DEFAULT_ROUTE, true);
              }} refreshKey={refreshKey} onChanged={bump} />
            </div>
          )}
          {tab === 'brew' && <BrewRecorder presetBeanId={presetBeanId} onSaved={bump} />}
          {tab === 'history' && <HistoryList refreshKey={refreshKey} onChanged={bump} />}
          {tab === 'data' && <DataControls onChanged={bump} refreshKey={refreshKey} />}
        </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur" aria-label="主导航">
        <div className="mx-auto grid max-w-xl grid-cols-4 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-xs transition-colors ${active ? 'bg-accent font-medium text-primary' : 'text-muted-foreground hover:bg-muted'}`}
                onClick={() => switchTab(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="size-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </main>
  );
}
