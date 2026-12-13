import type { TankStats } from '../types/aquarium';

interface Props {
  stats: TankStats;
  onTopUp: () => void;
  onRinse: () => void;
}

const fmt = (value: number, places = 2) =>
  value.toLocaleString('tr-TR', { minimumFractionDigits: places, maximumFractionDigits: places });

const action = 'rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-stone-100 hover:bg-white/10 motion-safe:transition-colors disabled:opacity-40 focus-visible:outline-cyan-200';

export function EcosystemReadings({ stats, onTopUp, onRinse }: Props) {
  const w = stats.readings;
  const measures = [
    ['Oksijen', fmt(w.oxygen), w.oxygen < 4.5],
    ['CO₂', fmt(w.co2), false],
    ['pH', fmt(w.ph), false],
    ['Toplam amonyak', fmt(w.tan, 3), false],
    ['Nitrit', fmt(w.nitrite, 3), w.nitrite > 0.18],
    ['Nitrat', fmt(w.nitrate), w.nitrate > 8],
    ['Serbest NH₃', fmt(w.freeAmmonia, 4), w.freeAmmonia > 0.025],
    ['Tuzluluk', fmt(w.salinity, 1) + ' ‰', w.salinity > 36.5],
    ['Su hacmi', fmt(w.liters, 1) + ' L', false],
  ] as const;
  return (
    <section aria-label="Su analizi" className="border-t border-white/10 py-3 text-[11px] text-zinc-400">
      <h3 className="mb-2 flex items-center justify-between text-stone-200 font-medium">
        Su analizi <span className="text-[10px] text-zinc-400">Gazlar mg/L · Azot mg N/L</span>
      </h3>
      <dl className="grid grid-cols-3 gap-1 rounded-lg border border-cyan-200/10 bg-cyan-200/[0.035] p-2">
        {measures.map(([label, value, danger]) => (
          <div key={label} className="py-0.5">
            <dt className="text-[10px]">{label}</dt>
            <dd className={danger ? 'font-semibold text-amber-300' : 'tabular-nums text-stone-100'}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex justify-between">
        <span>Biyofiltre %{w.bacteriaPct}</span>
        <span>Hava çıkışı {stats.aerators}</span>
        <span>{stats.filterRunning ? 'Debi %' + w.flowPct : 'Filtre kapalı'}</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button className={action} type="button" disabled={w.flowPct >= 100} onClick={onRinse}>
          Süngeri temizle
        </button>
        <button className={action} type="button" disabled={stats.waterChanging || stats.missingLiters < 0.05} onClick={onTopUp}>
          {fmt(stats.missingLiters, 1)} L tamamla
        </button>
      </div>
      {stats.healthWarnings.length > 0 && (
        <ul className="mt-2 space-y-1 text-amber-200">
          {stats.healthWarnings.map(message => <li key={message}>{message}</li>)}
        </ul>
      )}
      {stats.ecosystemEvents.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-stone-200">Akvaryum günlüğü</summary>
          {stats.ecosystemEvents.map(e => <p key={e.id} className="mt-1">{e.timestamp} · {e.message}</p>)}
        </details>
      )}
    </section>
  );
}
