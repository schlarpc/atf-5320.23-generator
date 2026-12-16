import * as mupdf from "mupdf";
import { Signature, Encoding, Format } from "autopen";
import type { NFAFormData } from "./types";
// Special symbol to represent selected checkboxes/radio buttons
const SELECTED = Symbol("SELECTED");

// Helper function to ensure strings are uppercase
function normalizeString(value: string | undefined): string | undefined {
  return value ? value.toUpperCase() : value;
}

// Helper function to parse date strings as local dates to avoid timezone issues
function parseLocalDate(dateString: string): Date {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day); // month is 0-indexed
}

// Helper function to sanitize filename components
function sanitizeFilenameComponent(str: string): string {
  return str
    .trim()
    .replace(/\s+/g, "_") // Replace spaces with underscores
    .replace(/[^a-zA-Z0-9_.-]/g, "") // Keep only alphanumerics, underscores, hyphens, dots
    .replace(/_{2,}/g, "_") // Collapse multiple underscores
    .replace(/^[._-]+|[._-]+$/g, "") // Remove leading/trailing separators
    .substring(0, 50); // Limit length per component
}

// Helper function to generate dynamic PDF filename
export function generateFilename(formData: NFAFormData): string {
  const components: string[] = ["5320.23"];

  // Add responsible person name
  if (formData.q3a_fullName) {
    components.push(sanitizeFilenameComponent(formData.q3a_fullName));
  }

  // Add firearm model
  if (formData.q4c_model) {
    components.push(sanitizeFilenameComponent(formData.q4c_model));
  }

  // Add firearm serial
  if (formData.q4e_serial) {
    components.push(sanitizeFilenameComponent(formData.q4e_serial));
  }

  // Add certification date
  const dateStr = formData.certificationDate
    ? formData.certificationDate
    : new Date().toISOString().split("T")[0];
  components.push(dateStr);

  return components.join("_") + ".pdf";
}

