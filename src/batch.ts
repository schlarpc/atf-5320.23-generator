import ExcelJS from "exceljs";
import { splitPDFCopies } from "./pdf";
import { zipSync, strToU8, unzipSync } from "fflate";
import { groups, choices } from "./batch-schema";
import type { NFAFormData } from "./types";

export const MAX_ROWS = 250;
const headers = {
  Applicants: ["id", ...groups.Applicants],
  People: ["id", ...groups.People],
  Items: ["id", ...groups.Items],
  Requests: ["id", "applicant_id", "person_id", "item_id", ...groups.Requests],
};
type Sheet = keyof typeof headers;
export interface Issue {
  sheet: string;
  row: number;
  field: string;
  message: string;
}
export interface Request {
  id: string;
  row: number;
  data: NFAFormData;
}
export interface Validation {
  issues: Issue[];
  requests: Request[];
}

export async function createTemplate(): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  const instructions = workbook.addWorksheet("Instructions");
  instructions.columns = [{ width: 28 }, { width: 110 }];
  instructions.addRows([
    ["5320.23 batch template", "Version 1 — blank template; no private data or preset answers"],
    [
      "Workflow",
      "Enter applicants, people and items once. Each Requests row links their IDs to create one unsigned PDF.",
    ],
    [
      "IDs",
      "Unique within each sheet; case-sensitive; use letters, digits, underscore or hyphen (maximum 40).",
    ],
    [
      "Dates and identifiers",
      "Keep all entries as text. Dates: YYYY-MM-DD. Preserve leading zeros in serials, SSNs and UPINs.",
    ],
    [
      "Choices",
      "Use dropdown values. Citizenship accepts USA, OTHER, or USA;OTHER. Never infer personal answers.",
    ],
    [
      "Optional fields",
      "Other names, SSN, alien number and conditional other/UPIN fields may be blank when inapplicable.",
    ],
    [
      "Certification",
      "Enter an explicit date. PDFs are unsigned drafts; review signatures, photograph, answers and current form requirements.",
    ],
    [
      "Privacy",
      "Batch data stays in memory, never in the URL. Reload or Clear batch to discard it. Store workbook and ZIP securely.",
    ],
    [
      "Limits",
      "Maximum 250 rows per data sheet; 10 MB XLSX input. No formulas, hyperlinks, macros or numeric cells.",
    ],
    [
      "Source",
      "https://github.com/schlarpc/atf-5320.23-generator — uses bundled upstream PDF, not automatic form-version updates.",
    ],
  ]);
  instructions.getColumn(2).alignment = { wrapText: true, vertical: "top" };
  instructions.eachRow((row) => {
    row.height = 34;
  });
  for (const [name, columns] of Object.entries(headers)) {
    const sheet = workbook.addWorksheet(name, {
      views: [{ state: "frozen", ySplit: 1, xSplit: 1 }],
    });
    sheet.columns = columns.map((key) => ({
      header: key,
      key,
      width: key.includes("address") ? 46 : 28,
      style: { numFmt: "@", alignment: { wrapText: true, vertical: "top" } },
    }));
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: MAX_ROWS + 1, column: columns.length },
    };
    columns.forEach((key, i) => {
      if (choices[key] && key !== "q9a_citizenship") {
        for (let row = 2; row <= MAX_ROWS + 1; row++) {
          sheet.getCell(row, i + 1).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`"${choices[key].join(",")}"`],
            showErrorMessage: true,
            error: "Choose a listed value",
            errorStyle: "stop",
          };
        }
      }
    });
    sheet.getRow(1).height = 42;
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF17365D" } };
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

