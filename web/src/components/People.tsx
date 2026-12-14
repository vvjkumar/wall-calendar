import type { Person } from '../lib/types';

/** A person: their photo, or their initial on one of six tonal fills. Always paired with a name somewhere nearby. */
export function Avatar({ person, size = 30, className = '' }: { person?: Person | null; size?: number; className?: string }) {
  const s = { width: size, height: size, fontSize: Math.round(size * 0.44) } as React.CSSProperties;
  if (!person) return <span className={`pav pav-all ${className}`} style={s} role="img" aria-label="Everyone"><i className="ri-home-heart-line" aria-hidden="true" /></span>;
  return person.avatar
    ? <img className={`pav ${className}`} style={s} src={person.avatar} alt={person.name} />
    : <span className={`pav tone-${person.tone % 6} ${className}`} style={s} role="img" aria-label={person.name}>{person.name.trim()[0]?.toUpperCase()}</span>;
}

/** Overlapping avatars for the people on an item; nobody assigned means everyone. */
export function AvatarStack({ people, ids, size = 28, max = 3 }: { people: Person[]; ids: string[]; size?: number; max?: number }) {
  const list = ids.map(id => people.find(p => p.id === id)).filter(Boolean) as Person[];
  if (!list.length) return <span className="pstack"><Avatar size={size} /></span>;
  return (
    <span className="pstack" aria-label={list.map(p => p.name).join(', ')}>
      {list.slice(0, max).map(p => <Avatar key={p.id} person={p} size={size} />)}
      {list.length > max && <span className="pav pav-more" style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}>+{list.length - max}</span>}
    </span>
  );
}

/** Choose one or several people. Choosing nobody means everyone. */
export function AssigneePicker({ people, value, onChange }: { people: Person[]; value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  return (
    <div className="wl-who" role="group" aria-label="Assign to">
      <button type="button" className="chip" aria-pressed={value.length === 0} onClick={() => onChange([])}><Avatar size={26} />Everyone</button>
      {people.map(p => (
        <button key={p.id} type="button" className="chip" aria-pressed={value.includes(p.id)} onClick={() => toggle(p.id)}><Avatar person={p} size={26} />{p.name}</button>
      ))}
    </div>
  );
}
