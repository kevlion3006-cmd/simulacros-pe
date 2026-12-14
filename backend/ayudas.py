"""
Ayudantes compartidos por main.py y rutas_admin.py.
"""
from datetime import datetime, timezone
from typing import Optional

from fastapi import Header, HTTPException

from database import obtener_conexion
from planes import (
    TODAS_DIFICULTADES,
    dificultades_de_plan,
    limite_unis_de_plan,
    nivel_de_plan,
    planes_por_defecto,
)


# ACCESO LIBRE (mismo interruptor que en js/core.js): mientras sea True la
# plataforma es gratuita: cualquier cuenta activa practica sin plan vigente,
# con todas las universidades y todas las dificultades. Nada se elimina: los
# planes, los pagos y su administracion siguen intactos. Para volver a cobrar
# basta con poner False aqui y ACCESO_LIBRE = false en js/core.js.
ACCESO_LIBRE = True


# OJO: unis_elegidas va al final a propósito. Hay lecturas posicionales de
# esta tupla (tiene_acceso, dificultades_de_usuario, datos_usuario) y
# consultas que le suman password_hash detrás; si se insertara en medio,
# todos esos índices se correrían.
COLUMNAS_USUARIO = """
    id, nombre, email, rol, plan, plan_hasta, activo,
    ref_code, referido_por, meta_uni, meta_fecha, tema,
    universidad, facultad, escuela, telefono, fecha_registro,
    unis_elegidas
"""


def utcnow() -> datetime:
    """Ahora mismo en UTC, sin zona horaria.

    Todo el backend trabaja en UTC. Con datetime.now() (hora local del
    servidor) las fechas se guardaban corridas y, al marcarlas con 'Z',
    el navegador las leia con horas de menos.
    """
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso_utc(valor):
    """Devuelve el timestamp en ISO-8601 con Z (UTC).

    El servidor guarda y envia las fechas sin zona horaria. Si se mandan
    asi, el navegador las lee como HORA LOCAL de cada dispositivo y un
    celular en Lima (UTC-5) ve 5 horas mas que un PC en UTC: por eso un
    plan de 1 dia aparecia como "2 dias" y uno de 7 como "8 dias".
    Al marcar la Z, todos los relojes muestran exactamente lo mismo.
    """
    if valor is None:
        return None
    if isinstance(valor, datetime):
        aware = valor if valor.tzinfo else valor.replace(tzinfo=timezone.utc)
        return aware.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    return str(valor)


# Lo que lee el estudiante cuando el servidor no le deja practicar. Vive en el
# backend para que el mensaje sea el mismo venga de donde venga. Con acceso
# libre lo único que puede fallar es la cuenta desactivada, así que el aviso
# no menciona planes ni pagos.
MENSAJE_SIN_ACCESO = (
    "Tu cuenta está desactivada. Escríbenos para reactivarla."
    if ACCESO_LIBRE
    else (
        "Se te acabó el tiempo, pero tu progreso sigue aquí. "
        "Elige un plan y sigue practicando."
    )
)


def mensaje_sin_universidad(permitidas) -> str:
    """Aviso cuando el plan no incluye la universidad pedida.

    El mismo texto venga de donde venga (examen, preguntas o sorteo):
    así el estudiante entiende que es el tope de su plan y no un error
    de la plataforma.
    """
    lista = ", ".join(sorted(permitidas))
    return (
        f"Tu plan solo incluye {lista}. Elige un plan Multiversidad o "
        "Acceso Total para practicar más universidades."
    )


def universidades_del_token(authorization: Optional[str]):
    """Universidades que puede practicar quien envía ese token (None = todas).

    Sin token, con token inválido o con la cuenta desactivada no se limita
    nada: esos endpoints son públicos (el panel los pide antes de iniciar
    sesión). El filtro de verdad vive en POST /intentos, que sí exige
    sesión y plan vigente.
    """
    if not authorization or not authorization.startswith("Bearer "):
        return None
    usuario_id = leer_token_seguro(authorization[7:])
    if usuario_id is None:
        return None
    usuario = cargar_usuario(usuario_id)
    return unis_permitidas_de_usuario(usuario)