export async function validateWorkbook(bytes: ArrayBuffer): Promise<Validation> {
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error("Workbook exceeds 10 MB.");
  let expanded = 0,
    entries = 0;
  unzipSync(new Uint8Array(bytes), {
    filter: (entry) => {
      expanded += entry.originalSize;
      entries++;
      if (
        expanded > 50 * 1024 * 1024 ||
        entries > 1000 ||
        /vbaProject|externalLinks/i.test(entry.name)
      )
        throw new Error("Unsupported workbook content or expanded size.");
      return false;
    },
  });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  const issues: Issue[] = [];
  const tables: Record<string, Map<string, Record<string, string>>> = {};
  const locations: Record<string, Map<string, number>> = {};
  const issue = (sheet: string, row: number, field: string, message: string) =>
    issues.push({ sheet, row, field, message });
  for (const [name, columns] of Object.entries(headers)) {
    const sheet = workbook.getWorksheet(name);
    const table = (tables[name] = new Map());
    locations[name] = new Map();
    if (!sheet) {
      issue(name, 1, "", "Missing worksheet");
      continue;
    }
    // Google Sheets exports style-only rows to the grid boundary. Only
    // nonempty cells beyond the supported input range count as overflow.
    let overflow = false;
    sheet.eachRow((row, n) => {
      if (n <= MAX_ROWS + 1) return;
      row.eachCell((cell) => {
        if (cell.value !== null && cell.value !== "") overflow = true;
      });
    });
    if (overflow) {
      issue(name, 1, "", "Too many rows (maximum 250)");
      continue;
    }
    const actual = sheet.getRow(1).values as unknown[];
    if (columns.some((key, i) => actual[i + 1] !== key) || actual.length !== columns.length + 1) {
      issue(name, 1, "", "Headers must match the downloaded template exactly");
      continue;
    }
    sheet.eachRow((row, n) => {
      if (n === 1) return;
      const record: Record<string, string> = Object.create(null);
      let nonempty = false;
      row.eachCell((cell, col) => {
        if (cell.value === null || cell.value === "") return;
        nonempty = true;
        if (col > columns.length) {
          issue(name, n, "", "Unexpected extra column");
          return;
        }
        const key = columns[col - 1];
        if (typeof cell.value !== "string") {
          issue(name, n, key, "Use plain text; formulas, numbers and objects are rejected");
          return;
        }
        const value = cell.value.trim();
        if (value.length > 500 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))
          issue(name, n, key, "Text too long or contains unsupported control characters");
        record[key] = value;
        if (choices[key] && key !== "q9a_citizenship" && value && !choices[key].includes(value))
          issue(name, n, key, "Choose an exact template dropdown value");
      });
      if (!nonempty) return;
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(record.id || ""))
        issue(name, n, "id", "Required: 1–40 letters, digits, underscores or hyphens");
      if (table.has(record.id)) issue(name, n, "id", "Duplicate ID");
      table.set(record.id, record);
      locations[name].set(record.id, n);
    });
  }
  const requests: Request[] = [];
  const pairs = new Set<string>();
  const outputIds = new Set<string>();
  for (const [id, row] of tables.Requests) {
    const n = locations.Requests.get(id)!;
    if (outputIds.has(id.toLowerCase()))
      issue(
        "Requests",
        n,
        "id",
        "Request IDs must also be unique ignoring case for ZIP extraction"
      );
    outputIds.add(id.toLowerCase());
    const data: Record<string, string | string[] | boolean> = { q3a_sameAs2: false };
    for (const [name, ref] of [
      ["Applicants", "applicant_id"],
      ["People", "person_id"],
      ["Items", "item_id"],
    ]) {
      const source = tables[name].get(row[ref]);
      if (!source) issue("Requests", n, ref, "Missing or unknown reference ID");
      else
        for (const field of groups[name as Exclude<Sheet, "Requests">])
          data[field] = source[field] || "";
    }
    for (const field of groups.Requests) data[field] = row[field] || "";
    const key = JSON.stringify([row.applicant_id, row.person_id, row.item_id, row.q1_formType]);
    if (pairs.has(key)) issue("Requests", n, "id", "Duplicate applicant/person/item/form request");
    pairs.add(key);
    const optional = new Set([
      "q3d_otherNames",
      "q3f_ssn",
      "q7_alienNumber",
      "q8_upinNumber",
      "q9b_birthState",
      "q4a_firearmType_other",
      "q9a_citizenship_other",
      "q9c_birthCountry_other",
    ]);
    for (const field of Object.values(groups).flat()) {
      if (!optional.has(field) && !data[field])
        issue("Requests", n, field, "Required input is blank");
    }
    for (const [parent, other] of [
      ["q4a_firearmType", "q4a_firearmType_other"],
      ["q9c_birthCountry", "q9c_birthCountry_other"],
    ]) {
      if (data[parent] === "OTHER" && !data[other])
        issue("Requests", n, other, "Required when OTHER is selected");
      if (data[parent] !== "OTHER" && data[other])
        issue("Requests", n, other, "Remove inapplicable other value");
    }
    const citizenship = String(data.q9a_citizenship)
      .split(";")
      .map((v) => v.trim());
    if (
      citizenship.some((v) => !["USA", "OTHER"].includes(v)) ||
      new Set(citizenship).size !== citizenship.length
    )
      issue("Requests", n, "q9a_citizenship", "Use USA, OTHER, or USA;OTHER");
    data.q9a_citizenship = citizenship;
    if (citizenship.includes("OTHER") !== Boolean(data.q9a_citizenship_other))
      issue("Requests", n, "q9a_citizenship_other", "Provide country only when OTHER is selected");
    if (data.q9c_birthCountry === "USA" && !data.q9b_birthState)
      issue("Requests", n, "q9b_birthState", "Required for USA birth");
    if (
      data.q8_hasUpin === "YES"
        ? !/^[A-Z0-9]{8}$/.test(String(data.q8_upinNumber))
        : Boolean(data.q8_upinNumber)
    )
      issue(
        "Requests",
        n,
        "q8_upinNumber",
        "YES requires an 8-character UPIN; otherwise leave blank"
      );
    if (
      data.q6m1_nonimmigrant === "NO"
        ? data.q6m2_exception !== "N/A"
        : !["YES", "NO"].includes(String(data.q6m2_exception))
    )
      issue("Requests", n, "q6m2_exception", "Use N/A when 6m1 is NO; otherwise YES or NO");
    for (const field of ["q3g_dob", "certificationDate"]) {
      const value = String(data[field]);
      const date = new Date(value + "T00:00:00Z");
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value ||
        date > new Date()
      )
        issue("Requests", n, field, "Use a real, non-future YYYY-MM-DD date");
    }
    if (
      !/^[\d ()+-]{10,25}$/.test(String(data.q3b_telephone)) ||
      String(data.q3b_telephone).replace(/\D/g, "").length !== 10
    )
      issue("Requests", n, "q3b_telephone", "Enter a 10-digit phone number");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.q3c_email)))
      issue("Requests", n, "q3c_email", "Invalid email format");
    if (data.q3f_ssn && !/^(\d{9}|\d{3}-\d{2}-\d{4})$/.test(String(data.q3f_ssn)))
      issue("Requests", n, "q3f_ssn", "Optional SSN must contain 9 digits");
    const lineLimits: Record<string, number> = {
      q2_address: 2,
      q3a_homeAddress: 7,
      q4b_address: 2,
      q5_address: 2,
      q3d_otherNames: 2,
    };
    for (const [field, value] of Object.entries(data)) {
      if (typeof value === "string" && value.split(/\r?\n/).length > (lineLimits[field] ?? 1))
        issue("Requests", n, field, "Too many lines for the PDF field");
    }
    requests.push({ id, row: n, data: data as NFAFormData });
  }
  if (!requests.length) issue("Requests", 2, "id", "Add at least one request");
  return { issues, requests };
}

