/**
 * Bank debit SMS parser for the /api/sms-ingest webhook (phone-side forwarder
 * apps POST raw SMS there; no model in that path). Bank SMS pasted into the
 * Telegram chat go to the assistant like any other text — this parser used to
 * gate the chat too, and it swallowed a dictated expense list because it saw
 * "spent" and "₹200".
 *
 * Conservative by design: requires a debit keyword AND an amount, and skips
 * OTP/credit/balance messages.
 */

const DEBIT_RE = /\b(?:debited|spent|paid|purchase(?:d)?|sent|withdrawn|txn of)\b/i
const SKIP_RE = /\b(?:otp|one[- ]time password|credited to your|is credited|received|refund|reversal|balance is|avl bal(?:ance)? is)\b/i
const AMOUNT_RE = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i

const MERCHANT_PATTERNS: RegExp[] = [
  /to\s+vpa\s+([\w.@-]+)/i, // UPI: "to VPA zomato.payu@hdfcbank"
  /\bat\s+([A-Za-z0-9 &.'_-]{3,40}?)\s+on\b/i, // card: "at ZOMATO LTD on 10-08"
  /(?:trf to|transfer to|sent to|paid to)\s+([A-Za-z0-9 &.'_-]{3,40}?)(?:\s+on\b|\s+ref\b|\.|,|$)/i,
  /;\s*([A-Za-z0-9 &.'_-]{3,40}?)\s+credited/i, // ICICI: "; ZOMATO credited"
  /\bto\s+([A-Za-z][A-Za-z0-9 &.'_-]{2,40}?)(?:\s+on\b|\s+ref\b|\.|,|$)/i,
]

export function parseBankSms(text: string): { amountMinor: number; merchant: string } | null {
  if (SKIP_RE.test(text)) return null
  if (!DEBIT_RE.test(text)) return null
  const amountMatch = text.match(AMOUNT_RE)
  if (!amountMatch) return null
  const amount = parseFloat(amountMatch[1]!.replace(/,/g, ''))
  if (isNaN(amount) || amount <= 0) return null

  let merchant = 'unknown'
  for (const re of MERCHANT_PATTERNS) {
    const m = text.match(re)
    if (m) {
      merchant = m[1]!.trim().replace(/\s+/g, ' ')
      break
    }
  }
  return { amountMinor: Math.round(amount * 100), merchant }
}
