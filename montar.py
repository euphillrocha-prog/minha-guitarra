#!/usr/bin/env python3
"""Junta tudo de src/ e vendor/ em um único arquivo: index.html"""
from pathlib import Path

base = Path(__file__).parent
read = lambda p: (base / p).read_text(encoding="utf-8")
js = "\n".join(read(f"src/{n}.js") for n in
               ["core", "leitura", "acordes", "guitarra", "tab", "tecnicas", "treino", "google", "aulas", "estudo", "improviso", "metronomo", "cifras", "partitura", "ocr", "web", "afinador", "dicionario", "worship", "progressao", "repertorio", "escala", "nuvem", "login", "main"])
script = lambda s: s.replace("</script", "<\\/script")

html = read("src/index.html")
for mark, content in [
    ("/*CSS*/", read("src/style.css")),
    ("/*PDFJS*/", script(read("vendor/pdf.min.js"))),
    ("/*PDFWORKER*/", script(read("vendor/pdf.worker.min.js"))),
    ("/*JS*/", script(js)),
]:
    html = html.replace(mark, content, 1)
(base / "index.html").write_text(html, encoding="utf-8")
print("index.html", len(html) // 1024, "KB")
