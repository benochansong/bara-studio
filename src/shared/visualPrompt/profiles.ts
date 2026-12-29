import { uid } from '../script/model'
import { distinct } from '../storyboard/model'
import {
  groups,
  duo,
  both,
  type Pair,
  type Book,
  type Profile,
  type Actor,
  type Doc,
  type Kind,
  profile
} from './model'
import { positions, sheetViews, sheetEmotions } from './presets'
export function create(kind: Kind, name: Pair, traits: Profile['traits'] = {}, owner = ''): Profile {
  return profile.parse({ id: uid(), name, kind, owner, outfit: '', traits, locks: [], refs: [], version: 1 })
}
export const copy = (v: Profile): Profile => ({
  ...structuredClone(v),
  id: uid(),
  version: 1,
  name: [v.name[0] + ' copy', v.name[1] + ' 복사본']
})
export function actor(id: string, i = 0): Actor {
  const blank = duo('')
  return {
    id,
    outfit: '',
    position: positions[i % positions.length],
    action: blank,
    facing: blank,
    distance: blank,
    scale: blank,
    expression: blank,
    interaction: blank,
    occlusion: blank
  }
}
export function references(book: Book, d: Doc) {
  const ids = distinct(
    [
      ...d.link.cast.flatMap((a) => [
        a.id,
        a.outfit || book.profiles.find((p) => p.id === a.id)?.outfit || ''
      ]),
      d.link.location,
      ...d.link.objects
    ].filter(Boolean)
  )
  const profiles = ids.flatMap((id) => book.profiles.filter((v) => v.id === id)),
    refs = [...book.config.refs, ...d.link.refs, ...profiles.flatMap((v) => v.refs)].sort(
      (a, b) => Number(b.primary) - Number(a.primary)
    )
  return {
    ids,
    profiles,
    refs,
    assets: distinct(refs.map((v) => v.id)),
    versions: profiles.map((v) => v.id + '@' + v.version)
  }
}
export function impact(book: Book) {
  const index = new Map<string, Set<string>>()
  for (const d of book.docs) {
    const a = references(book, d)
    for (const id of [...a.ids, ...a.assets]) {
      const set = index.get(id) ?? new Set<string>()
      set.add(d.shot)
      index.set(id, set)
    }
  }
  return index
}
export function update(book: Book, next: Profile) {
  const old = book.profiles.find((p) => p.id === next.id)
  if (old) {
    for (const f of old.locks) {
      if (
        JSON.stringify(
          f === 'name' ? old.name : f === 'outfit' ? old.outfit : f === 'refs' ? old.refs : old.traits[f]
        ) !==
        JSON.stringify(
          f === 'name' ? next.name : f === 'outfit' ? next.outfit : f === 'refs' ? next.refs : next.traits[f]
        )
      )
        throw Error('locked')
    }
    if (old.kind !== next.kind || old.owner !== next.owner) throw Error('invalid')
  }
  if (next.outfit && !book.profiles.some((v) => v.id === next.outfit && v.owner === next.id))
    throw Error('costume')
  const v = profile.parse({ ...next, version: (old?.version ?? 0) + 1 })
  return { ...book, profiles: old ? book.profiles.map((x) => (x === old ? v : x)) : [...book.profiles, v] }
}
export function remove(book: Book, p: Profile) {
  if (
    p.locks.length ||
    book.profiles.some((v) => v.owner === p.id || v.outfit === p.id) ||
    impact(book).has(p.id)
  )
    throw Error('linked')
  return { ...book, profiles: book.profiles.filter((v) => v.id !== p.id) }
}
export function describe(v: Profile | undefined, mode: Book['config']['mode'] = 'Strict') {
  if (!v) return duo('')
  const parts = groups[v.kind].filter(
    (f) =>
      !['notes', 'source', 'personality', 'expression'].includes(f) &&
      (v.kind !== 'Character' ||
        mode === 'Strict' ||
        v.locks.includes(f) ||
        f === 'appearance' ||
        (mode === 'Balanced' && !['height', 'role'].includes(f)) ||
        (mode === 'Flexible' && ['age', 'hair', 'features'].includes(f)))
  )
  return both([v.name, ...parts.map((k) => v.traits[k]).filter(Boolean)])
}
export function people(book: Book, d: Doc) {
  return both(
    d.link.cast.map((a, i) => {
      const p = book.profiles.find((v) => v.id === a.id),
        outfit = book.profiles.find((v) => v.id === (a.outfit || p?.outfit))
      return both([
        duo('Person ' + (i + 1), '인물 ' + (i + 1)),
        describe(p, book.config.mode),
        describe(outfit),
        a.position,
        a.facing,
        a.action,
        a.expression,
        a.interaction,
        a.distance,
        a.scale,
        a.occlusion
      ])
    }),
    '. '
  )
}
export function sheet(book: Book, p: Profile, combined: boolean, emotion = 0) {
  const subject = both([
    describe(p),
    describe(book.profiles.find((v) => v.id === p.outfit)),
    sheetEmotions[emotion],
    duo(
      'plain backdrop, even studio light, consistent clothing and proportions',
      '단순한 배경과 균일한 조명, 동일한 의상과 체형'
    )
  ])
  return (
    combined ? [both([duo('single contact sheet', '한 장의 캐릭터 시트'), ...sheetViews])] : sheetViews
  ).map((v) => both([subject, v]))
}
