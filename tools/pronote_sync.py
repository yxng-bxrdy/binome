"""Pronote -> Binôme: frees the slots of cancelled classes and blocks added ones, for the next 14 days.

Runs on the student's own computer:  ~/.config/binome/pronote/venv/bin/python tools/pronote_sync.py raphael
Credentials: ~/.config/binome/pronote/cred-<who>.json (Pronote token, renewed at every run) and
~/.config/binome/env (Supabase). Nothing secret lives in this repository.

How it decides: on each day, the time Pronote says the student is in class (non-cancelled lessons)
is compared with the Binôme timetable. School time that Pronote leaves empty becomes free
("Pronote : prof absent…"); lessons outside the timetable become busy ("Pronote : cours ajouté").
Daily breaks never count. Changes are written as exceptions whose label starts with "Pronote".
"""

import datetime as dt
import json
import os
import sys
import urllib.request
import uuid

import pronotepy

HOME = os.path.expanduser('~/.config/binome')
WHO = sys.argv[1]
DAYS = 14
MIN = 15  # ignore differences shorter than this (minutes)
PREFIX = 'Pronote'

env = {}
for line in open(f'{HOME}/env'):
    if '=' in line:
        k, v = line.strip().split('=', 1)
        env[k] = v
URL, KEY = env['SUPABASE_URL'], env['SUPABASE_SERVICE_ROLE_KEY']


def rest(path, method='GET', body=None, prefer=None):
    req = urllib.request.Request(f'{URL}/rest/v1/{path}', method=method, data=json.dumps(body).encode() if body is not None else None)
    req.add_header('apikey', KEY)
    req.add_header('Authorization', f'Bearer {KEY}')
    req.add_header('Content-Type', 'application/json')
    if prefer:
        req.add_header('Prefer', prefer)
    with urllib.request.urlopen(req) as r:
        t = r.read()
        return json.loads(t) if t else None


# ---------- intervals (minutes from midnight) ----------

def merge(iv):
    out = []
    for s, e in sorted(iv):
        if out and s <= out[-1][1]:
            out[-1][1] = max(out[-1][1], e)
        else:
            out.append([s, e])
    return out


def minus(a, b):
    out = []
    for s, e in a:
        cur = [[s, e]]
        for bs, be in b:
            nxt = []
            for cs, ce in cur:
                if be <= cs or bs >= ce:
                    nxt.append([cs, ce])
                else:
                    if bs > cs:
                        nxt.append([cs, bs])
                    if be < ce:
                        nxt.append([be, ce])
            cur = nxt
        out += cur
    return [x for x in out if x[1] - x[0] >= MIN]


mins = lambda t: t.hour * 60 + t.minute
hm = lambda m: f'{m // 60}h{m % 60:02d}'.replace('h00', 'h')
DAYS_FR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']


# ---------- Pronote ----------

cred_path = f'{HOME}/pronote/cred-{WHO}.json'
client = pronotepy.Client.token_login(**json.load(open(cred_path)))
with open(cred_path, 'w') as f:  # the token changes at every login: save the new one at once
    json.dump(client.export_credentials(), f)
os.chmod(cred_path, 0o600)

today = dt.date.today()
lessons = client.lessons(today, today + dt.timedelta(days=DAYS - 1))

# ---------- Binôme ----------

blocks = rest(f'school_blocks?select=*&member=eq.{WHO}')
settings = {r['key']: r['value'] for r in rest('settings?select=*')}
pauses = [[p['start'], p['end']] for p in (settings.get('daily_pauses') or {}).get(WHO, [])]
ref = settings.get('parity_ref', {'monday': '2026-11-30', 'parity': 'Q2'})
ref_monday = dt.date.fromisoformat(ref['monday'])
vacations = settings.get('vacations', [])
old = rest(f'exceptions?select=*&member=eq.{WHO}&label=like.{PREFIX}*&date=gte.{today.isoformat()}')
members = {m['slug']: m['name'] for m in rest('members?select=slug,name')}


def parity(d):
    weeks = round(((d - dt.timedelta(days=d.weekday())) - ref_monday).days / 7)
    return ref['parity'] if weeks % 2 == 0 else ('Q2' if ref['parity'] == 'Q1' else 'Q1')