// Function to map form data to PDF widget format
export function mapFormDataToPdfFields(
  formData: NFAFormData
): Map<string, string | typeof SELECTED> {
  const fieldsToFill = new Map<string, string | typeof SELECTED>();

  // Question 1 - Form Type
  if (formData.q1_formType) {
    const formTypeMapping: Record<string, string> = {
      "ATF FORM 1": "topmostSubform[0].Page1[0].form1[0]",
      "ATF FORM 4": "topmostSubform[0].Page1[0].form4[0]",
      "ATF FORM 5": "topmostSubform[0].Page1[0].form5[0]",
    };
    const widgetName = formTypeMapping[formData.q1_formType];
    if (widgetName) {
      fieldsToFill.set(widgetName, SELECTED);
    }
  }

  // Question 2 - Applicant/Transferee
  if (formData.q2_fullName || formData.q2_address) {
    const applicantInfo = [
      normalizeString(formData.q2_fullName) || "",
      normalizeString(formData.q2_address) || "",
    ]
      .filter((x) => x)
      .join("\n");

    if (applicantInfo) {
      fieldsToFill.set("topmostSubform[0].Page1[0].applicantaddress[0]", applicantInfo);
    }
  }

  // Question 3a - Responsible Person
  if (formData.q3a_fullName || formData.q3a_homeAddress || formData.q3a_sameAs2) {
    let homeAddress = normalizeString(formData.q3a_homeAddress) || "";

    // If "SAME AS 2" is checked and address field is empty, use address from Question 2
    if (formData.q3a_sameAs2 && !homeAddress && formData.q2_address) {
      homeAddress = normalizeString(formData.q2_address) || "";
    }

    const responsibleInfo = [normalizeString(formData.q3a_fullName) || "", homeAddress]
      .filter((x) => x)
      .join("\n");

    if (responsibleInfo) {
      fieldsToFill.set("topmostSubform[0].Page1[0].responsibleaddress[0]", responsibleInfo);
    }
  }

  // Question 3b - Telephone
  if (formData.q3b_telephone) {
    fieldsToFill.set(
      "topmostSubform[0].Page1[0].telephone[0]",
      normalizeString(formData.q3b_telephone)!
    );
  }

  // Question 3c - Email
  if (formData.q3c_email) {
    fieldsToFill.set("topmostSubform[0].Page1[0].email[0]", normalizeString(formData.q3c_email)!);
  }

  // Question 3d - Other Names
  if (formData.q3d_otherNames) {
    fieldsToFill.set(
      "topmostSubform[0].Page1[0].othernames[0]",
      normalizeString(formData.q3d_otherNames)!
    );
  }

  // Question 3f - SSN
  if (formData.q3f_ssn) {
    fieldsToFill.set("topmostSubform[0].Page1[0].ssn2f[0]", normalizeString(formData.q3f_ssn)!);
  }

  // Question 3g - Date of Birth
  if (formData.q3g_dob) {
    const date = parseLocalDate(formData.q3g_dob);
    const formattedDate = `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${date.getFullYear()}`;
    fieldsToFill.set("topmostSubform[0].Page1[0].#field[24]", formattedDate);
  }

  // Question 3h - Ethnicity
  if (formData.q3h_ethnicity) {
    const ethnicityMapping: Record<string, string> = {
      "HISPANIC OR LATINO": "topmostSubform[0].Page1[0].ehl[0]",
      "NOT HISPANIC OR LATINO": "topmostSubform[0].Page1[0].nhl[0]",
    };
    const widgetName = ethnicityMapping[formData.q3h_ethnicity];
    if (widgetName) {
      fieldsToFill.set(widgetName, SELECTED);
    }
  }

  // Question 3i - Race
  if (formData.q3i_race) {
    const raceMapping: Record<string, string> = {
      "AMERICAN INDIAN OR ALASKA NATIVE": "topmostSubform[0].Page1[0].aian[0]",
      ASIAN: "topmostSubform[0].Page1[0].a[0]",
      "BLACK OR AFRICAN AMERICAN": "topmostSubform[0].Page1[0].baa[0]",
      "NATIVE HAWAIIAN OR OTHER PACIFIC ISLANDER": "topmostSubform[0].Page1[0].nhopi[0]",
      WHITE: "topmostSubform[0].Page1[0].w[0]",
    };
    const widgetName = raceMapping[formData.q3i_race];
    if (widgetName) {
      fieldsToFill.set(widgetName, SELECTED);
    }
  }

  // Question 4a - Firearm Type
  if (formData.q4a_firearmType) {
    let firearmType = normalizeString(formData.q4a_firearmType);
    if (firearmType === "OTHER" && formData.q4a_firearmType_other) {
      firearmType = normalizeString(formData.q4a_firearmType_other);
    }
    if (firearmType) {
      fieldsToFill.set("topmostSubform[0].Page1[0].firearmtype[0]", firearmType);
    }
  }

  // Question 4b - Maker/Manufacturer
  if (formData.q4b_name || formData.q4b_address) {
    // Keep the locality on line two. The template's 32-point field can
    // clip a third line when a PDF viewer regenerates form appearances.
    const addressLines = (normalizeString(formData.q4b_address) || "").split(/\r?\n/);
    const firstLine = [normalizeString(formData.q4b_name), addressLines[0]]
      .filter(Boolean)
      .join(", ");
    const makerInfo = [firstLine, ...addressLines.slice(1)].filter(Boolean).join("\n");

    if (makerInfo) {
      fieldsToFill.set("topmostSubform[0].Page1[0].importeraddress[0]", makerInfo);
    }
  }

  // Question 4c - Model
  if (formData.q4c_model) {
    fieldsToFill.set("topmostSubform[0].Page1[0].Model[0]", normalizeString(formData.q4c_model)!);
  }

  // Question 4d - Caliber
  if (formData.q4d_caliber) {
    fieldsToFill.set(
      "topmostSubform[0].Page1[0].caliber[0]",
      normalizeString(formData.q4d_caliber)!
    );
  }

  // Question 4e - Serial Number
  if (formData.q4e_serial) {
    fieldsToFill.set("topmostSubform[0].Page1[0].serial[0]", normalizeString(formData.q4e_serial)!);
  }

  // Question 5 - Law Enforcement
  if (formData.q5_agencyName) {
    fieldsToFill.set(
      "topmostSubform[0].Page1[0].TextField3[0]",
      normalizeString(formData.q5_agencyName)!
    );
  }
  if (formData.q5_officialName) {
    const officialInfo = `${normalizeString(formData.q5_officialName)}${formData.q5_officialTitle ? ", " + normalizeString(formData.q5_officialTitle) : ""}`;
    fieldsToFill.set("topmostSubform[0].Page1[0].TextField4[0]", officialInfo);
  }
  if (formData.q5_address) {
    fieldsToFill.set(
      "topmostSubform[0].Page1[0].TextField5[0]",
      normalizeString(formData.q5_address)!
    );
  }

  // Question 6 - Prohibitors
  const prohibitorMapping: Record<string, [string, string]> = {
    q6a_intent: [
      "topmostSubform[0].Page2[0].CheckBoxYes6a[0]",
      "topmostSubform[0].Page2[0].CheckBoxno6a[0]",
    ],
    q6b_sell: [
      "topmostSubform[0].Page2[0].CheckBoxYes6b[0]",
      "topmostSubform[0].Page2[0].CheckBoxno6b[0]",
    ],
    q6c_indictment: [
      "topmostSubform[0].Page2[0].CheckBoxYes1[0]",
      "topmostSubform[0].Page2[0].CheckBoxno1[0]",
    ],
    q6d_convicted: [
      "topmostSubform[0].Page2[0].CheckBoxYes2[0]",
      "topmostSubform[0].Page2[0].CheckBoxno2[0]",
    ],
    q6e_fugitive: [
      "topmostSubform[0].Page2[0].CheckBoxYes3[0]",
      "topmostSubform[0].Page2[0].CheckBoxno3[0]",
    ],
    q6f_user: [
      "topmostSubform[0].Page2[0].CheckBoxYes4[0]",
      "topmostSubform[0].Page2[0].CheckBoxno4[0]",
    ],
    q6g_mental: [
      "topmostSubform[0].Page2[0].CheckBoxYes5[0]",
      "topmostSubform[0].Page2[0].CheckBoxno5[0]",
    ],
    q6h_dishonorable: [
      "topmostSubform[0].Page2[0].CheckBoxYes6[0]",
      "topmostSubform[0].Page2[0].CheckBoxno6[0]",
    ],
    q6i_restraining: [
      "topmostSubform[0].Page2[0].CheckBoxYes7[0]",
      "topmostSubform[0].Page2[0].CheckBoxno7[0]",
    ],
    q6j_domestic: [
      "topmostSubform[0].Page2[0].CheckBoxYes8[0]",
      "topmostSubform[0].Page2[0].CheckBoxno8[0]",
    ],
    q6k_renounced: [
      "topmostSubform[0].Page2[0].CheckBoxYes9[0]",
      "topmostSubform[0].Page2[0].CheckBoxno9[0]",
    ],
    q6l_illegal: [
      "topmostSubform[0].Page2[0].CheckBoxYes10[0]",
      "topmostSubform[0].Page2[0].CheckBoxno10[0]",
    ],
    q6m1_nonimmigrant: [
      "topmostSubform[0].Page2[0].CheckBoxYes11[0]",
      "topmostSubform[0].Page2[0].CheckBoxno11[0]",
    ],
  };

  for (const [formField, [yesWidget, noWidget]] of Object.entries(prohibitorMapping)) {
    const value = formData[formField as keyof NFAFormData];
    if (value === "YES") {
      fieldsToFill.set(yesWidget, SELECTED);
    } else if (value === "NO") {
      fieldsToFill.set(noWidget, SELECTED);
    }
  }

  // Question 6m2 - Special handling for N/A option
  if (formData.q6m2_exception) {
    if (formData.q6m2_exception === "N/A") {
      fieldsToFill.set("topmostSubform[0].Page2[0].CheckBoxNA[0]", SELECTED);
    } else if (formData.q6m2_exception === "YES") {
      fieldsToFill.set("topmostSubform[0].Page2[0].CheckBoxYes12[0]", SELECTED);
    } else if (formData.q6m2_exception === "NO") {
      fieldsToFill.set("topmostSubform[0].Page2[0].CheckBoxno12[0]", SELECTED);
    }
  }

  // Question 7 - Alien Number
  if (formData.q7_alienNumber) {
    fieldsToFill.set(
      "topmostSubform[0].Page2[0].TextFieldalien[0]",
      normalizeString(formData.q7_alienNumber)!
    );
  }

  // Question 8 - UPIN
  if (formData.q8_hasUpin) {
    if (formData.q8_hasUpin === "YES") {
      fieldsToFill.set("topmostSubform[0].Page2[0].yes17[0]", SELECTED);
      if (formData.q8_upinNumber) {
        fieldsToFill.set(
          "topmostSubform[0].Page2[0].please17[0]",
          normalizeString(formData.q8_upinNumber)!
        );
      }
    } else if (formData.q8_hasUpin === "NO") {
      fieldsToFill.set("topmostSubform[0].Page2[0].no17[0]", SELECTED);
    }
  }

  // Question 9a - Citizenship
  if (formData.q9a_citizenship) {
    const citizenship = Array.isArray(formData.q9a_citizenship)
      ? formData.q9a_citizenship
      : [formData.q9a_citizenship];
    if (citizenship.includes("USA")) {
      fieldsToFill.set("topmostSubform[0].Page2[0].usacheckbox[0]", SELECTED);
    }
    if (citizenship.includes("OTHER") && formData.q9a_citizenship_other) {
      fieldsToFill.set("topmostSubform[0].Page2[0].othercountrycheckbox[0]", SELECTED);
      fieldsToFill.set(
        "topmostSubform[0].Page2[0].Othercountry[0]",
        normalizeString(formData.q9a_citizenship_other)!
      );
    }
  }

  // Question 9b - State of Birth
  if (formData.q9b_birthState) {
    fieldsToFill.set(
      "topmostSubform[0].Page2[0].statebirth[0]",
      normalizeString(formData.q9b_birthState)!
    );
  }

  // Question 9c - Country of Birth
  if (formData.q9c_birthCountry) {
    if (formData.q9c_birthCountry === "USA") {
      fieldsToFill.set("topmostSubform[0].Page2[0].statecountry[0]", "UNITED STATES OF AMERICA");
    } else if (formData.q9c_birthCountry === "OTHER" && formData.q9c_birthCountry_other) {
      fieldsToFill.set(
        "topmostSubform[0].Page2[0].statecountry[0]",
        normalizeString(formData.q9c_birthCountry_other)!
      );
    }
  }

  // Certification Date
  if (formData.certificationDate) {
    const date = parseLocalDate(formData.certificationDate);
    const formattedDate = `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${date.getFullYear()}`;
    fieldsToFill.set("topmostSubform[0].Page2[0].DateField9[0]", formattedDate);
  } else {
    // Default to today's date
    const currentDate = new Date();
    const formattedDate = `${String(currentDate.getMonth() + 1).padStart(2, "0")}/${String(currentDate.getDate()).padStart(2, "0")}/${currentDate.getFullYear()}`;
    fieldsToFill.set("topmostSubform[0].Page2[0].DateField9[0]", formattedDate);
  }

  return fieldsToFill;
}

