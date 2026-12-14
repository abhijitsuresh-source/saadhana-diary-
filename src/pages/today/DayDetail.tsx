import { between, clock, fmtDate, shortDate } from '../../domain/dates'
import { dayInfo, spanText } from '../../domain/panchang'
import { KIND_SHORT, isDue, isMissedOnToday, nextDue } from '../../domain/schedule'
import { tithiText } from '../../domain/summary'
import type { Diary, ISODate, Sadhana } from '../../domain/types'

const kindTone = (kind: string) => (kind === 'daily' ? 'text-on-surface-variant' : kind === 'festival' ? 'text-secondary' : 'text-primary')

function Group({ title, rows, empty }: { title: string; rows: { s: Sadhana; sub: string }[]; empty: string }) {
  return (
    <div className="flex flex-col gap-xs">
      <p className="font-label text-label-lg text-on-surface-variant">{title}</p>
      <div className="divide-y divide-outline-variant">
        {rows.map(({ s, sub }) => (
          <div key={s.id} className="py-sm first:pt-xs last:pb-0 flex items-start justify-between gap-sm">
            <div className="min-w-0">
              <span className="font-body text-body-md text-on-surface block">{s.name}</span>
              <span className="font-body text-body-sm text-on-surface-variant tabular-nums block">{sub}</span>
            </div>
            <span className={`font-body text-body-sm shrink-0 ${kindTone(s.kind)}`}>{KIND_SHORT[s.kind]}</span>
          </div>
        ))}
        {!rows.length && <p className="py-sm font-body text-body-sm text-on-surface-variant">{empty}</p>}
      </div>
    </div>
  )
}

/** The panel under the calendar: tithi, timings, and what is ongoing or coming up on the chosen date. */
export function DayDetail({ diary, selected, today }: { diary: Diary; selected: ISODate; today: ISODate }) {
  const loc = diary.profile.location
  const p = dayInfo(selected, loc)
  const title = fmtDate(selected, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).replace(/^(\w+) /, '$1, ')
  const badge = isMissedOnToday(diary, selected, today)
    ? 'Sadhana missed'
    : diary.sadhanas.some((s) => s.kind === 'sankalpa' && isDue(s, selected, loc))
      ? 'Sankalpa active'
      : ''

  const ongoing = diary.sadhanas
    .filter((s) => isDue(s, selected, loc))
    .map((s) => ({
      s,
      sub: s.endDate
        ? `Day ${between(s.startDate, selected) + 1} of ${between(s.startDate, s.endDate) + 1} · Ends ${fmtDate(s.endDate, { day: 'numeric', month: 'short' })}`
        : 'Continuous',
    }))
  const upcoming = diary.sadhanas
    .filter((s) => s.startDate > selected || (s.tithis && s.tithis.length))
    .map((s) => ({ s, next: nextDue(s, selected, loc) }))
    .filter((x): x is { s: Sadhana; next: ISODate } => !!x.next)
    .sort((a, b) => a.next.localeCompare(b.next))
    .map(({ s, next }) => ({ s, sub: shortDate(next) + (s.group ? ` · With ${s.group}` : '') }))

  return (
    <div className="pt-md border-t border-outline-variant flex flex-col gap-md">
      <div className="flex items-baseline justify-between gap-sm">
        <h3 className="font-title text-title-md text-on-surface">{title}</h3>
        <span className="font-body text-body-sm text-primary">{badge}</span>
      </div>
      <div className="bg-surface-container-low rounded p-md flex flex-col gap-xs">
        <Row label="Tithi" value={tithiText(selected, loc)} />
        <Row label="Timings" value={`${clock(p.sunrise)} – ${clock(p.sunset)}`} mono />
        <Row label="Auspicious" value={spanText(p.abhijit, clock) || '–'} mono tone="text-secondary" />
      </div>
      <div className="flex flex-col gap-md">
        <Group title="Ongoing" rows={ongoing} empty="None yet" />
        <div className="pt-sm border-t border-outline-variant">
          <Group title="Upcoming" rows={upcoming} empty="None yet" />
        </div>
      </div>
    </div>
  )
}

function Row({ label, value, mono, tone = 'text-on-surface' }: { label: string; value: string; mono?: boolean; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-sm">
      <span className="font-body text-body-sm text-on-surface-variant">{label}</span>
      <span className={`${mono ? 'font-mono text-mono-md' : 'font-body text-body-sm'} ${tone}`}>{value}</span>
    </div>
  )
}
