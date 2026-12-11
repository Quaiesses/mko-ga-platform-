from docx import Document

doc = Document("docs/materials/Курсач.docx")
for i, p in enumerate(doc.paragraphs):
    if i < 118 or i > 195:
        continue
    t = p.text.strip()
    has_img = ("drawing" in p._p.xml) or ("blip" in p._p.xml)
    mark = " [IMG]" if has_img else ""
    if t or has_img:
        shown = t[:240] if t else "(empty/img)"
        print(f"[{i}]{mark} {shown}")
