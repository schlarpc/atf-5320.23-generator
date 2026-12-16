import type { NFAFormData } from "./types";
import type { Validation } from "./batch";

export function validCertificationDate(value: string): boolean {
  const parsed = new Date(value + "T00:00:00Z");
  const today = new Date();
  const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value &&
    value <= localToday
  );
}

/** A single captured signature must never be assigned to different people. */
export function batchPerson(result: Validation): string | null {
  const keys = new Set(
    result.requests.map(({ data }) =>
      JSON.stringify([data.q3a_fullName, data.q3a_homeAddress, data.q3g_dob, data.q3f_ssn || ""])
    )
  );
  return keys.size === 1 && result.requests[0]?.data.q3a_fullName
    ? result.requests[0].data.q3a_fullName
    : null;
}

export interface BatchSigning {
  signature: string;
  certificationDate: string;
  reviewed: boolean;
}
export function signedBatch(result: Validation, signing: BatchSigning): Validation {
  if (
    result.issues.length ||
    !batchPerson(result) ||
    !signing.signature ||
    !signing.reviewed ||
    !validCertificationDate(signing.certificationDate)
  ) {
    throw new Error("Review the signature, responsible person and certification date first.");
  }
  return {
    issues: [],
    requests: result.requests.map((request) => ({
      ...request,
      data: {
        ...request.data,
        signature: signing.signature,
        certificationDate: signing.certificationDate,
      } as NFAFormData,
    })),
  };
}
