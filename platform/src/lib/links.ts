import { signedToken, verifySignedToken } from './crypto'

const appUrl = () => process.env.APP_URL ?? 'http://localhost:3100'

/** Per-lead self-service booking page (book, reschedule, cancel). No login; the signature is the credential. */
export const bookingToken = (leadId: string) => signedToken('book', leadId)
export const verifyBookingToken = (token: string) => verifySignedToken('book', token)
export const bookingUrl = (leadId: string) => `${appUrl()}/book/${bookingToken(leadId)}`
