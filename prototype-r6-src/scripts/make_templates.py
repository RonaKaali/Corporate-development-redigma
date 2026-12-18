#!/usr/bin/env python3
"""Generate the two .docx templates served by prototype r6 (same Indonesian files as r5).

Content: scripts/template-content.json. Layout follows Riski's ref images
(ref-riski/template-scqa.png, ref-riski/form-identitas-proyek.png).
Output: public/templates/template-brainstorm-scqa.docx, public/templates/template-identitas-proyek.docx
Run: python3 scripts/make_templates.py  (needs python-docx)
"""
import json
from pathlib import Path

from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, Cm

ROOT = Path(__file__).resolve().parent.parent
C = json.loads((ROOT / "scripts" / "template-content.json").read_text(encoding="utf-8"))
OUT = ROOT / "public" / "templates"
OUT.mkdir(parents=True, exist_ok=True)


def new_doc(title: str) -> Document:
    doc = Document()
    doc.styles["Normal"].font.name = "Calibri"
    doc.styles["Normal"].font.size = Pt(11)
    doc.core_properties.title = title
    doc.core_properties.author = "R&D Tracker REDIGMA (prototipe)"
    return doc


def shade(cell, hex_fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill)
    tc_pr.append(shd)


def label_cell(cell, text: str) -> None:
    cell.text = ""
    r = cell.paragraphs[0].add_run(text)
    r.bold = True
    shade(cell, "EEF2F6")


def bullet_def(doc, name: str, text: str) -> None:
    p = doc.add_paragraph(style="List Bullet")
    p.add_run(name + ": ").bold = True
    p.add_run(text)


def box(doc, label: str, lines: int = 3) -> None:
    t = doc.add_table(rows=1, cols=1)
    t.style = "Table Grid"
    c = t.rows[0].cells[0]
    c.text = ""
    c.paragraphs[0].add_run(label).bold = True
    for _ in range(lines):
        c.add_paragraph("")
    doc.add_paragraph("")


def scqa() -> Path:
    s = C["scqa"]
    doc = new_doc("Template Brainstorm SCQA")
    doc.add_heading("Brainstorm SCQA", level=1)
    doc.add_paragraph(s["pengantar"])
    for b in s["bagian"]:
        bullet_def(doc, b["nama"], b["penjelasan"])

    ex = s["contoh"]
    doc.add_heading("Contoh", level=2)
    doc.add_paragraph("SCQA Framework (cara menjelaskan ke orang yang belum tahu konteks): Situation, Complication, Question, Answer")
    for k, tag in (("situation", "S"), ("complication", "C"), ("question", "Q"), ("answer", "A")):
        doc.add_paragraph(f"{tag} -> {ex[k]}")
    doc.add_paragraph("Setelah paham konteks, baru masuk ke Pyramid Principle -> jawaban, alasan, bukti.")

    py = s["piramida"]
    doc.add_heading("Pyramid Principle", level=2)
    doc.add_paragraph(py["pengantar"] + ".")
    for lap in py["lapisan"]:
        p = doc.add_paragraph(style="List Number")
        p.add_run(lap["nama"] + ": ").bold = True
        p.add_run(lap["penjelasan"])
    for a in py["aturan"]:
        doc.add_paragraph(a, style="List Bullet")
    doc.add_paragraph("Contoh piramida:")
    p = doc.add_paragraph()
    p.add_run("Jawaban: ").bold = True
    p.add_run(ex["piramida"]["jawaban"])
    doc.add_paragraph("Alasan:")
    for a in ex["piramida"]["alasan"]:
        doc.add_paragraph(a, style="List Bullet")
    doc.add_paragraph("Bukti:")
    for b in ex["piramida"]["bukti"]:
        doc.add_paragraph(b, style="List Bullet")

    doc.add_page_break()
    doc.add_heading("Isian usulan", level=1)
    for b in s["bagian"]:
        box(doc, b["nama"])
    doc.add_heading("Pyramid Principle", level=2)
    box(doc, "Jawaban utama", 2)
    box(doc, "Alasan (satu baris per alasan)", 3)
    box(doc, "Bukti / data (satu baris per bukti)", 3)
    path = OUT / "template-brainstorm-scqa.docx"
    doc.save(path)
    return path


FIELDS = [
    ("nama_proyek", "Nama proyek"),
    ("jenis_proyek", "Jenis proyek"),
    ("product_goal", "Product goal"),
    ("pic_proyek", "PIC proyek"),
    ("pengusul", "Pengusul"),
    ("divisi_terlibat", "Divisi yang terlibat"),
    ("estimasi_waktu", "Estimasi Waktu"),
    ("kebutuhan_anggaran", "Kebutuhan Anggaran"),
    ("alat_perlengkapan", "Alat/Perlengkapan"),
]
JENIS = ["Alat internal", "Sistem atau proses", "Produk jualan"]


def as_text(v) -> str:
    return ", ".join(v) if isinstance(v, list) else str(v)


def identitas_table(doc, values: dict | None) -> None:
    t = doc.add_table(rows=0, cols=2)
    t.style = "Table Grid"
    for key, label in FIELDS:
        row = t.add_row()
        row.height = Cm(1.0)
        label_cell(row.cells[0], label)
        if key == "jenis_proyek":
            chosen = values.get(key) if values else None
            row.cells[1].text = "   ".join(f"[{'x' if chosen == j else ' '}] {j}" for j in JENIS)
        else:
            row.cells[1].text = as_text(values[key]) if values else ""
        row.cells[0].width = Cm(5)
        row.cells[1].width = Cm(11)


def alur_table(doc, steps: list[str] | None) -> None:
    rows = steps or [""] * 5
    t = doc.add_table(rows=1, cols=2)
    t.style = "Table Grid"
    label_cell(t.rows[0].cells[0], "No")
    label_cell(t.rows[0].cells[1], "Langkah (urut dari awal sampai akhir)")
    for i, s in enumerate(rows, 1):
        r = t.add_row().cells
        r[0].text = str(i)
        r[1].text = s


def identitas() -> Path:
    s = C["identitas"]
    doc = new_doc("Template Identitas Proyek")
    doc.add_heading("1. Identitas Proyek", level=1)
    doc.add_paragraph(s["pengantar"])
    identitas_table(doc, None)
    doc.add_heading("2. Alur kerja besar", level=1)
    alur_table(doc, None)
    doc.add_page_break()
    doc.add_heading("Contoh terisi", level=1)
    identitas_table(doc, s["contoh"])
    doc.add_heading("Alur kerja besar", level=2)
    alur_table(doc, s["contoh"]["alur_kerja_besar"])
    path = OUT / "template-identitas-proyek.docx"
    doc.save(path)
    return path


if __name__ == "__main__":
    for p in (scqa(), identitas()):
        print(p.relative_to(ROOT), p.stat().st_size, "bytes")
