import * as XLSX from "xlsx";
import * as mammoth from "mammoth";
import * as fs from "fs";
import * as path from "path";

const DATA_DIR = path.resolve(__dirname, "..", "示范景区公开资料包");
const OUTPUT_DIR = path.resolve(__dirname, "..", "data");

async function extractDocx(filePath: string): Promise<string> {
  const result = await mammoth.extractRawText({ path: filePath });
  return result.value;
}

function extractXlsx(filePath: string): string {
  const workbook = XLSX.readFile(filePath);
  const lines: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as unknown[][];
    lines.push(`\n=== Sheet: ${sheetName} ===\n`);
    for (const row of rows) {
      const line = row.map((cell) => String(cell ?? "")).join(" | ");
      lines.push(line);
    }
  }

  return lines.join("\n");
}

async function main() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const files = fs.readdirSync(DATA_DIR);

  for (const file of files) {
    const filePath = path.join(DATA_DIR, file);
    const ext = path.extname(file).toLowerCase();
    let text: string;

    if (ext === ".docx") {
      console.log(`Extracting: ${file}`);
      text = await extractDocx(filePath);
    } else if (ext === ".xlsx") {
      console.log(`Extracting: ${file}`);
      text = extractXlsx(filePath);
    } else {
      continue;
    }

    const outName = path.basename(file, ext) + ".txt";
    const outPath = path.join(OUTPUT_DIR, outName);
    fs.writeFileSync(outPath, text, "utf-8");

    console.log(`  -> ${outName} (${text.length} chars)`);
  }

  console.log("\nDone!");
}

main().catch(console.error);