def tiene_acceso(fila) -> bool:
    """True si esa fila de usuarios puede practicar ahora mismo.

    El administrador siempre puede. Con ACCESO_LIBRE basta con tener la
    cuenta activa: no se pide plan vigente ni pago aprobado. Sin acceso
    libre se conserva la regla original: plan vigente (un pago enviado,
    aun sin aprobar, NO da acceso) y cuenta activa. La comprobacion se
    hace contra el servidor en cada intento.
    """
    if not fila:
        return False
    if fila[3] == "admin":
        return True
    if fila[6] is False or fila[6] == 0:
        return False
    if ACCESO_LIBRE:
        return True
    return bool(fila[4] and fila[5] and fila[5] > utcnow())


def dificultades_de_usuario(fila) -> tuple:
    """Dificultades que ese estudiante puede practicar ahora mismo.

    Con ACCESO_LIBRE todas, sin importar el plan. Sin acceso libre: el
    administrador y las cuentas sin plan vigente (solo llegan hasta aqui
    para datos publicos) ven todas; el resto, las que abre su nivel.
    """
    if not fila:
        return TODAS_DIFICULTADES
    if fila[3] == "admin":
        return TODAS_DIFICULTADES
    if ACCESO_LIBRE:
        return TODAS_DIFICULTADES
    return dificultades_de_plan(fila[4])


def unis_permitidas_de_fila(fila):
    """Códigos de universidad que ese estudiante puede practicar.

    Devuelve un set con los códigos permitidos, o None cuando no hay
    límite (administrador, Acceso Total, id de plan desconocido o sin
    elección guardada). None significa "todas": así una cuenta antigua que
    compró antes de existir esta columna no se queda sin acceso.
    """
    if not fila or fila[3] == "admin":
        return None
    if ACCESO_LIBRE:
        return None
    limite = limite_unis_de_plan(fila[4])
    if not limite:
        return None
    elegidas = [
        x.strip().upper()
        for x in str(fila[17] if len(fila) > 17 and fila[17] else "").split("|")
        if x.strip()
    ]
    if not elegidas:
        return None
    # Si el plan cambió a uno con menos cupos (p. ej. le dieron Meta Fija
    # después de comprar Multiversidad), solo se respetan los primeros.
    return set(elegidas[:limite])


def unis_permitidas_de_usuario(usuario: dict):
    """Igual que unis_permitidas_de_fila, pero sobre el usuario ya convertido."""
    if not usuario or usuario.get("rol") == "admin":
        return None
    if ACCESO_LIBRE:
        return None
    limite = limite_unis_de_plan(usuario.get("plan"))
    if not limite:
        return None
    elegidas = [
        x.strip().upper()
        for x in str(usuario.get("unis_elegidas") or "").split("|")
        if x.strip()
    ]
    if not elegidas:
        return None
    # Mismo tope que en unis_permitidas_de_fila: no se pasan los cupos
    # aunque la lista guardada venga de un plan anterior con más.
    return set(elegidas[:limite])


def datos_usuario(fila) -> dict:
    """Convierte una fila de usuarios en la respuesta pública (sin password)."""
    # OJO: las fechas se guardan en UTC, así que la comparación también es UTC.
    ahora = utcnow()
    if fila[5] and fila[4]:
        estado = "active" if fila[5] > ahora else "expired"
    else:
        estado = "none"
    return {
        "id": fila[0],
        "nombre": fila[1],
        "email": fila[2],
        "rol": fila[3],
        "plan": fila[4],
        "nivel": nivel_de_plan(fila[4]),
        "plan_hasta": iso_utc(fila[5]),
        "estado": estado,
        "activo": fila[6],
        "ref_code": fila[7],
        "referido_por": fila[8],
        "meta_uni": fila[9],
        "meta_fecha": fila[10],
        "tema": fila[11],
        "universidad": fila[12],
        "facultad": fila[13],
        "escuela": fila[14],
        "telefono": fila[15],
        "fecha_registro": iso_utc(fila[16]),
        # Códigos de universidad elegidos al pagar (pipe), p. ej. "UNALM|UNT".
        "unis_elegidas": fila[17] if len(fila) > 17 else None,
    }


