# -*- coding: utf-8 -*-
from pathlib import Path
from docx import Document

p = Path(r"d:\8\Projects\Course\docs\materials\Отчет.docx")
d = Document(str(p))

style = d.styles["Normal"]
font = style.font
print("Normal font", font.name, font.size.pt if font.size else None)
pf = style.paragraph_format
print("Normal ls", pf.line_spacing, pf.line_spacing_rule)
print("Normal fi", pf.first_line_indent)

for name in ["Heading 1", "Heading 2", "Heading 3"]:
    try:
        s = d.styles[name]
        print(
            name,
            "font",
            s.font.name,
            s.font.size.pt if s.font.size else None,
            "bold",
            s.font.bold,
        )
        print(
            "  align",
            s.paragraph_format.alignment,
            "fi",
            s.paragraph_format.first_line_indent,
        )
    except Exception as e:
        print(name, e)

print("\n=== FRONT MATTER TEXT ===")
for i, para in enumerate(d.paragraphs[:90]):
    print(f"{i}|{para.style.name}|{para.text!r}")

print("\n=== TABLES 0-3 ===")
for ti, table in enumerate(d.tables[:4]):
    print("TABLE", ti, "rows", len(table.rows), "cols", len(table.columns))
    for ri, row in enumerate(table.rows):
        cells = [c.text.replace("\n", " / ")[:90] for c in row.cells]
        print(ri, cells)

# Find content outline after abstract
print("\n=== HEADINGS ALL ===")
for para in d.paragraphs:
    if para.style and para.style.name.startswith("Heading"):
        print(para.style.name, "|", para.text)
