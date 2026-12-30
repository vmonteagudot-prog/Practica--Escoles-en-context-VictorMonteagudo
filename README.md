# Escoles en context

Visualització interactiva del perfil de l'alumnat d'ESO a Catalunya (curs 2025/26): gènere, necessitats específiques de suport educatiu (NESE), origen i tipus de centre, municipi a municipi.
Pràctica final de Visualització de Dades · Màster de Ciència de Dades (UOC).

**Visualització en línia:** 
https://github.com/vmonteagudot-prog/Practica--Escoles-en-context-VictorMonteagudo/edit/main/README.md
## Executar-la en local
No cal instal·lar res. Obre `index.html`

```bash
python3 -m http.server 8000
# i visita http://localhost:8000
```

## Estructura
- `index.html`, `css/style.css`, `js/app.js`: pàgina i gràfics (D3 v7, inclòs a `js/`).
- `data/data.js`: dades preparades per a la pàgina. `data/geo.js`: límits municipals simplificats.
- `data/raw/`: CSV originals del Departament d'Educació i Formació Professional (Generalitat de Catalunya) i renda comarcal de l'Idescat.
- `data/taula_municipis.csv`: taula analítica d'un municipi per fila amb els indicadors derivats.
- `prepare_data.py`: script que genera `data/data.js` i la taula a partir de `data/raw/` (requereix Python 3, pandas i numpy).


## Fonts de dades
- Departament d'Educació i Formació Professional. *Estadístiques de l'ensenyament, curs actual, ESO.* https://educacio.gencat.cat/ca/departament/estadistiques/estadistiques-ensenyament/curs-actual/eso/
- Idescat. *Renda disponible bruta de les llars territorial, 2023.* https://idescat.cat/novetats/?id=5544
- Límits municipals: [es-atlas](https://github.com/martgnz/es-atlas) (Instituto Geográfico Nacional, CC BY 4.0).

## Llicències
Codi sota llicència MIT (vegeu `LICENSE`). D3 (ISC) i topojson-client (ISC) inclosos. Tipografies Bricolage Grotesque i Atkinson Hyperlegible sota SIL Open Font License. Comprova les condicions d'ús de les dades al portal d'origen.


