import type { Job, Lead, Message, FollowUpConfig } from '@/db/schema'
import { ActionForm, FieldError, SubmitButton } from '@/components/client'
import { Badge, Card, CardHeader, Input, Select, Textarea, cx, timeAgo, type Tone } from '@/components/ui'
import { pauseFollowUpAction, requalifyAction, sendMessageAction, updateLeadAction } from '../../actions'

const Q_TONE: Record<string, Tone> = { qualified: 'good', potentially_qualified: 'warn', not_qualified: 'bad', pending: 'neutral' }
const Q_LABEL: Record<string, string> = { qualified: 'Qualified', potentially_qualified: 'Potentially qualified', not_qualified: 'Not qualified', pending: 'Not assessed' }
const OUTCOME: Record<string, { tone: Tone; label: string }> = { pass: { tone: 'good', label: 'Pass' }, fail: { tone: 'bad', label: 'Fail' }, unknown: { tone: 'neutral', label: 'Not answered' } }

export function QualificationCard({ lead }: { lead: Lead }) {
  const q = lead.qualification
  const ai = q?.ai && 'summary' in q.ai ? q.ai : null
  const aiError = q?.ai && 'error' in q.ai ? q.ai.error : null
  return (
    <Card>
      <CardHeader title="Qualification" action={<Badge tone={Q_TONE[lead.qualificationStatus]}>{Q_LABEL[lead.qualificationStatus]}</Badge>} />
      <div className="space-y-4 p-5 text-sm">
        {q ? (
          <p className="text-xs text-ink-3">
            {q.decidedBy === 'rules' ? 'Decided by campaign rules' : q.decidedBy === 'ai' ? 'AI assessment (no rules set) — treat as a suggestion' : 'Not enough information to decide'} · {timeAgo(new Date(q.evaluatedAt))}
          </p>
        ) : <p className="text-xs text-ink-3">Not assessed. Add rules or turn on AI on the campaign&apos;s Qualification tab.</p>}

        {!!q?.criteria.length && (
          <ul className="space-y-2">
            {q.criteria.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium">{c.label}</div>
                  <div className="truncate text-xs text-ink-3">{c.value ? `“${c.value}” — ${c.source === 'team' ? 'entered by team' : 'supplied by customer'}` : 'Not provided'}</div>
                </div>
                <Badge tone={OUTCOME[c.outcome]!.tone}>{OUTCOME[c.outcome]!.label}</Badge>
              </li>
            ))}
          </ul>
        )}

        {ai && (
          <div className="rounded-lg border border-info/20 bg-info-soft/50 p-3">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-info">AI summary <span className="font-normal text-ink-3">· {ai.model}</span></div>
            <p>{ai.summary}</p>
            {ai.inferred.length > 0 && (
              <div className="mt-3">
                <div className="mb-1 text-xs font-medium text-ink-2">Inferred — not stated by the customer</div>
                <ul className="space-y-1.5">
                  {ai.inferred.map((x, i) => (
                    <li key={i} className="text-xs">
                      <Badge tone="warn" className="mr-1.5">Inferred</Badge>
                      <span className="font-medium">{x.label}:</span> {x.value}
                      <div className="mt-0.5 pl-1 text-ink-3">Based on: “{x.basis}”</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-3 text-xs text-ink-2">AI suggests <span className="font-medium">{Q_LABEL[ai.recommendation]}</span>: {ai.reason}</p>
          </div>
        )}
        {aiError && <p className="text-xs text-warn">{aiError}</p>}

        <div className="flex flex-wrap items-end gap-2 border-t border-line pt-4">
          <ActionForm action={updateLeadAction} className="flex flex-1 items-end gap-2">
            <input type="hidden" name="leadId" value={lead.id} />
            <div className="flex-1">
              <label htmlFor="qualificationStatus" className="mb-1 block text-xs font-medium text-ink-2">Set manually</label>
              <Select id="qualificationStatus" name="qualificationStatus" defaultValue="">
                <option value="" disabled>Choose…</option>
                <option value="qualified">Qualified</option>
                <option value="potentially_qualified">Potentially qualified</option>
                <option value="not_qualified">Not qualified</option>
              </Select>
            </div>
            <SubmitButton variant="secondary">Set</SubmitButton>
          </ActionForm>
          <ActionForm action={requalifyAction}>
            <input type="hidden" name="leadId" value={lead.id} />
            <SubmitButton variant="ghost" pendingText="Assessing…">Re-run</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </Card>
  )
}

const JOB_TONE: Record<string, Tone> = { pending: 'info', running: 'info', done: 'good', skipped: 'neutral', failed: 'bad', cancelled: 'neutral' }
const JOB_LABEL: Record<string, string> = { pending: 'Scheduled', running: 'Sending', done: 'Sent', skipped: 'Skipped', failed: 'Failed', cancelled: 'Stopped' }

export function FollowUpCard({ lead, jobs: allJobs, config }: { lead: Lead; jobs: Job[]; config: FollowUpConfig | null }) {
  const jobs = allJobs.filter((j) => j.kind === 'follow_up') // reminders are shown with the appointment
  const active = jobs.some((j) => j.status === 'pending')
  return (
    <Card>
      <CardHeader title="Automatic follow-up"
        action={lead.optedOutAt ? <Badge tone="bad">Opted out</Badge> : lead.followUpPausedAt ? <Badge tone="warn">Paused</Badge> : active ? <Badge tone="info">Running</Badge> : null} />
      <div className="p-5 text-sm">
        {jobs.length ? (
          <ol className="space-y-2.5">
            {jobs.map((j) => {
              const step = config?.steps[j.step]
              return (
                <li key={j.id} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium">Step {j.step + 1} · {step?.channel === 'email' ? 'Email' : 'Text'}</div>
                    <div className="text-xs text-ink-3">
                      {j.status === 'pending' ? `Due ${j.runAt.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : j.result ?? ''}
                      {j.status === 'pending' && j.result === 'quiet hours' ? ' (held for quiet hours)' : ''}
                    </div>
                  </div>
                  <Badge tone={JOB_TONE[j.status]}>{JOB_LABEL[j.status]}</Badge>
                </li>
              )
            })}
          </ol>
        ) : <p className="text-xs text-ink-3">{config?.enabled ? 'No follow-up was queued for this lead.' : 'Follow-up is off for this campaign.'}</p>}
        {!lead.optedOutAt && (active || lead.followUpPausedAt) && (
          <ActionForm action={pauseFollowUpAction} className="mt-4 border-t border-line pt-4">
            <input type="hidden" name="leadId" value={lead.id} />
            <input type="hidden" name="paused" value={lead.followUpPausedAt ? '0' : '1'} />
            <SubmitButton variant="secondary" className="w-full">{lead.followUpPausedAt ? 'Unpause follow-up' : 'Pause follow-up for this lead'}</SubmitButton>
          </ActionForm>
        )}
      </div>
    </Card>
  )
}

export function ConversationCard({ lead, messages, smsBlocked, emailBlocked }: {
  lead: Lead; messages: { message: Message; senderName: string | null }[]; smsBlocked: string | null; emailBlocked: string | null
}) {
  const defaultChannel = !smsBlocked ? 'sms' : !emailBlocked ? 'email' : 'sms'
  return (
    <Card>
      <CardHeader title="Conversation" description="Texts and emails with this lead" />
      {messages.length ? (
        <ol className="max-h-[420px] space-y-3 overflow-y-auto px-5 py-4">
          {messages.map(({ message: m, senderName }) => {
            const out = m.direction === 'outbound'
            return (
              <li key={m.id} className={cx('flex', out ? 'justify-end' : 'justify-start')}>
                <div className={cx('max-w-[85%] rounded-2xl px-3.5 py-2 text-sm', out ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-canvas')}>
                  {m.subject && <div className={cx('mb-0.5 text-xs font-medium', out ? 'text-white/70' : 'text-ink-2')}>{m.subject}</div>}
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <div className={cx('mt-1 text-[11px]', out ? 'text-white/60' : 'text-ink-3')}>
                    {m.channel === 'sms' ? 'Text' : 'Email'} · {out ? senderName ?? (m.jobId ? 'Automated' : 'System') : lead.name.split(' ')[0]} · {timeAgo(m.createdAt)}
                    {m.status === 'failed' && <span className="text-red-300"> · Failed{m.error ? `: ${m.error}` : ''}</span>}
                    {m.status === 'logged' && ' · Logged (provider not connected)'}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      ) : <p className="px-5 py-6 text-sm text-ink-3">No messages yet.</p>}
      <ActionForm action={sendMessageAction} resetOnSuccess className="space-y-2 border-t border-line p-5">
        <input type="hidden" name="leadId" value={lead.id} />
        <div className="flex gap-2">
          <Select name="channel" defaultValue={defaultChannel} aria-label="Send as" className="!w-44 shrink-0">
            <option value="sms" disabled={!!smsBlocked}>Text{smsBlocked ? ' (unavailable)' : ''}</option>
            <option value="email" disabled={!!emailBlocked}>Email{emailBlocked ? ' (unavailable)' : ''}</option>
          </Select>
          <Input name="subject" placeholder="Email subject (emails only)" aria-label="Email subject" />
        </div>
        <Textarea name="body" aria-label="Message" placeholder={`Write to ${lead.name.split(' ')[0]}…`} className="min-h-20" maxLength={1600} />
        <FieldError name="channel" />
        <FieldError name="body" />
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-ink-3">{smsBlocked && `Texts: ${smsBlocked}.`} {emailBlocked && `Email: ${emailBlocked}.`}</p>
          <SubmitButton pendingText="Sending…">Send</SubmitButton>
        </div>
      </ActionForm>
    </Card>
  )
}
