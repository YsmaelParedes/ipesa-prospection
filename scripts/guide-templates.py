"""
Plantillas de Excel que se descargan en las guías del sitio (/inicio/guias).

Uso (solo si cambian las plantillas):
    python scripts/guide-templates.py

Escribe los .xlsx en public/inicio/descargas/. Necesita openpyxl. Los títulos
de la plantilla de clientes son los que reconoce el importador de Matices
(lib/contactSheet.ts); tests/guides.test.cjs lo comprueba.
"""
from datetime import date
from pathlib import Path

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parent.parent / "public" / "inicio" / "descargas"
ROWS = 500  # renglones listos para llenar

INK, RED, MUTED, LINE, PAPER = "17181C", "E50A26", "6B7280", "E5E7EB", "F6F6F7"
thin = Side(style="thin", color=LINE)
FONT = "Calibri"


def header(ws, row, titles, widths):
    for i, (title, width) in enumerate(zip(titles, widths), 1):
        c = ws.cell(row=row, column=i, value=title)
        c.font = Font(name=FONT, bold=True, color="FFFFFF", size=11)
        c.fill = PatternFill("solid", fgColor=INK)
        c.alignment = Alignment(vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(i)].width = width
    ws.row_dimensions[row].height = 30


def body(ws, first, last, cols, formats):
    for r in range(first, last + 1):
        for col in range(1, cols + 1):
            c = ws.cell(row=r, column=col)
            c.font = Font(name=FONT, size=11, color=INK)
            c.border = Border(bottom=thin)
            c.alignment = Alignment(vertical="center", wrap_text=col == cols)
            if col in formats:
                c.number_format = formats[col]


def choices(ws, options, cells, message):
    dv = DataValidation(type="list", formula1='"' + ",".join(options) + '"', allow_blank=True)
    dv.error, dv.errorTitle = message, "Elige una opción"
    ws.add_data_validation(dv)
    dv.add(cells)


def notes(ws, title, lines):
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 100
    ws["A1"] = title
    ws["A1"].font = Font(name=FONT, bold=True, size=18, color=INK)
    ws.row_dimensions[1].height = 32
    for i, line in enumerate(lines, 3):
        ws.cell(row=i, column=1, value=line).font = Font(name=FONT, size=12, color=INK)
        ws.cell(row=i, column=1).alignment = Alignment(wrap_text=True, vertical="top")
        ws.row_dimensions[i].height = 34
    end = ws.cell(row=len(lines) + 4, column=1, value="Plantilla gratis de Matices, el CRM para tiendas de pintura · www.matices.app")
    end.hyperlink = "https://www.matices.app/?utm_source=plantilla&utm_medium=excel"
    end.font = Font(name=FONT, size=11, color=RED, underline="single")


def quotes():
    wb = Workbook()
    ws = wb.active
    ws.title = "Cotizaciones"
    titles = ["Folio", "Fecha", "Cliente", "Teléfono", "Qué le cotizaste", "Monto", "Estado", "Último contacto", "Siguiente contacto", "Vendedor", "Notas"]
    header(ws, 1, titles, [9, 12, 26, 14, 34, 14, 13, 14, 14, 14, 38])
    last = ROWS + 1
    body(ws, 2, last, len(titles), {2: "dd/mm/yyyy", 4: "@", 6: '"$"#,##0.00', 8: "dd/mm/yyyy", 9: "dd/mm/yyyy"})
    sample = [
        [101, date(2027, 1, 4), "Constructora Ejemplo", "2220000001", "4 cubetas de vinílica blanca y 2 de sellador", 9800, "Enviada", date(2027, 1, 6), date(2027, 1, 8), "Ana", "Lo revisa con su socio. EJEMPLO: borra estos renglones."],
        [102, date(2027, 1, 5), "José Pintor (ejemplo)", "2220000002", "3 galones de esmalte y rodillos", 2150, "Ganada", date(2027, 1, 7), date(2027, 2, 6), "Luis", "Pagó en mostrador. Volver en un mes."],
        [103, date(2027, 1, 5), "Hotel Ejemplo", "2220000003", "Impermeabilizante para 200 m²", 18400, "Perdida", date(2027, 1, 9), None, "Ana", "Compró con otro por tiempo de entrega."],
    ]
    for r, row in enumerate(sample, 2):
        for c, value in enumerate(row, 1):
            ws.cell(row=r, column=c, value=value)
    choices(ws, ["Enviada", "Ganada", "Perdida"], f"G2:G{last}", "Usa Enviada, Ganada o Perdida para que el resumen cuente bien.")
    # Lo que ya se pasó de fecha, en rojo; ganadas en verde y perdidas en gris
    area = f"A2:K{last}"
    ws.conditional_formatting.add(area, FormulaRule(formula=['AND($G2="Enviada",$I2<>"",$I2<TODAY())'], fill=PatternFill("solid", bgColor="FDE4E7"), stopIfTrue=True))
    ws.conditional_formatting.add(area, FormulaRule(formula=['$G2="Ganada"'], fill=PatternFill("solid", bgColor="E6F6EA")))
    ws.conditional_formatting.add(area, FormulaRule(formula=['$G2="Perdida"'], font=Font(color=MUTED)))
    ws.freeze_panes = "D2"
    ws.auto_filter.ref = f"A1:K{last}"

    rs = wb.create_sheet("Resumen")
    rs.sheet_view.showGridLines = False
    rs.column_dimensions["A"].width = 46
    rs.column_dimensions["B"].width = 20
    rs["A1"] = "Resumen de cotizaciones"
    rs["A1"].font = Font(name=FONT, bold=True, size=18, color=INK)
    rs.row_dimensions[1].height = 32
    state, amount, nxt = (f"Cotizaciones!${c}$2:${c}${last}" for c in "GFI")
    money, percent = '"$"#,##0.00', "0%"
    lines = [
        ("Cotizaciones abiertas (Enviada)", f'=COUNTIF({state},"Enviada")', "0"),
        ("Dinero por cerrar", f'=SUMIF({state},"Enviada",{amount})', money),
        ("Se les pasó la fecha de contacto", f'=COUNTIFS({state},"Enviada",{nxt},"<"&TODAY())', "0"),
        ("Te toca contactar hoy", f'=COUNTIFS({state},"Enviada",{nxt},TODAY())', "0"),
        ("Ganadas", f'=COUNTIF({state},"Ganada")', "0"),
        ("Dinero ganado", f'=SUMIF({state},"Ganada",{amount})', money),
        ("Perdidas", f'=COUNTIF({state},"Perdida")', "0"),
        ("De las que ya se decidieron, cuántas ganaste", "=IF(B7+B9=0,0,B7/(B7+B9))", percent),
    ]
    for r, (label, formula, fmt) in enumerate(lines, 3):
        a, b = rs.cell(row=r, column=1, value=label), rs.cell(row=r, column=2, value=formula)
        a.font, b.font = Font(name=FONT, size=12, color=INK), Font(name=FONT, size=13, bold=True, color=INK)
        b.number_format, b.alignment = fmt, Alignment(horizontal="right")
        for c in (a, b):
            c.border = Border(bottom=thin)
            c.fill = PatternFill("solid", fgColor=PAPER)
        rs.row_dimensions[r].height = 26

    notes(wb.create_sheet("Cómo usarla"), "Cómo usar este formato", [
        "1. Borra los tres renglones de ejemplo y anota una cotización por renglón, el mismo día que la mandas.",
        "2. Pon siempre la fecha del siguiente contacto. Sin fecha, nadie se acuerda de llamar.",
        "3. Cada mañana filtra «Siguiente contacto» por hoy y por los días pasados. Lo que ya se te pasó sale en rojo.",
        "4. Cuando el cliente decida, cambia el Estado a Ganada o Perdida. Si la perdiste, escribe por qué en Notas.",
        "5. La hoja Resumen se llena sola: cuánto dinero tienes por cerrar y cuántas cotizaciones ganas.",
    ])
    wb.save(OUT / "formato-seguimiento-de-cotizaciones.xlsx")


