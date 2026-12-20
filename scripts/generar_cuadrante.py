"""Genera el cuadrante del XVII Torneo San Jorge 2027 a partir del modelo.

Supuestos (todos van al documento de preguntas para el director):
- Categorías y equipos tal cual el modelo: A14, A15, B16, B17 y AF14.
- Fase de grupos en franjas de 20 min (partido de 15 min + 5 de cambio),
  en bloques de 60 min por grupo, desde las 8:00, para terminar antes de
  los cuartos de las 16:00 que marca el modelo.
- Grupos de 4 ocupan 2 campos contiguos; grupos de 3, un campo.
- Vestuario fijo por campo: cada equipo usa el vestuario con el número
  del campo de su primer partido.
- Eliminatorias: horas y campos del modelo. Cuartos 1.º X vs 1.º Y.
  AF14: semis 1.º AFA vs 2.º AFB y 1.º AFB vs 2.º AFA.
"""
import json
import sys

GRUPOS = {
    "A14": {
        "A": ["Montecarlo", "Unión", "Marianistas", "Sta. Isabel"],
        "B": ["Valdefierro", "H. Cortés", "Silos", "Alfindén"],
        "C": ["Cuarte", "Escalerillas", "Villamayor", "Garrapinillos"],
        "D": ["Olivar", "San Agustín", "Casetas", "Helios"],
        "E": ["Juventud", "EFO", "Quarte Atº", "Giner"],
        "F": ["Amistad", "Tarazona", "Huracán", "Cariñena"],
        "G": ["Venecia", "Stadium", "Épila", "San José"],
        "H": ["R. Zaragoza", "Alcañiz", "Miralbueno", "Alfajarín"],
    },
    "B16": {
        "A": ["Montecarlo", "Giner", "Helios", "Miralbueno"],
        "B": ["Juventud", "H. Cortés", "San José", "Alfindén"],
        "C": ["San Agustín", "Sta. Isabel", "Garrapinillos", "Silos"],
        "D": ["Valdefierro", "Stadium", "Quarte Atº", "Villamayor"],
        "E": ["Cuarte", "Marianistas", "EFO", "Binéfar"],
        "F": ["Olivar", "Unión", "Alcañiz", "Huracán"],
        "G": ["Venecia", "Escalerillas", "Cariñena", "Prados Rey"],
        "H": ["Amistad", "Casetas", "Tarazona", "Alfajarín"],
    },
    "A15": {
        "A": ["Amistad", "Alfindén", "San José", "Alfajarín"],
        "B": ["Stadium", "Cuarte", "Giner", "EFO"],
        "C": ["H. Cortés", "Sta. Isabel", "San Agustín", "Miralbueno"],
        "D": ["Juventud", "Venecia", "Quarte Atº", "Épila"],
        "E": ["Unión", "Huracán", "Casetas"],
        "F": ["Montecarlo", "Cariñena", "Escalerillas"],
        "G": ["Olivar", "Valdefierro", "Alcañiz"],
        "H": ["R. Zaragoza", "Helios", "Marianistas"],
    },
    "B17": {
        "A": ["Amistad", "Marianistas", "San Gregorio", "San José"],
        "B": ["Cuarte", "San Agustín", "Huracán", "Silos"],
        "C": ["Racing Zgz", "Sta. Isabel", "Quarte Atº", "El Gancho"],
        "D": ["Juventud", "Unión", "Alfindén", "Montalbán"],
        "E": ["Valdefierro", "Utebo", "Épila"],
        "F": ["Olivar", "Venecia", "Ejea"],
        "G": ["Stadium", "EFO", "Giner"],
        "H": ["Montecarlo", "H. Cortés", "Escalerillas"],
    },
    "AF14": {
        "A": ["San Gregorio", "Utebo", "Venecia"],
        "B": ["Cuarte", "Stadium", "Escalerillas"],
    },
}

CATEGORIAS = {
    "A14": "Alevín 2014",
    "A15": "Alevín 2015",
    "B16": "Benjamín 2016",
    "B17": "Benjamín 2017",
    "AF14": "Alevín Femenino 2014",
}

# Bloques de 60 min: (hora, [(categoria, grupo), ...]) en orden de campos.
BLOQUES = [
    ("08:00", [("A14", "A"), ("A14", "B"), ("A14", "C"), ("A14", "D")]),
    ("09:00", [("B16", "A"), ("B16", "B"), ("B16", "C"), ("B16", "D")]),
    ("10:00", [("A14", "E"), ("A14", "F"), ("A14", "G"), ("A14", "H")]),
    ("11:00", [("B16", "E"), ("B16", "F"), ("B16", "G"), ("B16", "H")]),
    ("12:00", [("A15", "A"), ("A15", "B"), ("A15", "C"), ("A15", "D")]),
    ("13:00", [("B17", "A"), ("B17", "B"), ("B17", "C"), ("B17", "D")]),
    ("14:00", [("A15", "E"), ("A15", "F"), ("A15", "G"), ("A15", "H"),
               ("B17", "E"), ("B17", "F"), ("B17", "G"), ("B17", "H")]),
    ("15:00", [None] * 6 + [("AF14", "A"), ("AF14", "B")]),
]
FRANJA = 20  # min entre inicios dentro de un bloque
DUR_GRUPO = 15

