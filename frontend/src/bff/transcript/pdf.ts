import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import QRCode from "qrcode";

import {
  formatAwardDate,
  type TranscriptSnapshot,
} from "@/src/components/aicte/aicte-types";

// Campus Field Notes tokens, mirrored from frontend/public/brand.css.
const pine = rgb(33 / 255, 75 / 255, 59 / 255);
const ink = rgb(28 / 255, 45 / 255, 37 / 255);
const amber = rgb(241 / 255, 196 / 255, 126 / 255);
const muted = rgb(72 / 255, 90 / 255, 80 / 255);
const paper = rgb(243 / 255, 244 / 255, 235 / 255);
const panel = rgb(252 / 255, 253 / 255, 247 / 255);
const line = rgb(203 / 255, 213 / 255, 201 / 255);

/** Built-in PDF fonts use WinAnsi. Normalize uncommon Unicode without downloading fonts. */
function safePdfText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2012-\u2015]/g, "-")
    .replace(/[\u2022\u00b7]/g, " | ")
    .replace(/[^\u0020-\u00ff\n]/g, "?");
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const words = safePdfText(text).split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (font.widthOfTextAtSize(word, size) > maxWidth) {
      if (current) {
        lines.push(current);
        current = "";
      }
      let fragment = "";
      for (const character of word) {
        const candidate = fragment + character;
        if (fragment && font.widthOfTextAtSize(candidate, size) > maxWidth) {
          lines.push(fragment);
          fragment = character;
        } else fragment = candidate;
      }
      current = fragment;
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else current = candidate;
  }
  if (current) lines.push(current);
  return lines;
}

function drawWrapped(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: PDFFont,
  size: number,
  color = ink,
  lineHeight = size * 1.4,
): number {
  const lines = wrapText(text, font, size, maxWidth);
  for (const lineText of lines) {
    page.drawText(safePdfText(lineText), { x, y, size, font, color });
    y -= lineHeight;
  }
  return y;
}