def clients():
    wb = Workbook()
    ws = wb.active
    ws.title = "Clientes"
    # Estos títulos los reconoce el importador de Matices
    titles = ["Nombre", "Teléfono", "Correo", "Empresa", "Dirección", "C.P.", "Segmento", "Canal", "Última compra", "Notas"]
    header(ws, 1, titles, [28, 14, 28, 26, 36, 9, 14, 16, 14, 38])
    last = ROWS + 1
    body(ws, 2, last, len(titles), {2: "@", 6: "@", 9: "dd/mm/yyyy"})
    sample = [
        ["José Pérez (ejemplo)", "2220000001", "", "", "Calle Ejemplo 12, Centro", "72000", "Pintor", "Mostrador", date(2026, 12, 12), "Compra vinílica cada mes. EJEMPLO: borra estos renglones."],
        ["Laura Gómez (ejemplo)", "2220000002", "compras@example.com", "Constructora Ejemplo", "Av. Ejemplo 450", "72160", "Constructor", "Recomendación", date(2026, 11, 28), "Pide cotización por correo."],
        ["Karen Ruiz (ejemplo)", "2220000003", "", "", "", "", "Hogar", "Redes sociales", None, "Pintó su sala; quiere seguir con la fachada."],
    ]
    for r, row in enumerate(sample, 2):
        for c, value in enumerate(row, 1):
            ws.cell(row=r, column=c, value=value or None)
    choices(ws, ["Hogar", "Pintor", "Constructor", "Arquitecto", "Empresa"], f"G2:G{last}", "Usa siempre los mismos nombres para poder filtrar.")
    # Teléfonos repetidos en ámbar; los que no tienen 10 dígitos, en rojo
    ws.conditional_formatting.add(f"B2:B{last}", FormulaRule(formula=['AND($B2<>"",LEN($B2)<>10)'], fill=PatternFill("solid", bgColor="FDE4E7"), stopIfTrue=True))
    ws.conditional_formatting.add(f"B2:B{last}", FormulaRule(formula=[f'AND($B2<>"",COUNTIF($B$2:$B${last},$B2)>1)'], fill=PatternFill("solid", bgColor="FFF1CC")))
    ws.freeze_panes = "C2"
    ws.auto_filter.ref = f"A1:J{last}"

    notes(wb.create_sheet("Cómo usarla"), "Cómo usar esta base de datos", [
        "1. Borra los tres renglones de ejemplo y anota un cliente por renglón.",
        "2. Escribe el teléfono a 10 dígitos, sin espacios ni guiones. En rojo: le faltan o le sobran dígitos. En ámbar: está repetido.",
        "3. Elige el Segmento de la lista. Si cada quien lo escribe distinto, después no puedes filtrar.",
        "4. Pide solo los datos que vas a usar para atender a tu cliente, y ten a la mano tu aviso de privacidad.",
        "5. Guarda una copia cada semana en otro lugar.",
    ])
    wb.save(OUT / "base-de-datos-de-clientes.xlsx")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    quotes()
    clients()
    for f in sorted(OUT.glob("*.xlsx")):
        print(f.name, f.stat().st_size)
