import ExcelJS from "exceljs";
import { createTemplate } from "../src/batch";
import { choices, groups } from "../src/batch-schema";
export async function fixture() {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load((await createTemplate()).buffer as ArrayBuffer);
  const records: Record<string, Record<string, string>> = {
    Applicants: {
      id: "trust1",
      q2_fullName: "EXAMPLE TEST TRUST",
      q2_address: "100 EXAMPLE LANE\nANYTOWN, VA 22000",
    },
    People: {
      id: "person1",
      q3a_fullName: "ALEX EXAMPLE",
      q3a_homeAddress: "200 SAMPLE ROAD\nANYTOWN, VA 22000",
      q3b_telephone: "2025550100",
      q3c_email: "alex@example.invalid",
      q3g_dob: "1980-01-02",
      q3h_ethnicity: "NOT HISPANIC OR LATINO",
      q3i_race: "WHITE",
      q6m2_exception: "N/A",
      q8_hasUpin: "NO",
      q9a_citizenship: "USA",
      q9b_birthState: "VIRGINIA",
      q9c_birthCountry: "USA",
    },
    Items: {
      id: "item1",
      q4a_firearmType: "SILENCER",
      q4b_name: "FICTIONAL MAKER",
      q4b_address: "300 TEST STREET\nANYTOWN, VA 22000",
      q4c_model: "EXAMPLE MODEL",
      q4d_caliber: "9 MM",
      q4e_serial: "000TEST01",
    },
    Requests: {
      id: "request1",
      applicant_id: "trust1",
      person_id: "person1",
      item_id: "item1",
      q1_formType: "ATF FORM 4",
      q5_agencyName: "EXAMPLE AGENCY",
      q5_officialName: "JORDAN SAMPLE",
      q5_officialTitle: "SHERIFF",
      q5_address: "400 SAMPLE STREET\nANYTOWN, VA 22000",
      certificationDate: "2026-01-02",
    },
  };
  for (const field of groups.People)
    if (field.startsWith("q6") && field !== "q6m2_exception") records.People[field] = "NO";
  for (const [name, record] of Object.entries(records)) {
    const sheet = workbook.getWorksheet(name)!;
    sheet.getRow(1).eachCell((cell, col) => {
      sheet.getCell(2, col).value = record[String(cell.value)] || "";
    });
  }
  return workbook;
}
export async function bytes(workbook: ExcelJS.Workbook): Promise<ArrayBuffer> {
  return (await workbook.xlsx.writeBuffer()).buffer as ArrayBuffer;
}
export function set(
  workbook: ExcelJS.Workbook,
  sheet: string,
  field: string,
  value: ExcelJS.CellValue
) {
  const ws = workbook.getWorksheet(sheet)!;
  ws.getRow(1).eachCell((cell, col) => {
    if (cell.value === field) ws.getCell(2, col).value = value;
  });
}
export { choices };
