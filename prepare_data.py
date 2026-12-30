#!/usr/bin/env python3
"""Prepara les dades de la visualització 'Escoles en context'.
Entrada: data/raw/*.csv  ->  Sortida: data/data.js, data/taula_municipis.csv
"""
import json, numpy as np, pandas as pd
R = 'data/raw/'
rd = lambda f: pd.read_csv(R+f, sep=';', encoding='utf-8-sig', keep_default_na=False, na_values=[''], low_memory=False)
mat, ava, nes, est, cen, gru = (rd(f) for f in ['eso-a-csv-01.csv','eso-a-csv-02.csv','eso-a-csv-03.csv','eso-a-csv-04.csv','eso-c-csv-01.csv','eso-c-csv-02.csv'])
rfdb = pd.read_csv(R+'rfdb_comarques_2023.csv', sep=';')
rfdb['key'] = rfdb.comarca.str.upper()

def tipus(df):
    col = next(c for c in ['Matrícula concertada','Concert','Centre amb concert','Concertat (S/N)'] if c in df)
    conc = df[col]
    return np.where(df.Naturalesa=='PÚBLIC','public', np.where(conc=='SI','concertat','privat'))
mat['tipus']=tipus(mat); ava['tipus']=tipus(ava); cen['tipus']=tipus(cen); gru['tipus']=tipus(gru)
N='Alumnes matriculats'; Z='Zona nacionalitat (agrupació)'; NE='Necessitats específiques de suport educatiu'
mat['nese']=(mat[NE]=='SI'); mat['estr']=(mat[Z]!='ESPANYA'); mat['retard']=mat.Edat>(mat.Nivell+11)
T=['public','concertat','privat']
def title(s): return s.str.title() if False else s

# --- Taula municipal ---
base = mat[['Codi municipi','Municipi','Codi comarca','Comarca','Codi àrea territorial','Àrea territorial']].drop_duplicates('Codi municipi').set_index('Codi municipi')
m = base.copy()
g = mat.groupby('Codi municipi')
m['mat'] = g[N].sum()
for t in T:
    s = mat[mat.tipus==t].groupby('Codi municipi')
    m[f'mat_{t}'] = s[N].sum()
    m[f'nese_{t}'] = mat[(mat.tipus==t)&mat.nese].groupby('Codi municipi')[N].sum()
    m[f'estr_{t}'] = mat[(mat.tipus==t)&mat.estr].groupby('Codi municipi')[N].sum()
m['nese'] = mat[mat.nese].groupby('Codi municipi')[N].sum()
m['estr'] = mat[mat.estr].groupby('Codi municipi')[N].sum()
for sx,k in [('DONA','d'),('HOME','h')]:
    s = mat[mat.Sexe==sx]
    m[f'mat_{k}'] = s.groupby('Codi municipi')[N].sum()
    m[f'nese_{k}'] = s[s.nese].groupby('Codi municipi')[N].sum()
    m[f'retard_{k}'] = s[s.retard].groupby('Codi municipi')[N].sum()
# avaluats
RES="Resultat de l'avaluació"
print(ava[RES].unique())
for sx,k in [('DONA','d'),('HOME','h')]:
    s = ava[ava.Sexe==sx]
    m[f'ava_{k}'] = s.groupby('Codi municipi')['Alumnes avaluats'].sum()
    pr = s[s[RES].str.contains('SENSE', case=False, na=False)]
    m[f'prom_{k}'] = pr.groupby('Codi municipi')['Alumnes avaluats'].sum()
    npm = s[s[RES].str.contains('NO PROMOCIONEN', case=False, na=False)]
    m[f'nprom_{k}'] = npm.groupby('Codi municipi')['Alumnes avaluats'].sum()
for t in T:
    s = ava[ava.tipus==t]
    m[f'ava_{t}'] = s.groupby('Codi municipi')['Alumnes avaluats'].sum()
    m[f'prom_{t}'] = s[s[RES].str.contains('SENSE', case=False, na=False)].groupby('Codi municipi')['Alumnes avaluats'].sum()
# centres i grups
m['centres'] = cen.groupby('Codi municipi').Centres.sum()
for t in T: m[f'centres_{t}'] = cen[cen.tipus==t].groupby('Codi municipi').Centres.sum()
m['grups'] = gru.groupby('Codi municipi').Grups.sum()
for t in T: m[f'grups_{t}'] = gru[gru.tipus==t].groupby('Codi municipi').Grups.sum()
m = m.fillna(0)
# renda comarcal
m['key']=m['Comarca'].str.upper()
m = m.merge(rfdb[['key','rfdb_per_habitant']], on='key', how='left', ).set_index(m.index)
print('municipis sense renda:', m.rfdb_per_habitant.isna().sum())
m = m.drop(columns='key')
# derivats
sd = lambda a,b: np.where(b>0, a/b, np.nan)
m['tx_nese'] = sd(m.nese,m.mat)*100
m['tx_estr'] = sd(m.estr,m.mat)*100
for t in T:
    m[f'tx_nese_{t}'] = sd(m[f'nese_{t}'],m[f'mat_{t}'])*100
    m[f'tx_estr_{t}'] = sd(m[f'estr_{t}'],m[f'mat_{t}'])*100
    m[f'pes_{t}'] = sd(m[f'mat_{t}'],m.mat)*100
    m[f'prom_tx_{t}'] = sd(m[f'prom_{t}'],m[f'ava_{t}'])*100
