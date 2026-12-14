import { useEffect, useRef, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { MAX_FISH_NAME, validFishName } from '../engine/fish/FishName';
import type { IndividualStats } from '../types/aquarium';

export interface FishIndividualsProps {
  individuals: IndividualStats[];
  onSelect: (uid: string) => void;
  onRename: (uid: string, name: string) => boolean;
}

const iconButton = 'shrink-0 rounded-md p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white motion-safe:transition-colors focus-visible:outline-cyan-200';

function IndividualRow({ fish, onSelect, onRename }: Pick<FishIndividualsProps, 'onSelect' | 'onRename'> & { fish: IndividualStats }) {
  const [draft, setDraft] = useState<string | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const editing = draft !== null;
  const label = fish.name + ' #' + fish.uid.slice(5);

  useEffect(() => {
    if (fish.selected || editing) row.current?.scrollIntoView({ block: 'nearest' });
  }, [fish.selected, editing]);

  function finish() {
    setDraft(null);
    editButton.current?.focus();
  }

  return (
    <div ref={row} className={`rounded-lg border p-1.5 text-[11px] text-stone-300 motion-safe:transition-colors ${fish.selected
      ? 'border-cyan-200/35 bg-cyan-300/10' : 'border-transparent bg-white/5 hover:bg-white/10'}`}>
      <div className="flex items-start gap-1">
        <button type="button" aria-pressed={fish.selected} onClick={() => onSelect(fish.uid)}
          className="min-w-0 flex-1 rounded px-1 text-left focus-visible:outline-cyan-200">
          <span className="flex items-center gap-1.5">
            <strong className="break-all text-xs text-white">{fish.name}</strong>
            <span className="text-zinc-400">#{fish.uid.slice(5)}</span>
            <span className="ml-auto pl-1 font-medium text-cyan-100">{fish.female ? 'Dişi' : 'Erkek'}</span>
          </span>
          <span className="my-0.5 block text-zinc-300">
            {fish.stage} · {Math.floor(fish.age)} günlük · {fish.size.toFixed(1)} cm
          </span>
          <span>Sağlık %{fish.health} · Açlık %{fish.hunger} · Stres %{fish.stress}</span>
          {fish.brood > 0 && <span className="block text-cyan-100">Yavru gelişimi · {Math.ceil(fish.brood)} gün</span>}
          {(fish.sick || fish.cause) && <span className="block text-amber-200">{[fish.sick && 'Hasta', fish.cause].filter(Boolean).join(' · ')}</span>}
        </button>
        <button ref={editButton} type="button" title="Adı değiştir" aria-label={label + ' adını değiştir'}
          aria-expanded={editing} className={iconButton} onClick={() => editing ? finish() : setDraft(fish.name)}>
          <Pencil className="size-3.5" />
        </button>
      </div>
      {draft !== null && (
        <form className="mt-1.5 flex flex-wrap items-center gap-1 animate-panel-enter"
          onSubmit={event => {
            event.preventDefault();
            if (validFishName(draft.trim()) && onRename(fish.uid, draft)) finish();
          }}>
          <input autoFocus aria-label="Balığın adı" placeholder="Balığın adı" maxLength={MAX_FISH_NAME}
            className="min-w-0 flex-1 rounded-md border border-white/20 bg-black/40 p-1.5 text-xs text-white focus:outline-cyan-200"
            value={draft} onChange={e => setDraft(e.target.value)} onFocus={e => e.target.select()}
            onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); finish(); } }} />
          <button type="submit" disabled={!validFishName(draft.trim())} aria-label="Adı kaydet" title="Kaydet"
            className={iconButton + ' bg-cyan-300/20 disabled:opacity-40'}><Check className="size-4" /></button>
          <button type="button" onClick={finish} aria-label="Vazgeç" title="Vazgeç" className={iconButton}><X className="size-4" /></button>
          {!validFishName(draft.trim()) && <span role="alert" className="w-full text-amber-200">Geçerli bir ad gir.</span>}
        </form>
      )}
    </div>
  );
}

export function FishIndividuals({ individuals, onSelect, onRename }: FishIndividualsProps) {
  if (!individuals.length) return null;
  const females = individuals.filter(fish => fish.female).length;
  return (
    <section aria-label="Bireysel sağlık" className="mb-3">
      <h3 className="mb-1.5 flex justify-between text-[11px] text-zinc-300">
        <span>Balıklarım</span><span>{females} dişi · {individuals.length - females} erkek</span>
      </h3>
      <div className="max-h-44 space-y-1 overflow-y-auto">
        {individuals.map(fish => <IndividualRow key={fish.uid} fish={fish} onSelect={onSelect} onRename={onRename} />)}
      </div>
    </section>
  );
}
