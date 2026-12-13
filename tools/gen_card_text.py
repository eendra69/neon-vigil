"""Generate src/game/cardText.ts from the card-database spreadsheet.

Rules text is used verbatim. Only proper names (cards, characters, teams, places,
villain groups) are swapped for Neon Vigil's own names. Flavor text is not used.
Usage: python3 tools/gen_card_text.py <xlsx> <mine.json>
"""
import json, re, sys
from collections import OrderedDict
import openpyxl

xlsx, mine_path = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(xlsx)
mine = json.load(open(mine_path))

names = {}          # spreadsheet proper name -> Neon Vigil name
texts = {}          # card id -> text
schemes = {}

def strip(n):
    return re.sub(r'\s*\((Transformed)\)', '', n).replace(' [ASR]', '').strip()

# ---- heroes (paired by position)
rows = OrderedDict()
for r in wb['Heroes'].iter_rows(min_row=2, values_only=True):
    if r[0]: rows.setdefault(r[0], []).append(r)
for (hname, hrows), mset in zip(rows.items(), mine['heroes']):
    names[hname] = mset['name']
    names[re.sub(r'\s*\(.*\)', '', hname)] = mset['name']
    for r, (cid, cname) in zip(hrows, mset['cards']):
        names[strip(r[2])] = cname
        texts[cid] = r[9]

# ---- villains / henchmen
groups = OrderedDict()
for r in wb['Villains & Henchmen'].iter_rows(min_row=2, values_only=True):
    if r[0]: groups.setdefault(r[1], []).append(r)
for (gname, grows), mg in zip(groups.items(), mine['villains']):
    names[gname] = mg['name']
    for r, (cid, cname) in zip(grows, mg['cards']):
        if r[2] != gname: names[r[2]] = cname
        t = (r[6] or '').strip()
        texts[cid] = '' if t.startswith('(No special') else t

# ---- masterminds + tactics
mm_rows = OrderedDict()
for r in wb['Masterminds & Tactics'].iter_rows(min_row=2, values_only=True):
    if r[0]: mm_rows.setdefault(r[0], []).append(r)
mms = mine['masterminds']
for i, (mname, mrows) in enumerate(mm_rows.items()):
    std, epic = mms[2 * i], mms[2 * i + 1]
    names[mname] = std['name']
    tactic_rows = [r for r in mrows if r[1] == 'Tactic']
    for r in mrows:
        t = re.sub(r'\s*\(Flavor:.*?\)\s*$', '', (r[6] or '').strip())
        if r[1] == 'Mastermind (Standard)': texts[std['id']] = t
        elif r[1] == 'Mastermind (Epic)': texts[epic['id']] = t
    for r, (tid, tname) in zip(tactic_rows, std['tactics']):
        names[r[2]] = tname
        texts[tid] = re.sub(r'\s*\(Flavor:.*?\)\s*$', '', (r[6] or '').strip())

# ---- schemes
for r, (sid, sname) in zip([r for r in wb['Schemes'].iter_rows(min_row=2, values_only=True) if r[0]], mine['schemes']):
    names[r[0]] = sname
    special = '' if (r[2] or '-').strip() == '-' else r[2].strip() + '\n'
    schemes[sid] = {'setup': r[1].strip(), 'text': special + r[3].strip(), 'evil': r[4].strip()}

# ---- special bystanders
misc = dict(mine['misc'])
for r in wb['Starters & Misc'].iter_rows(min_row=2, values_only=True):
    if r[0] == 'Special Bystander':
        pass
sb = [r for r in wb['Starters & Misc'].iter_rows(min_row=2, values_only=True) if r[0] == 'Special Bystander']
for r, cid in zip(sb, ['by_reporter', 'by_pilot', 'by_engineer', 'by_anchor']):
    names[r[1]] = misc[cid]
    texts[cid] = r[5]

