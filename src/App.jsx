import React, { useState } from "react";
import * as XLSX from "xlsx";
import PptxGenJS from "pptxgenjs";
import {
  Document, Packer, Paragraph, TextRun,
  AlignmentType, HeadingLevel, PageBreak,
  BorderStyle, Table, TableRow, TableCell,
  WidthType, ShadingType
} from "docx";
import "./styles.css";
import { toCamelCase } from "./utils/camelCase";

export default function App() {
  const [classes, setClasses] = useState({});
  const [errors, setErrors] = useState([]);
  const [activeTab, setActiveTab] = useState(null);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]];

        const raw = XLSX.utils.sheet_to_json(sheet, { defval: "" });

        if (raw.length === 0) throw new Error("Empty file");

        const grouped = {};
        const errs = [];

        raw.forEach((row, index) => {
          const name = row.Name || row.name || row["NAME"];
          const cls = row.Class || row.class || row["CLASS"];

          const cleanName = name?.toString().trim();
          const cleanClass = cls?.toString().trim();

          if (!cleanName || !cleanClass) {
            errs.push(`Row ${index + 2}: Missing Name or Class`);
            return;
          }

          if (!grouped[cleanClass]) grouped[cleanClass] = [];

          if (!grouped[cleanClass].includes(cleanName)) {
            grouped[cleanClass].push(cleanName);
          } else {
            errs.push(`Duplicate: ${cleanName} (${cleanClass})`);
          }
        });

        setClasses(grouped);
        setErrors(errs);
        setActiveTab(Object.keys(grouped)[0] || null);
      } catch (err) {
        console.error(err);
        setErrors(["Failed to parse file. Ensure headers are Name and Class."]);
      }
    };

    reader.readAsArrayBuffer(file);
  };

  const generatePPT = () => {
    const pptx = new PptxGenJS();

    Object.entries(classes).forEach(([cls, students]) => {
      const slide = pptx.addSlide();

      slide.addText("Seating Plan for " + cls, {
        x: 0,
        y: 0.3,
        w: "100%",
        align: "center",
        fontSize: 24,
        bold: true,
      });

      const ROWS = 5;
      const COLS = 6;
      const ROW_H = 0.45; // row height in inches
      const TABLE_Y = 1.3;
      const TABLE_H = ROWS * ROW_H;
      const LABEL_H = 0.3;
      const LABEL_GAP = 0.05;

      const sorted = [...students].sort((a, b) => a.localeCompare(b));

      const table = Array.from({ length: ROWS }, () =>
        Array(COLS).fill({ text: "" }),
      );

      for (let i = 0; i < sorted.length; i++) {
        const col = Math.floor(i / ROWS);
        const isReverse = col % 2 === 1;
        const row = isReverse ? ROWS - 1 - (i % ROWS) : i % ROWS;
        const name = sorted[i] || "";
        table[row][col] = { text: name ? toCamelCase(name) : "" };
      }

      // FRONT label — just above the table
      slide.addText("▼  FRONT  ▼", {
        x: 0.5,
        y: TABLE_Y - LABEL_H - LABEL_GAP,
        w: 9,
        h: LABEL_H,
        align: "center",
        fontSize: 11,
        bold: true,
        color: "FFFFFF",
        fill: { color: "222222" },
      });

      slide.addTable(table, {
        x: 0.5,
        y: TABLE_Y,
        w: 9,
        rowH: ROW_H,
        border: { pt: 1, color: "000000" },
      });

      // BACK label — just below the table
      const SLIDE_H = 5.63;
      const BOTTOM_GAP = 0.2;

      slide.addText("▲  BACK  ▲", {
        x: 0.5,
        y: SLIDE_H - LABEL_H - BOTTOM_GAP,
        w: 9,
        h: LABEL_H,
        align: "center",
        fontSize: 11,
        bold: true,
        color: "FFFFFF",
        fill: { color: "222222" },
      });
    });

    pptx.writeFile({ fileName: "class-list.pptx" });
  };

  const downloadClassList = async () => {
    const tableWidth = 9026;
    const snWidth = 780;
    const remaining = tableWidth - snWidth;
    const nameWidth = Math.round(remaining * 0.75);
    const sigWidth = remaining - nameWidth;

    const border = { style: BorderStyle.SINGLE, size: 1, color: "000000" };
    const borders = { top: border, bottom: border, left: border, right: border };
    const headerBorders = { top: border, bottom: border, left: border, right: border };

    const children = [];

    const classNames = Object.keys(classes);

    classNames.forEach((className, index) => {
      const students = classes[className];
      const sorted = [...students].sort((a, b) => a.localeCompare(b));

      if (index > 0) {
        children.push(new Paragraph({ children: [new PageBreak()] }));
      }

      children.push(new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [
          new TextRun({ text: `Class: ${className}`, bold: true, size: 36, font: "Arial", color: "1A3A5C" })
        ]
      }));

      children.push(new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: [
          new TextRun({ text: `Total Students: ${sorted.length}`, size: 22, font: "Arial", italics: true, color: "555555" })
        ]
      }));

      const headerRow = new TableRow({
        tableHeader: true,
        children: [
          new TableCell({
            borders: headerBorders,
            width: { size: snWidth, type: WidthType.DXA },
            shading: { fill: "D5E8F0", type: ShadingType.CLEAR },
            margins: { top: 60, bottom: 60, left: 60, right: 60 },
            children: [new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: "S/N", bold: true, size: 22, font: "Arial" })]
            })]
          }),
          new TableCell({
            borders: headerBorders,
            width: { size: nameWidth, type: WidthType.DXA },
            shading: { fill: "D5E8F0", type: ShadingType.CLEAR },
            margins: { top: 60, bottom: 60, left: 120, right: 120 },
            children: [new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: "Name", bold: true, size: 28, font: "Arial" })]
            })]
          }),
          new TableCell({
            borders: headerBorders,
            width: { size: sigWidth, type: WidthType.DXA },
            shading: { fill: "D5E8F0", type: ShadingType.CLEAR },
            margins: { top: 60, bottom: 60, left: 120, right: 120 },
            children: [new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: "Signature", bold: true, size: 28, font: "Arial" })]
            })]
          })
        ]
      });

      const dataRows = sorted.map((name, i) =>
        new TableRow({
          children: [
            new TableCell({
              borders,
              width: { size: snWidth, type: WidthType.DXA },
              margins: { top: 40, bottom: 40, left: 60, right: 60 },
              children: [new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: `${i + 1}`, size: 28, font: "Arial" })]
              })]
            }),
            new TableCell({
              borders,
              width: { size: nameWidth, type: WidthType.DXA },
              margins: { top: 40, bottom: 40, left: 120, right: 120 },
              children: [new Paragraph({
                children: [new TextRun({ text: name, size: 28, font: "Arial" })]
              })]
            }),
            new TableCell({
              borders,
              width: { size: sigWidth, type: WidthType.DXA },
              margins: { top: 40, bottom: 40, left: 120, right: 120 },
              children: [new Paragraph({ children: [] })]
            })
          ]
        })
      );

      children.push(new Table({
        width: { size: tableWidth, type: WidthType.DXA },
        columnWidths: [snWidth, nameWidth, sigWidth],
        rows: [headerRow, ...dataRows]
      }));
    });

    const doc = new Document({
      styles: {
        default: { document: { run: { font: "Arial", size: 28 } } },
        paragraphStyles: [
          {
            id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
            run: { size: 36, bold: true, font: "Arial", color: "1A3A5C" },
            paragraph: { spacing: { before: 240, after: 80 }, outlineLevel: 0, alignment: AlignmentType.CENTER }
          }
        ]
      },
      sections: [{
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 720, right: 720, bottom: 720, left: 720 }
          }
        },
        children
      }]
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "class-list.docx";
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadTemplate = () => {
    const wb = XLSX.utils.book_new();
    const data = [
      { Name: "John Doe", Class: "IT2301" },
      { Name: "Jane Tan", Class: "IT2301" },
    ];
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "student-template.xlsx");
  };

  return (
    <div>
      <h1>Exam Seating Plan Generator</h1>
      <div className="instructions">
        <h2>Instructions</h2>
        <ol>
          <li>
            Download the template file using the{" "}
            <strong>Download Template</strong> button.
          </li>
          <li>
            Fill in the student names and classes in the template. Each row must
            have a <strong>Name</strong> and a <strong>Class</strong>.
          </li>
          <li>
            Upload the filled template using the <strong>Choose File</strong>{" "}
            button.
          </li>
          <li>Review the students per class in the tabs below.</li>
          <li>
            Click <strong>Generate PowerPoint</strong> to download the class
            list slides.
          </li>
        </ol>
      </div>
      <button className="template-btn" onClick={downloadTemplate}>
        Download Template
      </button>
      <input
        className="template-btn"
        type="file"
        accept=".xlsx,.csv"
        onChange={handleFileUpload}
      />

      {errors.length > 0 && (
        <div className="error-messages">
          {errors.map((e, i) => (
            <div key={i}>{e}</div>
          ))}
        </div>
      )}

      {Object.keys(classes).length > 0 && (
        <>
          <div
            className="tab-container"
            style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}
          >
            {Object.keys(classes).map((cls) => (
              <button
                key={cls}
                className={`tab-btn ${activeTab === cls ? "active" : ""}`}
                onClick={() => setActiveTab(cls)}
              >
                {cls} ({classes[cls].length})
              </button>
            ))}
          </div>

          {activeTab && (
            <div style={{ overflowY: "auto" }}>
              <table className="student-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Class</th>
                  </tr>
                </thead>
                <tbody>
                  {classes[activeTab].map((name, i) => (
                    <tr key={i}>
                      <td>{name}</td>
                      <td>{activeTab}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <button className="generate-btn" onClick={generatePPT}>
            Generate PowerPoint
          </button>

          <button
            className="generate-btn"
            style={{ marginLeft: "12px", backgroundColor: "#28a745" }}
            onClick={downloadClassList}
          >
            Download Class List (.docx)
          </button>
        </>
      )}
    </div>
  );
}
