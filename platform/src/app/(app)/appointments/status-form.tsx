import { ActionForm, SubmitButton } from '@/components/client'
import { Select } from '@/components/ui'
import { setAppointmentStatusAction } from '../actions'

export function AppointmentStatusForm({ appointmentId, leadId, current }: { appointmentId: string; leadId: string; current: string }) {
  return (
    <ActionForm action={setAppointmentStatusAction} className="flex shrink-0 items-center gap-2">
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="leadId" value={leadId} />
      <Select name="status" defaultValue="" aria-label="Update appointment" className="!w-40">
        <option value="" disabled>Update…</option>
        {current !== 'confirmed' && <option value="confirmed">Confirmed</option>}
        <option value="completed">Completed</option>
        <option value="no_show">No-show</option>
        <option value="cancelled">Cancel (notifies customer)</option>
      </Select>
      <SubmitButton variant="secondary">Save</SubmitButton>
    </ActionForm>
  )
}