# ---- other proper nouns in rules text
names.update({
    'Justice League Dark': 'Occult Circle', 'Justice League': 'Aegis League', 'Titans': 'Ascendants', 'Birds of Prey': 'Night Owls',
    'Gotham City or Arkham Asylum Villain Group': 'Low City Underworld Villain Group', 'Gotham City': 'Halcyon City',
    'Any Rogues Villain Group': 'Frostline Gang', 'Rogues': 'Frostline Gang',
    'Devolved Pigs': 'Hexed Swine', 'Devolved Pig': 'Hexed Swine', 'LexCorp Tycoon': 'Boardroom', 'LexCorp Warsuit': 'War-Rig',
    'H.I.V.E. Soldier': 'Swarm Trooper', 'Kobra Cult Virologist': 'Cult Virologist', 'Mankind Liberation Front': 'Insurgent',
    'Amazon Warriors': 'Shieldmaidens', 'Amazon Warrior': 'Shieldmaiden', 'Labor of Superman': 'Trial of Paragon',
    'Failure of Superman': 'Failure of Paragon', 'Labors': 'Trials', 'S.T.A.R. Labs': 'Biovault', 'Quonar Mooner [Martian Manhunter]': 'True Form',
    'Mirror Master': 'Looking-Glass', 'Superman': 'Paragon', 'Wonder Woman': 'Valkyr', 'Batarang': 'Wingblade',
    'Kryptonian': 'Sunborn', 'Neptune': 'the Deep', 'Atlantis': 'the Depths', 'Tamaran': 'Homeworld',
})
TOKENS = {'[Strength]': '[strength]', '[Instinct]': '[instinct]', '[Covert]': '[covert]', '[Tech]': '[tech]', '[Ranged]': '[ranged]',
          '[Justice League Dark]': '[occult]', '[Justice League]': '[aegis]', '[Titans]': '[ascendant]', '[Birds of Prey]': '[owls]'}

keys = sorted([k for k in names if k], key=len, reverse=True)
tok_re = re.compile('|'.join(re.escape(k) for k in sorted(TOKENS, key=len, reverse=True)))
name_re = re.compile(r'(?<![\w\[])(' + '|'.join(re.escape(k) for k in keys) + r')(?![\w])')

def swap(t):
    t = tok_re.sub(lambda m: TOKENS[m.group(0)], t)
    t = name_re.sub(lambda m: names[m.group(1)], t)
    t = t.replace('][', '] [').replace('\n', ' ').replace('a "Insurgent"', 'an "Insurgent"')
    return re.sub(r'\s+', ' ', t).strip()

out = ['// Generated by tools/gen_card_text.py from the card-database spreadsheet.',
       '// Rules text is verbatim; only proper names are replaced with Neon Vigil names. Do not edit by hand.',
       '', 'export const CARD_TEXT: Record<string, string> = {']
for cid, t in texts.items():
    out.append(f'  {json.dumps(cid)}: {json.dumps(swap(t), ensure_ascii=False)},')
out += ['};', '', 'export const SCHEME_TEXT: Record<string, { setup: string; text: string; evil: string }> = {']
for sid, s in schemes.items():
    out.append(f'  {json.dumps(sid)}: {{ setup: {json.dumps(swap(s["setup"]), ensure_ascii=False)}, text: {json.dumps(swap(s["text"]), ensure_ascii=False)}, evil: {json.dumps(swap(s["evil"]), ensure_ascii=False)} }},')
out.append('};')
open('src/game/cardText.ts', 'w').write('\n'.join(out) + '\n')
# leftover check: any original names still present?
leak = [k for k in ['Superman', 'Batman', 'Wonder', 'Lantern', 'Flash', 'Hawk', 'Martian', 'Arrow', 'Aqua', 'Starfire', 'Nightwing', 'Cyborg', 'Canary', 'Zatanna',
        'Joker', 'Luthor', 'Lex', 'Circe', 'Deathstroke', 'Gotham', 'Bizarro', 'Justice', 'Titan', 'Kobra', 'Amazon', 'Krypton', 'Bruce', 'Clark', 'Barry', 'Oliver', 'Psycho', 'Penguin', 'Grundy', 'Grodd']
        if any(k in swap(t) for t in list(texts.values()) + [x for s in schemes.values() for x in s.values()])]
print('cards', len(texts), 'schemes', len(schemes), 'leaks', leak)
