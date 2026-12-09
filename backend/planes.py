"""
Matriz de planes: 4 periodos x 3 niveles de acceso.

Cada plan se guarda con un id compuesto (periodo + nivel), por ejemplo
"mes-completo", así el periodo y el nivel viajan juntos en una sola
columna (usuarios.plan y pagos.plan) y no hace falta migrar tablas para
añadir niveles.

El nivel decide CUÁNTAS UNIVERSIDADES se le pueden practicar:
    Meta Fija     -> 1 sola universidad a elección
    Multiversidad -> hasta 3 universidades
    Acceso Total  -> todas las universidades del catálogo

Los 3 niveles abren las mismas 3 dificultades de preguntas (fácil,
intermedio y difícil) y las mismas 3 modalidades de examen (estándar,
práctica y en grupo): lo que cambia entre uno y otro es el catálogo de
universidades al que se tiene acceso.

Módulo sin dependencias ni de FastAPI ni de la base de datos: lo usan
ayudas.py, main.py, rutas_admin.py y seed.py.
"""

# (id, nombre, días)
PERIODOS = [
    ("dia", "Día", 1),
    ("semana", "Semana", 7),
    ("mes", "Mes", 30),
    ("anio", "Año", 365),
]

# (id, nombre, universidades que abre, descripción)
# Los 3 niveles abren las mismas 3 dificultades; lo que cambia es el
# número de universidades que se pueden practicar.
NIVELES = [
    ("basico", "Meta Fija", 1, "1 sola universidad a elección"),
    ("intermedio", "Multiversidad", 3, "Hasta 3 universidades"),
    ("completo", "Acceso Total", None, "Todas las universidades"),
]

TODAS_DIFICULTADES = ("facil", "intermedio", "dificil")

# Precios en soles, uno por celda de la matriz.
PRECIOS = {
    "dia": {"basico": 1, "intermedio": 2, "completo": 3},
    "semana": {"basico": 5, "intermedio": 8, "completo": 10},
    "mes": {"basico": 15, "intermedio": 23, "completo": 30},
    "anio": {"basico": 100, "intermedio": 120, "completo": 150},
}

# Ids antiguos (antes solo existía el periodo): apuntan al nivel Acceso
# Total, que es lo que incluían los 3 planes originales.
PLANES_ANTIGUOS = {
    "dia": "dia-completo",
    "semana": "semana-completo",
    "mes": "mes-completo",
}


def unidad(dias):
    """Etiqueta corta del precio: S/ 15 <small>/mes</small>."""
    if dias == 1:
        return "/día"
    if dias == 7:
        return "/sem"
    if dias == 30:
        return "/mes"
    if dias == 365:
        return "/año"
    return f"/{dias} días"


def descripcion(dias):
    return "Acceso por 24 horas" if dias == 1 else f"Acceso por {dias} días"


def ahorro(precio, dias, nivel_id):
    """Ahorro por día frente al mismo nivel del plan de un día (la referencia)."""
    base = PRECIOS["dia"].get(nivel_id)
    if not base or not dias:
        return 0
    return max(0, round((1 - (precio / dias) / base) * 100))


def texto_ahorro(precio, dias, nivel_id):
    pct = ahorro(precio, dias, nivel_id)
    return f"Ahorras {pct} % frente al plan Día" if pct > 0 else ""


def planes_por_defecto():
    """Las 12 celdas de la matriz, en orden: periodo (fuera) y nivel (dentro)."""
    planes = []
    for periodo_id, periodo_nombre, dias in PERIODOS:
        for nivel_id, nivel_nombre, _max_unis, _desc in NIVELES:
            precio = PRECIOS[periodo_id][nivel_id]
            planes.append({
                "id": f"{periodo_id}-{nivel_id}",
                "periodo": periodo_id,
                "nivel": nivel_id,
                "name": f"{periodo_nombre} {nivel_nombre}",
                "price": precio,
                "unit": unidad(dias),
                "ms": dias * 86400000,
                "text": descripcion(dias),
                "per": f"S/ {precio / dias:.2f} por día",
                "save": texto_ahorro(precio, dias, nivel_id),
                # El plan que se usa para marcar "Más elegido" en la web.
                "best": nivel_id == "intermedio",
            })
    return planes


def nivel_de_plan(plan_id):
    """Nivel (basico/intermedio/completo) de un id de plan, o None si no se conoce."""
    if not plan_id:
        return None
    if plan_id in PLANES_ANTIGUOS:
        # Los planes viejos equivalen a Acceso Total (todas las universidades).
        return "completo"
    nivel = str(plan_id).rsplit("-", 1)[-1]
    return nivel if any(n[0] == nivel for n in NIVELES) else None


def periodo_de_plan(plan_id):
    """Periodo (dia/semana/mes/anio) de un id de plan, o None si no se conoce."""
    if not plan_id:
        return None
    if plan_id in PLANES_ANTIGUOS:
        return str(plan_id)
    periodo = str(plan_id).split("-", 1)[0]
    return periodo if any(p[0] == periodo for p in PERIODOS) else None


def resolver_plan(planes, plan_id):
    """Plan buscado dentro de la lista de ajustes; acepta también los ids antiguos."""
    if not plan_id:
        return None
    for p in planes:
        if p.get("id") == plan_id:
            return p
    viejo = PLANES_ANTIGUOS.get(plan_id)
    if viejo:
        for p in planes:
            if p.get("id") == viejo:
                return p
    return None


def dificultades_de_plan(plan_id):
    """Dificultades que puede practicar quien tiene ese plan.

    Los 3 niveles abren las mismas 3 dificultades (fácil, intermedio y
    difícil): lo que cambia entre ellos es el catálogo de universidades,
    ver limite_unis_de_plan. Un id desconocido también abre todas: nadie
    se queda sin preguntas por un id raro. Quien no tiene plan no llega
    aquí (tiene_acceso lo para antes).
    """
    return TODAS_DIFICULTADES


def limite_unis_de_plan(plan_id):
    """Cuántas universidades puede practicar quien tiene ese plan.

    Devuelve un entero con el máximo, o None sin límite (Acceso Total,
    admin o id desconocido). None no es un error: es "todas".
    """
    nivel = nivel_de_plan(plan_id)
    if not nivel:
        return None
    for nivel_id, _nombre, max_unis, _desc in NIVELES:
        if nivel_id == nivel:
            return max_unis
    return None


def etiqueta_plan(plan_id):
    """Nombre para mostrar: 'Mes Acceso Total'; con ids antiguos, 'Mes'."""
    periodo = periodo_de_plan(plan_id)
    nivel = nivel_de_plan(plan_id)
    if not periodo or not nivel:
        return str(plan_id or "")
    nombre_periodo = next((p[1] for p in PERIODOS if p[0] == periodo), "")
    nombre_nivel = next((n[1] for n in NIVELES if n[0] == nivel), "")
    return f"{nombre_periodo} {nombre_nivel}".strip()
