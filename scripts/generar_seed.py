"""Genera supabase/seed.sql a partir del JSON del cuadrante (scripts/generar_cuadrante.py)."""
import json
import re
import sys

d = json.load(open(sys.argv[1]))
out = open(sys.argv[2], "w")


def q(v):
    if v is None:
        return "null"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def fuente(txt):
    m = re.match(r"(\d)\.º (\w+)$", txt)
    if m:
        return f"G:{m.group(2)}:{m.group(1)}"
    m = re.match(r"Ganador (\S+)$", txt)
    if m:
        return f"W:{m.group(1)}"
    raise ValueError(txt)


plazas = {"AF14": 2}
w = out.write
w("-- Datos del XVII Torneo San Jorge 2027 (cuadrante v1, propuesta)\n")
w("-- Generado automáticamente: no editar a mano.\n\nbegin;\n\n")
for i, c in enumerate(d["categorias"], 1):
    w(f"insert into categorias (id, nombre, orden, plazas) values "
      f"({q(c['id'])}, {q(c['nombre'])}, {i}, {plazas.get(c['id'], 1)});\n")
w("\n")
for i in range(1, 9):
    w(f"insert into campos (id, nombre) values ({i}, 'Campo {i}');\n")
w("\n")
for e in d["equipos"]:
    w(f"insert into equipos (id, categoria_id, grupo, nombre, vestuario) values "
      f"({q(e['id'])}, {q(e['categoria'])}, {q(e['grupo'])}, {q(e['nombre'])}, {e['vestuario']});\n")
w("\n")
for p in d["partidos"]:
    grupos = p["fase"] == "Grupos"
    lid = p["local"] if grupos else None
    vid = p["visitante"] if grupos else None
    lf = None if grupos else fuente(p["local"])
    vf = None if grupos else fuente(p["visitante"])
    w("insert into partidos (id, hora, duracion, campo_id, categoria_id, fase, grupo, eliminatoria, "
      "local_id, visitante_id, local_fuente, visitante_fuente, vestuario_local, vestuario_visitante) values ("
      + ", ".join(q(v) for v in [p["id"], p["hora"], p["duracion"], p["campo"], p["categoria"], p["fase"],
                                 p.get("grupo"), p.get("eliminatoria"), lid, vid, lf, vf,
                                 p["vestuario_local"], p["vestuario_visitante"]]) + ");\n")
w("\ncommit;\n")