# Rondas: indices de equipo (0-based)
RONDAS_4 = [[(0, 1), (2, 3)], [(0, 2), (1, 3)], [(0, 3), (1, 2)]]
RONDAS_3 = [[(0, 1)], [(1, 2)], [(2, 0)]]

# Eliminatorias del modelo: (hora, campo, cat, fase, id, local, visitante)
ELIM = []
for cat, hora, base in (("B16", "16:00", 1), ("A14", "16:00", 5),
                        ("B17", "16:30", 1), ("A15", "16:30", 5)):
    for i, (x, y) in enumerate(("AB", "CD", "EF", "GH")):
        ELIM.append((hora, base + i, cat, "Cuartos", f"{cat}-{x}{y}",
                     f"1.º {cat}{x}", f"1.º {cat}{y}", 20))
for cat, hora, c1, c2 in (("B16", "17:00", 1, 2), ("A14", "17:00", 3, 4),
                          ("B17", "17:45", 1, 2), ("A15", "17:45", 3, 4)):
    ELIM.append((hora, c1, cat, "Semifinal", f"{cat}-ABCD",
                 f"Ganador {cat}-AB", f"Ganador {cat}-CD", 35))
    ELIM.append((hora, c2, cat, "Semifinal", f"{cat}-EFGH",
                 f"Ganador {cat}-EF", f"Ganador {cat}-GH", 35))
ELIM.append(("17:00", 7, "AF14", "Semifinal", "AF14-S1", "1.º AF14A", "2.º AF14B", 35))
ELIM.append(("17:00", 8, "AF14", "Semifinal", "AF14-S2", "1.º AF14B", "2.º AF14A", 35))
for hora, campo, cat in (("18:45", 1, "B16"), ("18:45", 2, "A14"), ("19:30", 1, "AF14"),
                         ("20:15", 1, "B17"), ("20:15", 2, "A15")):
    a, b = ("AF14-S1", "AF14-S2") if cat == "AF14" else (f"{cat}-ABCD", f"{cat}-EFGH")
    ELIM.append((hora, campo, cat, "Final", f"{cat}-FINAL", f"Ganador {a}", f"Ganador {b}", 35))


def hm(t):
    h, m = map(int, t.split(":"))
    return h * 60 + m


def fmt(m):
    return f"{m // 60:02d}:{m % 60:02d}"


def generar():
    equipos, partidos = [], []
    vest = {}
    n = 0
    for hora, grupos in BLOQUES:
        campo = 1
        for g in grupos:
            if g is None:
                campo += 1
                continue
            cat, letra = g
            nombres = GRUPOS[cat][letra]
            gid = f"{cat}{letra}"
            rondas = RONDAS_4 if len(nombres) == 4 else RONDAS_3
            campos = [campo, campo + 1] if len(nombres) == 4 else [campo]
            for i, nom in enumerate(nombres):
                equipos.append({"id": f"{gid}{i + 1}", "categoria": cat,
                                "grupo": gid, "nombre": nom})
            for r, cruces in enumerate(rondas):
                for k, (a, b) in enumerate(cruces):
                    c = campos[k]
                    for e in (a, b):
                        vest.setdefault(f"{gid}{e + 1}", c)
                    n += 1
                    partidos.append({
                        "id": f"P{n:03d}", "hora": fmt(hm(hora) + r * FRANJA),
                        "duracion": DUR_GRUPO, "campo": c, "categoria": cat,
                        "fase": "Grupos", "grupo": gid,
                        "local": f"{gid}{a + 1}", "visitante": f"{gid}{b + 1}",
                    })
            campo += len(campos)
    for e in equipos:
        e["vestuario"] = vest[e["id"]]
    for p in partidos:
        p["vestuario_local"] = vest[p["local"]]
        p["vestuario_visitante"] = vest[p["visitante"]]
    for hora, campo, cat, fase, eid, l, v, dur in sorted(ELIM, key=lambda x: (hm(x[0]), x[1])):
        n += 1
        partidos.append({"id": f"P{n:03d}", "hora": hora, "duracion": dur, "campo": campo,
                         "categoria": cat, "fase": fase, "eliminatoria": eid,
                         "local": l, "visitante": v,
                         "vestuario_local": campo, "vestuario_visitante": campo})
    partidos.sort(key=lambda p: (hm(p["hora"]), p["campo"]))
    return {"torneo": "XVII Torneo San Jorge", "fecha": "2027-04-23",
            "sede": "Ciudad Deportiva Real Zaragoza",
            "categorias": [{"id": k, "nombre": v} for k, v in CATEGORIAS.items()],
            "equipos": equipos, "partidos": partidos}


if __name__ == "__main__":
    json.dump(generar(), open(sys.argv[1], "w"), ensure_ascii=False, indent=1)
