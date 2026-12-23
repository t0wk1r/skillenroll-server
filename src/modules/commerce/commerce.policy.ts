// Pure verification policy. Amounts are compared as integer poisha, not floats.
export function toPoisha(value: unknown): bigint | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value);
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole = "", fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0") || "0");
}

export function evaluateVerification(
  expected: { transactionId: string; amount: string; currency: string },
  actual: Record<string, unknown>,
  validationId: string,
): "INVALID" | "REVIEW" | "PAID" {
  if (actual.APIConnect !== "DONE" ||
      !["VALID", "VALIDATED"].includes(String(actual.status)) ||
      actual.tran_id !== expected.transactionId ||
      actual.val_id !== validationId) return "INVALID";

  const amount = toPoisha(actual.amount);
  const expectedAmount = toPoisha(expected.amount);
  if (expectedAmount === null || amount !== expectedAmount ||
      actual.currency !== expected.currency ||
      (actual.currency_type !== undefined && actual.currency_type !== expected.currency) ||
      (actual.currency_amount !== undefined &&
        toPoisha(actual.currency_amount) !== expectedAmount) ||
      String(actual.risk_level) !== "0") {
    return "REVIEW";
  }

  return "PAID";
}
