/**
 * Builds the "Personal Details Form / वैयक्तिक तपशील फॉर्म" PDF in the browser, without any library:
 * each A4 page is drawn on a canvas (the browser shapes Marathi / Devanagari text correctly), then the
 * pages are written into a minimal PDF as JPEG images. Nothing leaves the browser until the form is submitted.
 */

export type PdfBlock =
  | { type: "section"; title: string }
  | { type: "subheading"; title: string }
  | { type: "fields"; rows: [string, string][] }
  | { type: "paragraph"; text: string; bold?: boolean }
  | { type: "check"; checked: boolean; note?: string; title: string; text: string }
  | { type: "signature"; name: string; date: string };

// A4 at 150 dpi.
const W = 1240;
const H = 1754;
const M = 90;
const FONT = `"Segoe UI", "Nirmala UI", "Noto Sans Devanagari", Mangal, system-ui, sans-serif`;
const NAVY = "#123b5c";
const MUTED = "#5b6473";
const LINE = "#d9dee5";

type Ctx = CanvasRenderingContext2D;

function font(ctx: Ctx, size: number, weight: 400 | 600 | 700 = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`;
}

/** Splits text into lines that fit `width` (breaks long words too). */
function wrap(ctx: Ctx, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      if (ctx.measureText(word).width <= width) line = word;
      else {
        // A single word wider than the column: cut it.
        let part = "";
        for (const ch of word) {
          if (ctx.measureText(part + ch).width > width) {
            out.push(part);
            part = ch;
          } else part += ch;
        }
        line = part;
      }
    }
    out.push(line);
  }
  return out;
}

class Pager {
  pages: HTMLCanvasElement[] = [];
  ctx!: Ctx;
  y = 0;
  constructor(private title: string, private subtitle: string) {
    this.newPage();
  }
  newPage() {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "top";
    font(ctx, 30, 700);
    ctx.fillStyle = NAVY;
    ctx.fillText(this.title, M, 60);
    font(ctx, 19);
    ctx.fillStyle = MUTED;
    ctx.fillText(this.subtitle, M, 102);
    ctx.fillStyle = NAVY;
    ctx.fillRect(M, 136, W - 2 * M, 3);
    this.pages.push(c);
    this.ctx = ctx;
    this.y = 160;
  }
  /** Starts a new page if `h` more pixels don't fit. */
  need(h: number) {
    if (this.y + h > H - 110) this.newPage();
  }
}

function drawBlock(p: Pager, b: PdfBlock) {
  const width = W - 2 * M;
  const ctx = () => p.ctx;
  switch (b.type) {
    case "section": {
      p.need(120);
      p.y += 14;
      ctx().fillStyle = "#eef3f8";
      ctx().fillRect(M, p.y, width, 46);
      ctx().fillStyle = NAVY;
      ctx().fillRect(M, p.y, 6, 46);
      font(ctx(), 23, 700);
      ctx().fillText(b.title, M + 20, p.y + 10);
      p.y += 62;
      return;
    }
    case "subheading": {
      p.need(90);
      font(ctx(), 20, 700);
      ctx().fillStyle = "#1d6fb8";
      for (const l of wrap(ctx(), b.title, width)) {
        ctx().fillText(l, M, p.y);
        p.y += 28;
      }
      ctx().fillStyle = LINE;
      ctx().fillRect(M, p.y + 2, width, 1);
      p.y += 14;
      return;
    }
    case "paragraph": {
      font(ctx(), 18, b.bold ? 700 : 400);
      const lines = wrap(ctx(), b.text, width);
      for (const l of lines) {
        p.need(28);
        font(ctx(), 18, b.bold ? 700 : 400);
        ctx().fillStyle = "#222";
        ctx().fillText(l, M, p.y);
        p.y += 27;
      }
      p.y += 10;
      return;
    }
    case "fields": {
      const col = (width - 30) / 2;
      for (let i = 0; i < b.rows.length; i += 2) {
        const cells = b.rows.slice(i, i + 2).map(([label, value]) => {
          font(ctx(), 16);
          const ll = wrap(ctx(), label, col);
          font(ctx(), 19, 600);
          const vl = wrap(ctx(), value || "—", col);
          return { ll, vl, h: ll.length * 22 + vl.length * 26 + 14 };
        });
        const h = Math.max(...cells.map((c) => c.h));
        p.need(h);
        cells.forEach((c, j) => {
          const x = M + j * (col + 30);
          let y = p.y;
          font(ctx(), 16);
          ctx().fillStyle = MUTED;
          for (const l of c.ll) {
            ctx().fillText(l, x, y);
            y += 22;
          }
          font(ctx(), 19, 600);
          ctx().fillStyle = "#111";
          for (const l of c.vl) {
            ctx().fillText(l, x, y);
            y += 26;
          }
        });
        p.y += h;
        ctx().fillStyle = "#eef0f3";
        ctx().fillRect(M, p.y - 6, width, 1);
      }
      p.y += 8;
      return;
    }
    case "check": {
      font(ctx(), 19, 700);
      const tl = wrap(ctx(), b.title, width - 80);
      font(ctx(), 17);
      const xl = wrap(ctx(), b.text + (b.note ? ` (${b.note})` : ""), width - 80);
      const h = tl.length * 27 + xl.length * 25 + 30;
      p.need(h + 12);
      ctx().fillStyle = b.checked ? "#e6f7ee" : "#f1f4f8";
      ctx().fillRect(M, p.y, width, h);
      ctx().strokeStyle = b.checked ? "#58c08a" : "#c9d2dd";
      ctx().lineWidth = 2;
      ctx().strokeRect(M, p.y, width, h);
      // Checkbox
      const bx = M + 22;
      const by = p.y + 18;
      ctx().fillStyle = b.checked ? "#1d6fb8" : "#ffffff";
      ctx().fillRect(bx, by, 28, 28);
      ctx().strokeStyle = b.checked ? "#1d6fb8" : "#8a94a3";
      ctx().strokeRect(bx, by, 28, 28);
      if (b.checked) {
        ctx().strokeStyle = "#ffffff";
        ctx().lineWidth = 4;
        ctx().beginPath();
        ctx().moveTo(bx + 6, by + 15);
        ctx().lineTo(bx + 12, by + 21);
        ctx().lineTo(bx + 23, by + 8);
        ctx().stroke();
      }
      let y = p.y + 14;
      font(ctx(), 19, 700);
      ctx().fillStyle = "#16324f";
      for (const l of tl) {
        ctx().fillText(l, M + 70, y);
        y += 27;
      }
      font(ctx(), 17);
      ctx().fillStyle = "#333";
      for (const l of xl) {
        ctx().fillText(l, M + 70, y);
        y += 25;
      }
      p.y += h + 14;
      return;
    }
    case "signature": {
      p.need(190);
      p.y += 30;
      font(ctx(), 18);
      ctx().fillStyle = "#222";
      ctx().fillText(`Date / दिनांक: ${b.date}`, M, p.y);
      ctx().fillText("Place / ठिकाण: ____________________", M, p.y + 40);
      const sx = W - M - 420;
      ctx().fillStyle = "#222";
      ctx().fillRect(sx, p.y + 70, 420, 2);
      font(ctx(), 18, 600);
      ctx().fillText(b.name, sx, p.y + 82);
      font(ctx(), 16);
      ctx().fillStyle = MUTED;
      ctx().fillText("Candidate signature / उमेदवाराची स्वाक्षरी", sx, p.y + 110);
      p.y += 160;
      return;
    }
  }
}

const enc = new TextEncoder();

/** Minimal PDF 1.4 writer: one full-page JPEG per page. */
function writePdf(pages: { jpeg: Uint8Array; w: number; h: number }[], title: string): Blob {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const b = typeof part === "string" ? enc.encode(part) : part;
    chunks.push(b);
    length += b.byteLength;
  };
  const obj = (n: number, body: () => void) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
    body();
    push("\nendobj\n");
  };
  const PW = 595.28;
  const PH = 841.89;
  const n = pages.length;
  const pageId = (i: number) => 4 + i * 3;
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] >>`));
  const safeTitle = title.replace(/[^\x20-\x7E]/g, "").replace(/[()\\]/g, "");
  obj(3, () => push(`<< /Title (${safeTitle}) /Producer (Resource Data) /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)}) >>`));
  pages.forEach((pg, i) => {
    const id = pageId(i);
    const content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
    obj(id, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`));
    obj(id + 1, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(id + 2, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpeg.byteLength} >>\nstream\n`);
      push(pg.jpeg);
      push("\nendstream");
    });
  });
  const size = 4 + n * 3;
  const xref = length;
  push(`xref\n0 ${size}\n0000000000 65535 f \n`);
  for (let i = 1; i < size; i++) push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}