// Helper function to get CLEO widget variant names
function getCleoWidgetVariant(name: string): string {
  return name
    .replace("Page1[0]", "Page5[0]")
    .replace("Page2[0]", "Page6[0]")
    .replace("#field[24]", "#field[22]");
}

export async function renderPDF(
  formData: NFAFormData,
  template?: ArrayBuffer
): Promise<Uint8Array> {
  const fieldsToFill = mapFormDataToPdfFields(formData);

  const response = template
    ? null
    : await fetch(
        new URL(
          "./f_5320.23_national_firearms_act_nfa_responsible_person_questionnaire.pdf",
          document.baseURI
        )
      );
  if (response && !response.ok) throw new Error("Unable to load PDF template");
  const pdfBytes = template ?? (await response!.arrayBuffer());

  const doc = mupdf.Document.openDocument(
    new Uint8Array(pdfBytes),
    "application/pdf"
  ) as mupdf.PDFDocument;

  try {
    if (!doc.isPDF()) {
      throw new Error("Downloaded file is not a valid PDF");
    }

    // Keep the editable AcroForm and its generated appearances authoritative.
    // The bundled hybrid template also contains XFA data that we do not fill.
    const acroForm = doc.getTrailer().get("Root", "AcroForm");
    acroForm.delete("XFA");
    acroForm.put("NeedAppearances", false);

    const widgets = new Map<string, mupdf.PDFWidget>();
    const pageCount = doc.countPages();

    for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
      const page = doc.loadPage(pageIndex) as mupdf.PDFPage;
      const pageWidgets = page.getWidgets();

      for (const widget of pageWidgets) {
        const fieldName = widget.getName();
        if (fieldName) {
          widgets.set(fieldName, widget);
        }
      }
    }

    const alignmentChanges: Array<[string, [number, number, number, number]]> = [
      ["topmostSubform[0].Page2[0].no17[0]", [2.5, 0, 2.5, 0]],
      ["topmostSubform[0].Page2[0].usacheckbox[0]", [1.5, 0, 1.5, 0]],
      ["topmostSubform[0].Page1[0].nhl[0]", [1, 0, 1, 0]],
      ["topmostSubform[0].Page1[0].w[0]", [1, 0, 1, 0]],
      // DOB field: expand height by 4 points total to prevent text clipping across PDF viewers
      ["topmostSubform[0].Page1[0].#field[24]", [0, -2, 0, 2]],
      // Q5 CLEO mailing address: expand height to prevent second line clipping on iOS renderers
      ["topmostSubform[0].Page1[0].TextField5[0]", [0, -4, 0, 4]],
    ];

    for (const [widgetName, rectDeltas] of alignmentChanges) {
      for (const widgetNameVariant of [widgetName, getCleoWidgetVariant(widgetName)]) {
        const widget = widgets.get(widgetNameVariant);
        if (widget) {
          const currentRect = widget.getRect();
          const newRect: mupdf.Rect = [
            currentRect[0] + rectDeltas[0],
            currentRect[1] + rectDeltas[1],
            currentRect[2] + rectDeltas[2],
            currentRect[3] + rectDeltas[3],
          ];
          widget.setRect(newRect);
          widget.update();
        }
      }
    }

    // Fix DOB field font size to prevent clipping with font substitution across OS/viewers
    // The default Helv 9pt can clip when substituted with Arial or other fonts in some viewers

    const dobWidgetNames = [
      "topmostSubform[0].Page1[0].#field[24]",
      "topmostSubform[0].Page5[0].#field[22]", // CLEO copy variant
    ];
    for (const widgetName of dobWidgetNames) {
      const widget = widgets.get(widgetName);
      if (widget) {
        // Reduce font from 9pt to 8pt for more headroom with font metric variations
        widget.setDefaultAppearance("Helv", 8, [0]);
        widget.update();
      }
    }

    for (const [widgetName, answer] of fieldsToFill) {
      for (const widgetNameVariant of [widgetName, getCleoWidgetVariant(widgetName)]) {
        const widget = widgets.get(widgetNameVariant);
        // The official CLEO copy deliberately omits the SSN and serial fields.
        if (!widget) {
          if (widgetNameVariant !== widgetName && /\.(ssn2f|serial)\[0\]$/.test(widgetName))
            continue;
          throw new Error(`Missing PDF field ${widgetNameVariant}`);
        }
        if (answer === SELECTED) {
          if (!widget.isCheckbox() && !widget.isRadioButton())
            throw new Error("Unexpected PDF field type");
          widget.toggle();
        } else if (widget.isText()) {
          if (widget.getMaxLen() > 0 && answer.length > widget.getMaxLen())
            throw new Error(`PDF field too long: ${widgetNameVariant}`);
          if (!widget.setTextValue(answer) || widget.getValue() !== answer)
            throw new Error(`PDF field rejected text: ${widgetNameVariant}`);
        } else if (widget.isChoice()) {
          if (!widget.setChoiceValue(answer))
            throw new Error(`PDF field rejected choice: ${widgetNameVariant}`);
        } else throw new Error(`Unsupported PDF field ${widgetNameVariant}`);
        widget.update();
      }
    }

    // Add signature if present
    if (formData.signature) {
      try {
        // Deserialize signature from Z85
        const signature = Signature.deserializeFromString(formData.signature, Encoding.Z85, {
          canvasWidth: 600,
          canvasHeight: 200,
        });

        // Render signature at high resolution for crisp PDF embedding
        // Use wide aspect ratio to match signature field width
        const renderWidth = 1200; // High-res rendering (wide)
        const renderHeight = 200; // High-res rendering
        const pdfWidth = 100; // Display size in PDF (points)
        const pdfHeight = 19; // Display size in PDF (points) - slightly smaller to hide white JPEG background

        const signatureSVG = signature.render(Format.SVG, {
          width: renderWidth,
          height: renderHeight,
          strokeWidth: 2,
          strokeColor: "#000000",
          spline: true,
          contentFit: true,
          contentPadding: 0.05, // 5% padding (must be in range [0, 0.5))
        });

        // Rasterize SVG to canvas
        // Use data URL instead of blob URL to avoid CSP issues
        const svgDataUrl = "data:image/svg+xml;base64," + btoa(signatureSVG);

        const img = new Image();
        img.src = svgDataUrl;
        await img.decode();

        const offscreenCanvas = new OffscreenCanvas(renderWidth, renderHeight);
        const ctx = offscreenCanvas.getContext("2d");
        if (!ctx) {
          throw new Error("Failed to get 2D context from OffscreenCanvas");
        }

        // Draw white background (JPEG doesn't support transparency)
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, renderWidth, renderHeight);

        // Draw SVG image at full resolution
        ctx.drawImage(img, 0, 0, renderWidth, renderHeight);

        // Convert to JPEG for much smaller file size (PNG was causing ~3MB PDFs)
        const jpegBlob = await offscreenCanvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
        const jpegArrayBuffer = await jpegBlob.arrayBuffer();
        const jpegBytes = new Uint8Array(jpegArrayBuffer);

        // Create mupdf Image from JPEG data
        const imageBuffer = new mupdf.Buffer(jpegBytes);
        const signatureImage = new mupdf.Image(imageBuffer);

        // Add image to PDF document
        doc.addImage(signatureImage);

        const pageCount = doc.countPages();

        // Iterate through all pages to find signature field widgets
        for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
          const page = doc.loadPage(pageIndex) as mupdf.PDFPage;
          const widgets = page.getWidgets();

          for (const widget of widgets) {
            const fieldType = widget.getFieldType();

            // Check if this is a signature field
            if (fieldType === "signature") {
              // Get the signature field's rectangle
              const sigRect = widget.getRect();
              const sigX = sigRect[0]; // Left edge
              const sigHeight = sigRect[3] - sigRect[1];

              // Position signature above the field, left-aligned
              // In PDF coords, Y increases upward, so we add to move up
              // Negative offset by field height to move it down
              const verticalOffset = -sigHeight; // Negative offset equal to sig field height
              const stampX = sigX;
              const stampY = sigRect[3] + verticalOffset; // Position relative to field top
              const stampWidth = pdfWidth;
              const stampHeight = pdfHeight;

              // Create Stamp annotation (high-res image scaled to small size)
              const stampAnnot = page.createAnnotation("Stamp");
              stampAnnot.setRect([stampX, stampY, stampX + stampWidth, stampY + stampHeight]);

              // Set the stamp image (high-res PNG will be scaled down)
              stampAnnot.setStampImage(signatureImage);

              // Make it non-editable
              stampAnnot.setFlags(
                mupdf.PDFAnnotation.IS_PRINT |
                  mupdf.PDFAnnotation.IS_LOCKED |
                  mupdf.PDFAnnotation.IS_LOCKED_CONTENTS
              );

              stampAnnot.update();
            }
          }
        }

        doc.bake(true, false); // Bake annotations, not widgets
      } catch (error) {
        throw new Error("Unable to embed signature");
      }
    }

    // Note: We need to remove in reverse order to maintain indices
    try {
      doc.deletePage(3);

      doc.deletePage(2);
    } catch (error) {
      throw new Error("Unable to remove instruction pages");
    }

    const pdfBuffer = doc.saveToBuffer();

    try {
      return new Uint8Array(pdfBuffer.asUint8Array());
    } finally {
      pdfBuffer.destroy();
    }
  } finally {
    doc.destroy();
  }
}