def cargar_usuario(usuario_id: int) -> Optional[dict]:
    conexion = obtener_conexion()
    try:
        with conexion.cursor() as cursor:
            cursor.execute(
                f"SELECT {COLUMNAS_USUARIO} FROM usuarios WHERE id = %s AND activo = true;",
                (usuario_id,),
            )
            fila = cursor.fetchone()
            return datos_usuario(fila) if fila else None
    finally:
        conexion.close()


def usuario_actual(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token no proporcionado")
    usuario_id = leer_token_seguro(authorization[7:])
    if usuario_id is None:
        raise HTTPException(status_code=401, detail="Token inválido o vencido")
    usuario = cargar_usuario(usuario_id)
    if not usuario:
        raise HTTPException(status_code=401, detail="Usuario no encontrado")
    return usuario


def admin_actual(authorization: Optional[str] = Header(None)) -> dict:
    usuario = usuario_actual(authorization)
    if usuario["rol"] != "admin":
        raise HTTPException(status_code=403, detail="Se requiere rol de administrador")
    return usuario


def es_admin(authorization: Optional[str]) -> bool:
    """Comprueba el rol sin lanzar error (para endpoints opcionales)."""
    if not authorization or not authorization.startswith("Bearer "):
        return False
    usuario_id = leer_token_seguro(authorization[7:])
    if usuario_id is None:
        return False
    usuario = cargar_usuario(usuario_id)
    return bool(usuario and usuario["rol"] == "admin")


def leer_token_seguro(token: str):
    from auth import leer_token
    return leer_token(token)


def auditar(conexion, quien: str, accion: str, detalle: str):
    with conexion.cursor() as cursor:
        cursor.execute(
            "INSERT INTO auditoria (quien, accion, detalle) VALUES (%s, %s, %s);",
            (quien, accion, detalle),
        )


def obtener_ajustes(conexion) -> dict:
    """Devuelve los ajustes del sitio fusionados con los valores por defecto."""
    limites = {
        "minPerQ": 2, "maxQ": 50,
        "showCountArea": True, "showCountCurso": True,
        "showCountTema": True, "showCountDif": True,
        "showQuestionSlider": True, "eta": "",
        "maxPerDay": 10, "referralDays": 1,
        "metaSemana": 5, "practicaQ": 10,
        "scoreMax": 20,
    }
    # Matriz 4 periodos x 3 niveles (12 planes). El admin la edita desde
    # Admin > Exámenes > Planes y queda guardada en la tabla ajustes.
    planes = planes_por_defecto()
    yape = {"number": "999 999 999", "name": "Simulacros PE", "qr": ""}
    resultado = {"limites": limites, "planes": planes, "yape": yape}

    with conexion.cursor() as cursor:
        cursor.execute("SELECT clave, valor FROM ajustes;")
        for clave, valor in cursor.fetchall():
            if clave in resultado and isinstance(valor, dict):
                resultado[clave].update(valor)
            elif clave in ("planes",) and isinstance(valor, list):
                # Solo se usa lo que hay guardado si ya es la matriz de
                # niveles; una lista vieja de 3 planes no sirve ya y se
                # sustituye por los 12 por defecto (la migración del
                # arranque se encarga de reescribirla).
                if any(isinstance(p, dict) and p.get("nivel") for p in valor):
                    resultado[clave] = valor
            else:
                resultado[clave] = valor
    return resultado


def generar_ref_code(conexion, nombre: str) -> str:
    import random
    import re

    base = re.sub(r"[^A-Z]", "", nombre.upper())[:6] or "USU"
    for _ in range(10000):
        codigo = f"{base}-{random.randint(1000, 9999)}"
        with conexion.cursor() as cursor:
            cursor.execute("SELECT 1 FROM usuarios WHERE ref_code = %s;", (codigo,))
            if not cursor.fetchone():
                return codigo
    return base
