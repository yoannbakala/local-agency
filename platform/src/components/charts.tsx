'use client'

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const ACCENT = '#b8892b'
const INK = '#16161a'
const GRID = '#ece9e3'
const axis = { fontSize: 11, fill: '#8a8a93' }

function TipBox({ active, payload, label, format }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; format?: (l: string) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-medium">{label && format ? format(label) : label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-ink-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="tabular font-medium text-ink">{p.value}</span>
        </div>
      ))}
    </div>
  )
}

const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export function LeadsOverTime({ data }: { data: { day: string; leads: number; qualified: number }[] }) {
  return (
    <div className="h-64" role="img" aria-label={`Leads per day: ${data.reduce((s, d) => s + d.leads, 0)} total`}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
          <defs>
            <linearGradient id="g-leads" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={ACCENT} stopOpacity={0.28} />
              <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="day" tickFormatter={shortDay} tick={axis} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip content={<TipBox format={shortDay} />} cursor={{ stroke: GRID }} />
          <Area isAnimationActive={false} type="monotone" dataKey="leads" name="Leads" stroke={ACCENT} strokeWidth={2} fill="url(#g-leads)" />
          <Area isAnimationActive={false} type="monotone" dataKey="qualified" name="Qualified+" stroke={INK} strokeWidth={1.5} fill="transparent" strokeDasharray="4 3" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function HBar({ data, label }: { data: { name: string; value: number }[]; label: string }) {
  return (
    <div style={{ height: Math.max(120, data.length * 36) }} role="img" aria-label={label}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={110} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip content={<TipBox />} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
          <Bar isAnimationActive={false} dataKey="value" name="Leads" fill={ACCENT} radius={[0, 4, 4, 0]} barSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
