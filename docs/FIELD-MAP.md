# Spreadsheet to PDF field map

Q-number keys match the original HTML and `NFAFormData`. Widget names below use the `Page1[0]` / `Page2[0]` suffix; full prefix is `topmostSubform[0].`. CLEO equivalents use Page5/Page6 and DOB `#field[22]`; SSN and serial are absent from CLEO. Multiple input fields can compose one PDF text field.

| Sheet      | Spreadsheet key          | ATF widget(s)                                                                             |
| ---------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| Applicants | `q2_fullName`            | `Page1[0].applicantaddress[0]`                                                            |
| Applicants | `q2_address`             | `Page1[0].applicantaddress[0]`                                                            |
| People     | `q3a_fullName`           | `Page1[0].responsibleaddress[0]`                                                          |
| People     | `q3a_homeAddress`        | `Page1[0].responsibleaddress[0]`                                                          |
| People     | `q3b_telephone`          | `Page1[0].telephone[0]`                                                                   |
| People     | `q3c_email`              | `Page1[0].email[0]`                                                                       |
| People     | `q3d_otherNames`         | `Page1[0].othernames[0]`                                                                  |
| People     | `q3f_ssn`                | `Page1[0].ssn2f[0]`                                                                       |
| People     | `q3g_dob`                | `Page1[0].#field[24]`                                                                     |
| People     | `q3h_ethnicity`          | `Page1[0].nhl[0]`                                                                         |
| People     | `q3i_race`               | `Page1[0].w[0]`                                                                           |
| People     | `q6a_intent`             | `Page2[0].CheckBoxYes6a[0]`                                                               |
| People     | `q6b_sell`               | `Page2[0].CheckBoxYes6b[0]`                                                               |
| People     | `q6c_indictment`         | `Page2[0].CheckBoxYes1[0]`                                                                |
| People     | `q6d_convicted`          | `Page2[0].CheckBoxYes2[0]`                                                                |
| People     | `q6e_fugitive`           | `Page2[0].CheckBoxYes3[0]`                                                                |
| People     | `q6f_user`               | `Page2[0].CheckBoxYes4[0]`                                                                |
| People     | `q6g_mental`             | `Page2[0].CheckBoxYes5[0]`                                                                |
| People     | `q6h_dishonorable`       | `Page2[0].CheckBoxYes6[0]`                                                                |
| People     | `q6i_restraining`        | `Page2[0].CheckBoxYes7[0]`                                                                |
| People     | `q6j_domestic`           | `Page2[0].CheckBoxYes8[0]`                                                                |
| People     | `q6k_renounced`          | `Page2[0].CheckBoxYes9[0]`                                                                |
| People     | `q6l_illegal`            | `Page2[0].CheckBoxYes10[0]`                                                               |
| People     | `q6m1_nonimmigrant`      | `Page2[0].CheckBoxYes11[0]`                                                               |
| People     | `q6m2_exception`         | `Page2[0].CheckBoxYes12[0]`                                                               |
| People     | `q7_alienNumber`         | `Page2[0].TextFieldalien[0]`                                                              |
| People     | `q8_hasUpin`             | `Page2[0].yes17[0]`                                                                       |
| People     | `q8_upinNumber`          | `Page2[0].yes17[0]`, `Page2[0].please17[0]`                                               |
| People     | `q9a_citizenship`        | `Page2[0].usacheckbox[0]`, `Page2[0].othercountrycheckbox[0]`, `Page2[0].Othercountry[0]` |
| People     | `q9a_citizenship_other`  | `Page2[0].othercountrycheckbox[0]`, `Page2[0].Othercountry[0]`                            |
| People     | `q9b_birthState`         | `Page2[0].statebirth[0]`                                                                  |
| People     | `q9c_birthCountry`       | `Page2[0].statecountry[0]`                                                                |
| People     | `q9c_birthCountry_other` | `Page2[0].statecountry[0]`                                                                |
| Items      | `q4a_firearmType`        | `Page1[0].firearmtype[0]`                                                                 |
| Items      | `q4a_firearmType_other`  | `Page1[0].firearmtype[0]`                                                                 |
| Items      | `q4b_name`               | `Page1[0].importeraddress[0]`                                                             |
| Items      | `q4b_address`            | `Page1[0].importeraddress[0]`                                                             |
| Items      | `q4c_model`              | `Page1[0].Model[0]`                                                                       |
| Items      | `q4d_caliber`            | `Page1[0].caliber[0]`                                                                     |
| Items      | `q4e_serial`             | `Page1[0].serial[0]`                                                                      |
| Requests   | `q1_formType`            | `Page1[0].form4[0]`                                                                       |
| Requests   | `q5_agencyName`          | `Page1[0].TextField3[0]`                                                                  |
| Requests   | `q5_officialName`        | `Page1[0].TextField4[0]`                                                                  |
| Requests   | `q5_officialTitle`       | `Page1[0].TextField4[0]`                                                                  |
| Requests   | `q5_address`             | `Page1[0].TextField5[0]`                                                                  |
| Requests   | `certificationDate`      | `Page2[0].DateField9[0]`                                                                  |

Q6 YES/NO choices map to their paired Yes/no widgets; 6m2 additionally supports CheckBoxNA. Ethnicity and race map to the selected named checkbox. Citizenship USA/OTHER maps to usacheckbox/othercountrycheckbox and country text. Q1 supports form1/form4/form5. See the pure mapper in `src/pdf.ts` for every branch.