export async function generateBatch(
  result: Validation,
  render: (data: NFAFormData) => Promise<Uint8Array>,
  separateCopies = false
): Promise<Uint8Array> {
  if (result.issues.length || !result.requests.length)
    throw new Error("Fix validation errors before generating.");
  const files: Record<string, Uint8Array> = Object.create(null);
  const manifest = [];
  for (const request of result.requests) {
    // IDs are validated, unique, and do not expose names or serials in filenames.
    const filename = `5320.23-${request.id}.pdf`;
    const pdf = await render(request.data);
    const names: string[] = [];
    if (separateCopies) {
      for (const [copy, bytes] of Object.entries(splitPDFCopies(pdf))) {
        const name = `${copy}/5320.23-${request.id}-${copy}.pdf`;
        files[name] = bytes;
        names.push(name);
      }
    } else {
      files[filename] = pdf;
      names.push(filename);
    }
    manifest.push({
      request_id: request.id,
      source_row: request.row,
      filename: separateCopies ? undefined : filename,
      filenames: separateCopies ? names : undefined,
      status: request.data.signature ? "signature-applied-review-required" : "unsigned-draft",
      certification_date: request.data.certificationDate,
    });
  }
  files["manifest.json"] = strToU8(
    JSON.stringify(
      {
        schema_version: 1,
        generated_at: new Date().toISOString(),
        review:
          "Review all fields, signature placement, certification dates and photograph before manual submission.",
        forms: manifest,
      },
      null,
      2
    )
  );
  return zipSync(files, { level: 1 });
}