export async function renderFormPdf(opts: { title: string; subtitle: string; blocks: PdfBlock[]; fileTitle: string }): Promise<Blob> {
  await document.fonts?.ready;
  const pager = new Pager(opts.title, opts.subtitle);
  for (const b of opts.blocks) drawBlock(pager, b);
  const total = pager.pages.length;
  const pages: { jpeg: Uint8Array; w: number; h: number }[] = [];
  for (const [i, c] of pager.pages.entries()) {
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = LINE;
    ctx.fillRect(M, H - 80, W - 2 * M, 1);
    font(ctx, 15);
    ctx.fillStyle = MUTED;
    ctx.textBaseline = "top";
    ctx.fillText(opts.fileTitle, M, H - 66);
    const label = `Page ${i + 1} of ${total}`;
    ctx.fillText(label, W - M - ctx.measureText(label).width, H - 66);
    const blob = await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("Could not draw the page"))), "image/jpeg", 0.88));
    pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: W, h: H });
  }
  return writePdf(pages, opts.fileTitle);
}

/**
 * Reads the filled-in form, step by step, as it appears on screen: every labelled field with its shown value
 * (the option text for dropdowns, the file name for uploads). The full Aadhaar number is masked.
 */
export function collectFormBlocks(form: HTMLFormElement, steps: readonly { title: string }[], count: number): PdfBlock[] {
  const blocks: PdfBlock[] = [];
  const labelFor = (el: Element): string => {
    if (el.id) {
      const l = form.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l) return (l.textContent ?? "").replace(/\*$/, "").trim();
    }
    return (el.closest("fieldset")?.querySelector("legend")?.textContent ?? el.getAttribute("aria-label") ?? "").replace(/\*$/, "").trim();
  };
  for (let i = 0; i < count; i++) {
    const panel = form.querySelector(`[data-step="${i}"]`);
    if (!panel) continue;
    blocks.push({ type: "section", title: `${i + 1}. ${steps[i]!.title}` });
    let rows: [string, string][] = [];
    const flush = () => {
      if (rows.length) blocks.push({ type: "fields", rows });
      rows = [];
    };
    const seenRadio = new Set<string>();
    for (const el of panel.querySelectorAll<HTMLElement>("h3, input, select, textarea")) {
      if (el.tagName === "H3") {
        flush();
        blocks.push({ type: "subheading", title: el.textContent ?? "" });
        continue;
      }
      const f = el as HTMLInputElement;
      if (f.type === "checkbox" || f.type === "submit") continue;
      if (f.tagName === "SELECT" && f.getAttribute("aria-label")?.startsWith("Add to ")) continue; // chips picker
      let label = labelFor(f);
      let value = "";
      if (f.type === "radio") {
        if (seenRadio.has(f.name)) continue;
        seenRadio.add(f.name);
        value = panel.querySelector<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(f.name)}"]:checked`)?.value ?? "";
      } else if (f.type === "hidden") {
        const picker = form.querySelector(`select#${CSS.escape(f.name)}`);
        if (!picker) continue;
        label = labelFor(picker);
        value = f.value.split(",").filter(Boolean).join(", ");
      } else if (f.type === "file") {
        const name = f.files?.[0]?.name ?? f.dataset.savedFile;
        value = name ? "Attached: " + name : "";
      } else if (f.tagName === "SELECT") {
        const s = f as unknown as HTMLSelectElement;
        value = s.value ? (s.selectedOptions[0]?.text ?? s.value) : "";
      } else {
        value = f.value;
      }
      if (f.name === "aadhaarNo") {
        const last4 = value ? value.replace(/\s+/g, "").slice(-4) : f.dataset.savedAadhaar;
        value = last4 ? "XXXX XXXX " + last4 : "";
      }
      if (!label) continue;
      rows.push([label, value.trim()]);
    }
    flush();
  }
  return blocks;
}
