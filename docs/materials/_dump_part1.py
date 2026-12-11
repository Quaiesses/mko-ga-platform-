# -*- coding: utf-8 -*-
from docx import Document
from pathlib import Path

p = Path(r"d:\8\Projects\Course\docs\Курсач_ПЗ_v2.docx")
d = Document(str(p))
print("paras", len(d.paragraphs))
capturing = False
for i, para in enumerate(d.paragraphs):
    t = para.text.strip()
    if "1 ТЕОРЕТИЧЕСКАЯ" in t or t.startswith("1 ТЕОРЕТИ"):
        capturing = True
    if capturing:
        if t.startswith("2 ПРАКТИ") or t.startswith("2 Практи"):
            print(i, t[:120])
            break
        print(i, (t[:220] if t else "(empty)"))
