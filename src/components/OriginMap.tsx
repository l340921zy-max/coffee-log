import { useEffect, useRef, useState } from 'react';
import { Coffee, MapPin, Package, X } from 'lucide-react';
import { countryCodeOf, loadAmap, normalizeCountryName, type DistrictFeature } from '../lib/amap';
import { listBeans, listBrews } from '../lib/db';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import type { Bean, BrewRecord } from '../types';

interface Props {
  refreshKey?: number;
}

interface CountryGroup {
  name: string;
  code: string;
  beans: Bean[];
  brews: BrewRecord[];
}

interface SelectedCountry {
  name: string;
  code: string;
}

interface ContainerPixel {
  x: number;
  y: number;
}

interface DistrictLayer {
  setStyles: (styles: Record<string, unknown>) => void;
  getDistrictByContainerPos: (pixel: unknown) => DistrictFeature | null;
}

interface MapInstance {
  destroy: () => void;
  on: (event: string, handler: (event: { pixel: ContainerPixel }) => void) => void;
}

const MAP_OVERVIEW_SCALE = 1 / 3;

function buildCountryGroups(beans: Bean[], brews: BrewRecord[]): CountryGroup[] {
  const groups: CountryGroup[] = [];
  for (const bean of beans) {
    const name = bean.country.trim();
    if (!name || name === '未填写' || name === '其他') continue;
    const code = countryCodeOf(name);
    let group = groups.find((item) => (code && item.code === code) || normalizeCountryName(item.name) === normalizeCountryName(name));
    if (!group) {
      group = { name, code, beans: [], brews: [] };
      groups.push(group);
    }
    if (!group.code) group.code = code;
    group.beans.push(bean);
  }
  for (const group of groups) {
    const beanIds = new Set(group.beans.map((bean) => bean.id));
    const beanNames = new Set(group.beans.map((bean) => bean.name));
    group.brews = brews.filter((brew) => (
      (brew.beanId ? beanIds.has(brew.beanId) : Boolean(brew.beanName?.value && beanNames.has(brew.beanName.value)))
    )).reverse();
  }
  return groups.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

function groupForFeature(groups: CountryGroup[], feature: DistrictFeature): CountryGroup | undefined {
  const officialName = normalizeCountryName(feature.NAME_CHN ?? '');
  const group = groups.find((item) => (
    (feature.SOC && item.code === feature.SOC) || (officialName && normalizeCountryName(item.name) === officialName)
  ));
  if (group && !group.code && feature.SOC) group.code = feature.SOC;
  return group;
}

function districtStyles(groups: CountryGroup[], selectedCode: string): Record<string, unknown> {
  return {
    'stroke-width': 0.8,
    'nation-stroke': 'rgba(80, 142, 151, 0.35)',
    'coastline-stroke': 'rgba(80, 142, 151, 0.35)',
    fill: (feature: DistrictFeature) => {
      const group = groupForFeature(groups, feature);
      if (group) return feature.SOC === selectedCode ? 'rgba(45, 212, 191, 0.98)' : 'rgba(20, 184, 166, 0.76)';
      if (feature.SOC && feature.SOC === selectedCode) return 'rgba(68, 99, 110, 0.9)';
      return 'rgba(14, 38, 48, 0.88)';
    },
  };
}

function brewMeta(brew: BrewRecord): string {
  return [
    brew.method?.value,
    brew.doseG ? `${brew.doseG.value}g 粉` : '',
    brew.waterG ? `${brew.waterG.value}ml 水` : '',
    brew.tempC ? `${brew.tempC.value}℃` : '',
    brew.brewTime ? `时长 ${brew.brewTime.value}` : '',
  ].filter(Boolean).join(' · ');
}

export default function OriginMap({ refreshKey = 0 }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<DistrictLayer | null>(null);
  const groupsRef = useRef<CountryGroup[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<SelectedCountry | null>(null);
  const [groups, setGroups] = useState<CountryGroup[]>([]);

  useEffect(() => {
    let cancelled = false;
    let mapInstance: MapInstance | null = null;
    setLoading(true);
    setError('');
    setSelected(null);

    void Promise.all([listBeans(), listBrews()]).then(async ([beanItems, brewItems]) => {
      if (cancelled) return;
      const countryGroups = buildCountryGroups(beanItems, brewItems);
      groupsRef.current = countryGroups;
      setGroups(countryGroups);
      try {
        const AMap = (await loadAmap()) as {
          Map: new (target: HTMLDivElement, options: Record<string, unknown>) => MapInstance;
          DistrictLayer: {
            World: new (options: Record<string, unknown>) => DistrictLayer;
          };
        };
        if (cancelled || !containerRef.current) return;
        const layer = new AMap.DistrictLayer.World({
          zIndex: 10,
          zooms: [2, 15],
          styles: districtStyles(countryGroups, ''),
        });
        layerRef.current = layer;
        mapInstance = new AMap.Map(containerRef.current, {
          zoom: 2,
          zooms: [2, 8],
          center: [20, 20],
          mapStyle: 'amap://styles/darkblue',
          viewMode: '2D',
          resizeEnable: true,
          isHotspot: false,
          defaultCursor: 'pointer',
          layers: [layer],
        });
        mapInstance.on('click', (event) => {
          event.pixel.x /= MAP_OVERVIEW_SCALE;
          event.pixel.y /= MAP_OVERVIEW_SCALE;
          const feature = layer.getDistrictByContainerPos(event.pixel);
          if (!feature) return;
          const group = groupForFeature(countryGroups, feature);
          const name = group?.name ?? feature.NAME_CHN;
          if (!name) return;
          setSelected({ name, code: feature.SOC ?? group?.code ?? '' });
        });
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }).catch((cause) => {
      if (cancelled) return;
      setError(cause instanceof Error ? cause.message : String(cause));
      setLoading(false);
    });

    return () => {
      cancelled = true;
      mapInstance?.destroy();
      layerRef.current = null;
    };
  }, [refreshKey]);

  useEffect(() => {
    layerRef.current?.setStyles(districtStyles(groupsRef.current, selected?.code ?? ''));
  }, [selected]);

  const selectedGroup = selected ? groups.find((group) => group.name === selected.name) : undefined;
  const selectedBeans = selectedGroup?.beans ?? [];
  const selectedBrews = selectedGroup?.brews ?? [];
  const beanCount = groups.reduce((total, group) => total + group.beans.length, 0);
  const brewCount = groups.reduce((total, group) => total + group.brews.length, 0);

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl bg-[#071b26] text-white shadow-sm">
        <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
          <div>
            <p className="text-xs text-white/55">我的咖啡产区</p>
            <p className="mt-1 text-sm font-medium">已点亮 {groups.length} 个国家</p>
          </div>
          <div className="text-right text-xs leading-5 text-white/65">
            <p>{beanCount} 包豆子</p>
            <p>{brewCount} 条冲煮</p>
          </div>
        </div>
        <div className="relative mx-3 mb-3 h-80 overflow-hidden rounded-xl bg-[#0a202b]">
          <div
            ref={containerRef}
            data-testid="origin-map"
            className="absolute left-0 top-0 origin-top-left"
            style={{ width: `${100 / MAP_OVERVIEW_SCALE}%`, height: `${100 / MAP_OVERVIEW_SCALE}%`, transform: `scale(${MAP_OVERVIEW_SCALE})` }}
            aria-label="世界产区地图，点击国家查看豆子和冲煮记录"
          />
          {loading && <p role="status" className="absolute inset-0 flex items-center justify-center bg-[#0a202b]/80 text-sm text-white/70">正在加载世界产区…</p>}
          <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3 rounded-full bg-[#071b26]/85 px-3 py-1.5 text-[11px] text-white/70 backdrop-blur">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-teal-400" />有豆子档案</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#203e49]" />未记录</span>
          </div>
        </div>
        <p className="px-4 pb-4 text-xs leading-5 text-white/50">双指缩放、拖动地图，点击国家查看档案。小国也可以使用下方按钮选择。</p>
      </div>

      {error && <p role="status" className="rounded-xl bg-accent px-4 py-3 text-sm leading-6 text-accent-foreground">地图未加载：{error}。仍可通过下方国家按钮查询记录。</p>}

      {!loading && groups.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="已点亮国家">
          {groups.map((group) => (
            <button
              type="button"
              key={group.name}
              aria-pressed={selected?.name === group.name}
              onClick={() => setSelected({ name: group.name, code: group.code })}
              className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs ring-1 transition-colors ${selected?.name === group.name ? 'bg-teal-700 text-white ring-teal-700' : 'bg-card text-foreground ring-foreground/10 hover:bg-muted'}`}
            >
              <MapPin className="size-3.5" />{group.name}<span className="opacity-60">{group.beans.length}</span>
            </button>
          ))}
        </div>
      )}

      {!loading && groups.length === 0 && !error && (
        <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">填写豆子的国家后，对应区域就会点亮。</p>
      )}

      {selected && (
        <Card aria-live="polite" className="border-teal-900/10 ring-teal-900/10">
          <CardContent className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-medium">{selected.name}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{selectedBeans.length} 包豆子 · {selectedBrews.length} 条冲煮</p>
              </div>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => setSelected(null)} aria-label="关闭国家记录"><X /></Button>
            </div>

            <section>
              <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Package className="size-3.5" />豆子档案</h4>
              {selectedBeans.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">这个国家还没有豆子档案。</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {selectedBeans.map((bean) => (
                    <li key={bean.id} className="rounded-lg bg-muted/60 px-3 py-2.5">
                      <p className="text-sm font-medium">{bean.name}</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{[bean.region, bean.estate, bean.process].filter(Boolean).join(' · ') || '未填写细分产区'}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Coffee className="size-3.5" />冲煮记录</h4>
              {selectedBrews.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">还没有冲煮记录。</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {selectedBrews.map((brew) => (
                    <li key={brew.id} className="rounded-lg border px-3 py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <p className="min-w-0 truncate text-sm font-medium">{selectedBeans.find((bean) => bean.id === brew.beanId)?.name ?? brew.beanName?.value ?? '未指定豆子'}</p>
                        <time className="shrink-0 text-xs text-muted-foreground">{brew.createdAt.slice(0, 10)}</time>
                      </div>
                      {brew.rawText && <p className="mt-2 text-sm leading-6">{brew.rawText}</p>}
                      {brewMeta(brew) && <p className="mt-1 text-xs leading-5 text-muted-foreground">{brewMeta(brew)}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