/** Preserve editable fields while removing the other copy's pages and field tree. */
export function splitPDFCopies(bytes: Uint8Array): { ATF: Uint8Array; CLEO: Uint8Array } {
  const split = (copy: "ATF" | "CLEO"): Uint8Array => {
    const doc = mupdf.Document.openDocument(bytes, "application/pdf") as mupdf.PDFDocument;
    try {
      if (doc.countPages() !== 4) throw new Error("Expected ATF and CLEO copies");
      const kids = doc.getTrailer().get("Root", "AcroForm", "Fields", 0, "Kids");
      const keep = copy === "ATF" ? ["Page1[0]", "Page2[0]"] : ["Page5[0]", "Page6[0]"];
      for (let i = kids.length - 1; i >= 0; i--) {
        if (!keep.includes(kids.get(i, "T").asString())) kids.delete(i);
      }
      if (kids.length !== 2) throw new Error("Unexpected PDF field tree");
      for (const page of copy === "ATF" ? [3, 2] : [1, 0]) doc.deletePage(page);
      const buffer = doc.saveToBuffer("garbage=4,compress");
      try {
        return new Uint8Array(buffer.asUint8Array());
      } finally {
        buffer.destroy();
      }
    } finally {
      doc.destroy();
    }
  };
  return { ATF: split("ATF"), CLEO: split("CLEO") };
}
