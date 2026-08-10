export type NormalizedLeadIntent =
  | 'callback_request'
  | 'complaint_escalation'
  | 'showroom_visit'
  | 'old_gold_exchange'
  | 'diamond_enquiry'
  | 'bridal_enquiry'
  | 'payment_enquiry'
  | 'making_charges'
  | 'product_enquiry'
  | 'general_enquiry';

export function normalizeLeadPhone(value: string) {
  const digits = value.replace(/\D/g, '');
  const local = digits.replace(/^91(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}

export function deriveNormalizedLeadIntent(input: {
  message?: string | null;
  interestCategory?: string | null;
  sourcePage?: string | null;
  sourceChannel?: string | null;
}): NormalizedLeadIntent {
  const text = [input.message, input.interestCategory, input.sourcePage, input.sourceChannel]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (/\b(complaint|escalation|manager|senior|false promise|delay|no response|reply nahi|call nahi|frustrated)\b/.test(text)) {
    return 'complaint_escalation';
  }
  if (/\b(callback|call back|call me|call karo|call karwa|phone karo|human handoff|live agent)\b/.test(text)) {
    return 'callback_request';
  }
  if (/\b(showroom|visit|appointment|nearest|location|address|branch|pincode)\b/.test(text)) {
    return 'showroom_visit';
  }
  if (/\b(old gold|purana sona|purane sone|exchange|karatmeter|melt)\b/.test(text)) {
    return 'old_gold_exchange';
  }
  if (/\b(diamond|heera|certificate|igi|gia)\b/.test(text)) {
    return 'diamond_enquiry';
  }
  if (/\b(bridal|wedding|shaadi|dulhan)\b/.test(text)) {
    return 'bridal_enquiry';
  }
  if (/\b(payment|upi|emi|card|cash|finance|installment|instalment)\b/.test(text)) {
    return 'payment_enquiry';
  }
  if (/\b(making|labour|labor|majdoori|charges?)\b/.test(text)) {
    return 'making_charges';
  }
  if (
    /\b(price|rate|amount|budget|available|details?|photo|pic|catalog|catalogue|design|collection|chain|ring|necklace|bangle|kada|bracelet|jewellery|jewelry|pendant|earring|jhumka|haar)\b/.test(
      text
    )
  ) {
    return 'product_enquiry';
  }
  return 'general_enquiry';
}