def on_vacation(d):
    return any(v['from'] <= d.isoformat() <= v['to'] for v in vacations)


new = []
for i in range(DAYS):
    d = today + dt.timedelta(days=i)
    if d.weekday() >= 5 or on_vacation(d):
        continue
    day_lessons = [l for l in lessons if l.start.date() == d]
    active = merge([[mins(l.start), mins(l.end)] for l in day_lessons if not l.canceled])
    cancelled = [l for l in day_lessons if l.canceled and (l.status or '').lower() != 'eleve détaché']
    school = merge([[b['start_min'], b['end_min']] for b in blocks if b['weekday'] == d.isoweekday() and b['parity'] in ('all', parity(d))])
    if not day_lessons and school:
        continue  # nothing published for that day: don't guess
    for s, e in minus(minus(school, active), pauses):
        why = next((l for l in cancelled if mins(l.start) < e and mins(l.end) > s), None)
        what = (why.status or 'cours annulé').lower() if why else 'pas cours'
        subj = f' ({why.subject.name.capitalize()})' if why and why.subject else ''
        new.append({'kind': 'free', 'date': d.isoformat(), 'start_min': s, 'end_min': e, 'label': f'{PREFIX} : {what}{subj}'})
    for s, e in minus(minus(active, school), pauses):
        l = next((l for l in day_lessons if not l.canceled and mins(l.start) < e and mins(l.end) > s), None)
        subj = f' ({l.subject.name.capitalize()})' if l and l.subject else ''
        new.append({'kind': 'busy', 'date': d.isoformat(), 'start_min': s, 'end_min': e, 'label': f'{PREFIX} : cours ajouté{subj}'})

if '--essai' in sys.argv:
    for x in new:
        print('  ', x['kind'], x['date'], hm(x['start_min']), hm(x['end_min']), x['label'])
    sys.exit(0)

key = lambda x: (x['kind'], x['date'], x['start_min'], x['end_min'])
old_keys = {key(x) for x in old}
new_keys = {key(x) for x in new}

# replace the Pronote exceptions of the coming days
for x in old:
    if key(x) not in new_keys:
        rest(f"exceptions?id=eq.{x['id']}", method='DELETE')
added = [x for x in new if key(x) not in old_keys]
if added:
    rest('exceptions', 'POST', [{**x, 'id': str(uuid.uuid4()), 'member': WHO, 'weekday': None, 'from_date': None} for x in added], prefer='return=minimal')

# tell both, only about what is new
name = members.get(WHO, WHO)
for x in added:
    d = dt.date.fromisoformat(x['date'])
    when = f"{DAYS_FR[d.weekday()]} {d.day} de {hm(x['start_min'])} à {hm(x['end_min'])}"
    what = x['label'].split(' : ', 1)[1]
    msg = (f'Pronote, {name} : {what} {when}. Créneau libéré.' if x['kind'] == 'free'
           else f'Pronote, {name} : {what} {when}. Créneau bloqué.')
    a = {'id': str(uuid.uuid4()), 'type': 'busy', 'actor': 'claude', 'task_id': None, 'message': msg, 'target': 'both'}
    rest('activity', 'POST', a, prefer='return=minimal')
    try:
        req = urllib.request.Request(f'{URL}/functions/v1/push', method='POST', data=json.dumps({'activity_id': a['id']}).encode())
        for k, v in {'apikey': KEY, 'Authorization': f'Bearer {KEY}', 'x-cron-secret': env.get('CRON_SECRET', ''), 'Content-Type': 'application/json'}.items():
            req.add_header(k, v)
        urllib.request.urlopen(req).read()
    except Exception as e:  # the message is in the feed anyway
        print('notification non envoyée :', e)

print(f'{dt.datetime.now():%Y-%m-%d %H:%M} {WHO} : {len(lessons)} cours lus, {len(added)} changement(s) nouveau(x), {len(old) - len(old_keys & new_keys)} retiré(s).')
for x in added:
    print('  ', x['date'], hm(x['start_min']), hm(x['end_min']), x['label'])
