"""Genera supabase/instalar.sql: esquema + datos en un único script compacto
(para pegarlo en el editor SQL de Supabase)."""
import json
import re
import sys

raiz = sys.argv[1]
d = json.load(open(f"{raiz}/src/data-torneo.json"))
esquema = open(f"{raiz}/supabase/schema.sql").read()
esquema = "\n".join(l for l in esquema.splitlines() if not l.strip().startswith("--"))
esquema = re.sub(r"\n{2,}", "\n", esquema)


def fuente(txt):
    m = re.match(r"(\d)\.º (\w+)$", txt)
    if m:
        return f"G:{m.group(2)}:{m.group(1)}"
    return "W:" + re.match(r"Ganador (\S+)$", txt).group(1)


cats = [[c["id"], c["nombre"], i, 2 if c["id"] == "AF14" else 1] for i, c in enumerate(d["categorias"], 1)]
eqs = [[e["id"], e["categoria"], e["grupo"], e["nombre"], e["vestuario"]] for e in d["equipos"]]
F = {"Grupos": "G", "Cuartos": "C", "Semifinal": "S", "Final": "F"}
pts = []
for p in d["partidos"]:
    g = p["fase"] == "Grupos"
    pts.append([int(p["id"][1:]), p["hora"], p["duracion"], p["campo"], p["categoria"], F[p["fase"]],
                p.get("grupo") or p.get("eliminatoria"),
                p["local"] if g else fuente(p["local"]),
                p["visitante"] if g else fuente(p["visitante"]),
                p["vestuario_local"], p["vestuario_visitante"]])
j = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":")).replace("'", "''")

datos = f"""
insert into categorias (id,nombre,orden,plazas)
select x->>0,x->>1,(x->>2)::int,(x->>3)::int from jsonb_array_elements('{j(cats)}') x;
insert into campos (id,nombre) select i,'Campo '||i from generate_series(1,8) i;
insert into equipos (id,categoria_id,grupo,nombre,vestuario)
select x->>0,x->>1,x->>2,x->>3,(x->>4)::int from jsonb_array_elements('{j(eqs)}') x;
insert into partidos (id,hora,duracion,campo_id,categoria_id,fase,grupo,eliminatoria,
 local_id,visitante_id,local_fuente,visitante_fuente,vestuario_local,vestuario_visitante)
select 'P'||lpad(x->>0,3,'0'),(x->>1)::time,(x->>2)::int,(x->>3)::int,x->>4,
 case x->>5 when 'G' then 'Grupos' when 'C' then 'Cuartos' when 'S' then 'Semifinal' else 'Final' end,
 case when x->>5='G' then x->>6 end, case when x->>5<>'G' then x->>6 end,
 case when x->>5='G' then x->>7 end, case when x->>5='G' then x->>8 end,
 case when x->>5<>'G' then x->>7 end, case when x->>5<>'G' then x->>8 end,
 (x->>9)::int,(x->>10)::int
from jsonb_array_elements('{j(pts)}') x;
"""
open(f"{raiz}/supabase/instalar.sql", "w").write(
    "-- XVII Torneo San Jorge 2027 · instalación completa (generado)\n" + esquema + datos)