m['pes_priv'] = m.pes_concertat + m.pes_privat
m['brecha_nese'] = np.where((m.mat_public>=50)&((m.mat_concertat+m.mat_privat)>=50),
   m.tx_nese_public - sd(m.nese_concertat+m.nese_privat, m.mat_concertat+m.mat_privat)*100, np.nan)
m['brecha_estr'] = np.where((m.mat_public>=50)&((m.mat_concertat+m.mat_privat)>=50),
   m.tx_estr_public - sd(m.estr_concertat+m.estr_privat, m.mat_concertat+m.mat_privat)*100, np.nan)
m['tx_prom_d']=sd(m.prom_d,m.ava_d)*100; m['tx_prom_h']=sd(m.prom_h,m.ava_h)*100
m['brecha_genere_prom'] = np.where((m.ava_d>=30)&(m.ava_h>=30), m.tx_prom_d-m.tx_prom_h, np.nan)
m['tx_retard_d']=sd(m.retard_d,m.mat_d)*100; m['tx_retard_h']=sd(m.retard_h,m.mat_h)*100
m['tx_nese_d']=sd(m.nese_d,m.mat_d)*100; m['tx_nese_h']=sd(m.nese_h,m.mat_h)*100
m['alumnes_grup'] = sd(m.mat, m.grups)
m['ambdos'] = (m.mat_public>=50)&((m.mat_concertat+m.mat_privat)>=50)
m.index.name='codi'
out = m.reset_index().rename(columns={'Municipi':'municipi','Comarca':'comarca','Codi comarca':'codi_comarca','Àrea territorial':'area','Codi àrea territorial':'codi_area'})
SMALL = r"\b(De|Del|Dels|La|Les|El|Els|L'|D'|I|En|Sa|Ses|Es)\b"
def nice(x):
    t = x.str.title()
    t = t.str.replace(SMALL, lambda m: m.group(0).lower(), regex=True)
    return t.str.replace(r"^(\W*)(\w)", lambda m: m.group(1)+m.group(2).upper(), regex=True)
out['municipi']=nice(out.municipi)
cmap = {r.upper(): r for r in rfdb.comarca}
out['comarca']=out.comarca.str.upper().map(cmap)
out['area']=nice(out.area)
out.round(2).to_csv('data/taula_municipis.csv', index=False, sep=';')

# --- Nacional ---
nat = {}
nat['totals'] = dict(mat=int(mat[N].sum()), ava=int(ava['Alumnes avaluats'].sum()), centres=int(cen.Centres.sum()), grups=int(gru.Grups.sum()),
                     municipis=int(m.shape[0]), nese=int(mat[mat.nese][N].sum()), estr=int(mat[mat.estr][N].sum()))
# promocio per sexe x tipus x nivell
a = ava.copy(); a['res']=a[RES]
nat['promocio'] = [dict(sexe=r.Sexe, tipus=r.tipus, nivell=int(r.Nivell), res=r.res, n=int(r.n)) for r in a.groupby(['Sexe','tipus','Nivell','res'])['Alumnes avaluats'].sum().reset_index(name='n').itertuples()]
nat['mat_sexe'] = [dict(sexe=r.Sexe, tipus=r.tipus, nivell=int(r.Nivell), nese=bool(r.nese), retard=bool(r.retard), estr=bool(r.estr), n=int(r.n))
                   for r in mat.groupby(['Sexe','tipus','Nivell','nese','retard','estr'])[N].sum().reset_index(name='n').itertuples()]
zz = mat.groupby([Z,'tipus'])[N].sum().reset_index(name='n')
nat['zones'] = [dict(zona=a, tipus=b, n=int(c)) for a,b,c in zz.itertuples(index=False)]
nat['nese_motius'] = [dict(agrupacio=r.agr, motiu=r.mot, sexe=r.sx, tipus=r.tipus, n=int(r.n)) for r in nes.assign(tipus=tipus(nes)).rename(columns={'NESE agrupació':'agr','NESE descripció':'mot','Sexe':'sx'}).groupby(['agr','mot','sx','tipus']).Alumnes.sum().reset_index(name='n').itertuples()]
print(nes.columns.tolist(), est.columns.tolist())
nat['rfdb_cat'] = 20789
json.dump(nat, open('data/_nat.json','w'), ensure_ascii=False)
print(out.shape, nat['totals'])
muni = out.where(out.notna(), None).round(2).to_dict(orient='records')
rf = rfdb.rename(columns={'comarca':'nom'})[['nom','rfdb_per_habitant','index_catalunya_100']].to_dict(orient='records')
with open('data/data.js','w',encoding='utf-8') as f:
    f.write('window.DATA='+json.dumps(dict(municipis=muni, nacional=nat, rfdb=rf), ensure_ascii=False, separators=(',',':'))+';')
