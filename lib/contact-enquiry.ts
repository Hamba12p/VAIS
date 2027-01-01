/** Shared, public enquiry fields; only these values may be sent upstream. */
export const enquiryTypes = ["Government", "Institutional", "Enterprise", "Press"] as const;
export const enquiryLimits = {
  name: { min: 2, max: 120 },
  email: { min: 3, max: 254 },
  organisation: { min: 2, max: 160 },
  message: { min: 21, max: 5000 },
  outcome: { min: 10, max: 500 },
} as const;

function readText(form: FormData, field: keyof typeof enquiryLimits): string | null {
  const value = form.get(field);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const { min, max } = enquiryLimits[field];
  return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
}

export function readEnquiry(form: FormData) {
  const name = readText(form, "name");
  const email = readText(form, "email");
  const organisation = readText(form, "organisation");
  const message = readText(form, "message");
  const outcome = readText(form, "outcome");
  const type = enquiryTypes.find((option) => option === form.get("type"));
  const consent = form.get("consent") === "yes";
  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || !organisation || !message || !outcome || !type || !consent) return null;
  return { name, email, organisation, type, message, outcome, consent };
}