function safeFilename(value: string): string {
  return (
    value
      .replace(/[^a-z0-9-]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "student"
  );
}

export async function createTranscriptPdf(
  snapshot: TranscriptSnapshot,
  verificationUrl: string,
): Promise<Uint8Array> {
  const { ledger, issuedAt, hash } = snapshot;
  const pdf = await PDFDocument.create();
  pdf.setTitle(safePdfText("AICTE Activity Points Transcript"));
  pdf.setAuthor(safePdfText("RVCE Events"));
  pdf.setSubject(safePdfText("Verified AICTE activity point record"));
  pdf.setKeywords(["RVCE", "AICTE", "activity points", safePdfText(hash)]);

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
  });
  const qrBytes = Buffer.from(qrDataUrl.split(",")[1], "base64");
  const qr = await pdf.embedPng(qrBytes);
  let rvceLogo: PDFImage | undefined;
  let codingClubLogo: PDFImage | undefined;
  try {
    rvceLogo = await pdf.embedPng(
      await readFile(join(process.cwd(), "public/logos/rvce_logo_blush.png")),
    );
    codingClubLogo = await pdf.embedPng(
      await readFile(
        join(process.cwd(), "public/logos/coding_club_logo_blush.png"),
      ),
    );
  } catch {
    // The transcript remains usable if optional branding assets are unavailable in a deployment package.
  }

  const pageSize: [number, number] = [612, 792];
  const margin = 48;
  let page = pdf.addPage(pageSize);
  const drawPageBackground = (target: PDFPage) => {
    target.drawRectangle({ x: 0, y: 0, width: 612, height: 792, color: paper });
  };
  drawPageBackground(page);

  const fitImage = (image: PDFImage, maxWidth: number, maxHeight: number) => {
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
    return { width: image.width * scale, height: image.height * scale };
  };

  const drawHeader = (target: PDFPage, pageNumber: number) => {
    target.drawRectangle({
      x: 0,
      y: 650,
      width: 612,
      height: 142,
      color: pine,
    });
    let logoX = 612 - margin;
    if (codingClubLogo) {
      const dims = fitImage(codingClubLogo, 58, 34);
      logoX -= dims.width;
      target.drawImage(codingClubLogo, {
        x: logoX,
        y: 740 + (34 - dims.height) / 2,
        ...dims,
      });
    }
    if (rvceLogo) {
      const dims = fitImage(rvceLogo, 58, 34);
      logoX -= dims.width + 12;
      target.drawImage(rvceLogo, {
        x: logoX,
        y: 740 + (34 - dims.height) / 2,
        ...dims,
      });
    }
    target.drawText("RVCE EVENTS", {
      x: margin,
      y: 754,
      size: 9,
      font: bold,
      color: amber,
    });
    target.drawText("AICTE ACTIVITY POINTS", {
      x: margin,
      y: 716,
      size: 9,
      font: bold,
      color: amber,
    });
    target.drawText("Official student transcript", {
      x: margin,
      y: 681,
      size: 24,
      font: bold,
      color: panel,
    });
    target.drawText(
      safePdfText(`Issued ${formatAwardDate(issuedAt)}  |  Page ${pageNumber}`),
      { x: margin, y: 662, size: 8, font: regular, color: amber },
    );
  };

  drawHeader(page, 1);
  let y = 620;
  const student = ledger.student;

  page.drawText("STUDENT RECORD", {
    x: margin,
    y,
    size: 8,
    font: bold,
    color: muted,
  });
  y -= 22;
  page.drawText(safePdfText(student.name), {
    x: margin,
    y,
    size: 20,
    font: bold,
    color: ink,
  });
  y -= 20;
  const studentInfo = [
    student.usn,
    student.department,
    student.graduationYear ? `Class of ${student.graduationYear}` : undefined,
  ]
    .filter(Boolean)
    .join("  |  ");
  y =
    drawWrapped(
      page,
      studentInfo || student.email,
      margin,
      y,
      510,
      regular,
      10,
      muted,
    ) - 22;

  page.drawRectangle({
    x: margin,
    y: y - 44,
    width: 516,
    height: 68,
    color: ink,
  });
  page.drawText("VERIFIED ACTIVITY POINTS", {
    x: margin + 16,
    y: y + 1,
    size: 8,
    font: bold,
    color: amber,
  });
  page.drawText(`${ledger.totalPoints}`, {
    x: margin + 16,
    y: y - 29,
    size: 25,
    font: bold,
    color: paper,
  });
  page.drawText(`/ ${ledger.targetPoints} points required`, {
    x: margin + 77,
    y: y - 24,
    size: 11,
    font: regular,
    color: amber,
  });
  page.drawText(ledger.cleared ? "COUNSELOR CLEARED" : "CLEARANCE PENDING", {
    x: 612 - margin - 150,
    y: y - 22,
    size: 8,
    font: bold,
    color: amber,
  });
  y -= 76;

  const categories = ledger.entries.reduce<Record<string, number>>(
    (result, entry) => {
      result[entry.category] = (result[entry.category] ?? 0) + entry.points;
      return result;
    },
    {},
  );
  page.drawText("POINTS BY ACTIVITY CATEGORY", {
    x: margin,
    y,
    size: 8,
    font: bold,
    color: muted,
  });
  y -= 20;
  for (const [category, points] of Object.entries(categories).sort(
    (a, b) => b[1] - a[1],
  )) {
    page.drawText(safePdfText(category), {
      x: margin,
      y,
      size: 10,
      font: regular,
      color: ink,
    });
    page.drawText(`${points} pts`, {
      x: 612 - margin - 72,
      y,
      size: 10,
      font: bold,
      color: ink,
    });
    page.drawLine({
      start: { x: margin, y: y - 8 },
      end: { x: 612 - margin, y: y - 8 },
      thickness: 0.5,
      color: line,
    });
    y -= 22;
  }

  if (ledger.entries.length > 0) {
    const periods = new Map<string, number>();
    for (const entry of ledger.entries) {
      const campusDate = new Date(
        new Date(entry.awardedAt).getTime() + 330 * 60_000,
      );
      const period = `${campusDate.getUTCMonth() < 6 ? "Jan–Jun" : "Jul–Dec"} ${campusDate.getUTCFullYear()}`;
      periods.set(period, (periods.get(period) ?? 0) + entry.points);
    }
    if (y - 47 - periods.size * 18 < 78) {
      page = pdf.addPage(pageSize);
      drawPageBackground(page);
      drawHeader(page, pdf.getPageCount());
      y = 620;
    }
    page.drawText("POINTS BY REPORTING PERIOD (IST)", {
      x: margin,
      y,
      size: 8,
      font: bold,
      color: muted,
    });
    y -= 18;
    for (const [period, points] of periods) {
      if (y < 90) {
        page = pdf.addPage(pageSize);
        drawPageBackground(page);
        drawHeader(page, pdf.getPageCount());
        y = 620;
      }
      page.drawText(safePdfText(period), {
        x: margin,
        y,
        size: 10,
        font: regular,
        color: ink,
      });
      page.drawText(`${points} pts`, {
        x: 612 - margin - 72,
        y,
        size: 10,
        font: bold,
        color: ink,
      });
      y -= 18;
    }
  }
  if (y < 135) {
    page = pdf.addPage(pageSize);
    drawPageBackground(page);
    drawHeader(page, pdf.getPageCount());
    y = 620;
  }
  y -= 12;
  page.drawText("VERIFIED ACTIVITY LEDGER", {
    x: margin,
    y,
    size: 8,
    font: bold,
    color: muted,
  });
  y -= 17;
  const drawLedgerHeading = (target: PDFPage, top: number) => {
    target.drawRectangle({
      x: margin,
      y: top - 16,
      width: 516,
      height: 22,
      color: line,
    });
    target.drawText("ACTIVITY / ORGANIZER", {
      x: margin + 8,
      y: top - 9,
      size: 7,
      font: bold,
      color: ink,
    });
    target.drawText("DATE", {
      x: 408,
      y: top - 9,
      size: 7,
      font: bold,
      color: ink,
    });
    target.drawText("PTS", {
      x: 524,
      y: top - 9,
      size: 7,
      font: bold,
      color: ink,
    });
  };
  drawLedgerHeading(page, y);
  y -= 29;

  const startLedgerPage = () => {
    page = pdf.addPage(pageSize);
    drawPageBackground(page);
    drawHeader(page, pdf.getPageCount());
    y = 623;
    page.drawText("VERIFIED ACTIVITY LEDGER (CONTINUED)", {
      x: margin,
      y,
      size: 8,
      font: bold,
      color: muted,
    });
    y -= 17;
    drawLedgerHeading(page, y);
    y -= 29;
  };

  const entries = [...ledger.entries].sort((a, b) =>
    a.awardedAt.localeCompare(b.awardedAt),
  );
  for (const entry of entries) {
    const titleLines = wrapText(entry.eventTitle, bold, 9, 280);
    const organizerLines = wrapText(entry.clubName, regular, 8, 280);
    const rowHeight = titleLines.length * 12 + organizerLines.length * 10 + 12;
    if (y - rowHeight < 78) startLedgerPage();
    const rowTop = y;
    y = drawWrapped(
      page,
      entry.eventTitle,
      margin + 8,
      y,
      280,
      bold,
      9,
      ink,
      12,
    );
    y = drawWrapped(
      page,
      entry.clubName,
      margin + 8,
      y + 1,
      280,
      regular,
      8,
      muted,
      10,
    );
    page.drawText(formatAwardDate(entry.awardedAt), {
      x: 408,
      y: rowTop,
      size: 8,
      font: regular,
      color: ink,
    });
    page.drawText(`+${entry.points}`, {
      x: 524,
      y: rowTop,
      size: 9,
      font: bold,
      color: ink,
    });
    y -= 2;
    page.drawLine({
      start: { x: margin, y: y + 3 },
      end: { x: 612 - margin, y: y + 3 },
      thickness: 0.4,
      color: line,
    });
    y -= 10;
  }

  const verificationPage = pdf.addPage(pageSize);
  drawPageBackground(verificationPage);
  drawHeader(verificationPage, pdf.getPageCount());
  verificationPage.drawText("VERIFY THIS TRANSCRIPT", {
    x: margin,
    y: 610,
    size: 8,
    font: bold,
    color: muted,
  });
  drawWrapped(
    verificationPage,
    "Scan the QR code or open the verification address to check this issued snapshot against the RVCE Events record.",
    margin,
    585,
    335,
    regular,
    10,
    ink,
    15,
  );
  verificationPage.drawImage(qr, { x: 404, y: 438, width: 136, height: 136 });
  verificationPage.drawText("Verification hash", {
    x: margin,
    y: 520,
    size: 8,
    font: bold,
    color: muted,
  });
  drawWrapped(verificationPage, hash, margin, 504, 332, regular, 8, ink, 12);
  verificationPage.drawText("Verification address", {
    x: margin,
    y: 448,
    size: 8,
    font: bold,
    color: muted,
  });
  drawWrapped(
    verificationPage,
    verificationUrl,
    margin,
    432,
    332,
    regular,
    8,
    ink,
    12,
  );
  drawWrapped(
    verificationPage,
    "This document represents an immutable snapshot issued by RVCE Events. Public verification confirms the issue record and does not expose the student’s itemized ledger.",
    margin,
    350,
    516,
    regular,
    9,
    muted,
    14,
  );
  verificationPage.drawText("RVCE Events · Official activity record", {
    x: margin,
    y: 54,
    size: 8,
    font: regular,
    color: muted,
  });

  return pdf.save();
}

export function transcriptFilename(snapshot: TranscriptSnapshot): string {
  return `aicte-transcript-${safeFilename(snapshot.ledger.student.usn || snapshot.ledger.student.id)}.pdf`;
}
