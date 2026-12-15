import { useRef } from 'react';
import { Avatar } from './People';
import { photoToAvatar } from '../lib/image';
import { useData } from '../data';
import type { Person } from '../lib/types';

/** A person's picture with a camera badge. Tap it to take a photo or choose one; the picture is cropped square and saved for everyone. */
export function PhotoEdit({ person, size = 64, className = '' }: { person: Person; size?: number; className?: string }) {
  const { updatePerson, toast } = useData();
  const file = useRef<HTMLInputElement>(null);
  const pick = async (f?: File) => {
    if (!f) return;
    try { await updatePerson(person.id, { avatar: await photoToAvatar(f) }); toast('Photo saved', person.name, 'ri-camera-line'); }
    catch (e) { toast('Could not use that photo', (e as Error).message, 'ri-error-warning-line'); }
  };
  return (
    <>
      <button className={`su-photo ${className}`} type="button" style={{ width: size, height: size }} aria-label={`Change ${person.name}'s photo`} onClick={() => file.current?.click()}>
        <Avatar person={person} size={size} /><span className="su-cam"><i className="ri-camera-line" aria-hidden="true" /></span>
      </button>
      <input ref={file} type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
    </>
  );
}
