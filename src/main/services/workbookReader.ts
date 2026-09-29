import fs from "node:fs/promises";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";

const SPREADSHEET_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

/** ExcelJS expects unprefixed SpreadsheetML tags, although prefixes are valid in Excel. */
export async function readWorkbook(filePath: string): Promise<ExcelJS.Workbook> {
  const bytes = await fs.readFile(filePath);
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Uint8Array.from(bytes).buffer);
    return workbook;
  } catch (originalError) {
    const zip = await JSZip.loadAsync(bytes);
    let changed = false;
    for (const entry of Object.values(zip.files)) {
      // ExcelJS indexes tables by their relative relationship target.
      if (/^xl\/worksheets\/_rels\/[^/]+\.rels$/.test(entry.name)) {
        const document = new DOMParser().parseFromString((await entry.async("string")).replace(/^\uFEFF/, ""), "application/xml");
        let partChanged = false;
        for (const rel of Array.from(document.getElementsByTagNameNS("http://schemas.openxmlformats.org/package/2006/relationships", "Relationship"))) {
          const target = rel.getAttribute("Target") ?? "";
          if (rel.getAttribute("TargetMode") !== "External" && /^\/xl\/tables\/[^/]+\.xml$/.test(target)) {
            rel.setAttribute("Target", target.replace(/^\/xl\//, "../"));
            partChanged = true;
          }
        }
        if (partChanged) {
          zip.file(entry.name, new XMLSerializer().serializeToString(document));
          changed = true;
        }
        continue;
      }
      if (entry.dir || !/^xl\/.*\.xml$/.test(entry.name)) continue;
      const xml = (await entry.async("string")).replace(/^\uFEFF/, "");
      if (!xml.includes(SPREADSHEET_NS)) continue;
      const document = new DOMParser().parseFromString(xml, "application/xml");
      const elements = Array.from(document.getElementsByTagNameNS(SPREADSHEET_NS, "*"));
      let partChanged = false;
      for (const element of elements) {
        if (!element.prefix) continue;
        const replacement = document.createElementNS(SPREADSHEET_NS, element.localName!);
        for (const attribute of Array.from(element.attributes)) {
          // The serializer supplies the correct default namespace for the renamed tag.
          if (attribute.name !== "xmlns") {
            replacement.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value);
          }
        }
        while (element.firstChild) replacement.appendChild(element.firstChild);
        element.parentNode!.replaceChild(replacement, element);
        partChanged = true;
      }
      if (partChanged) {
        zip.file(entry.name, new XMLSerializer().serializeToString(document));
        changed = true;
      }
    }
    if (!changed) throw originalError;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await zip.generateAsync({ type: "arraybuffer" }));
    return workbook;
  }
}
