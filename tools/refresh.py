"""Rebuild the listings in units.json from the property's public website.

Reads every floor plan page in the site's sitemap. If the result looks wrong,
it exits with an error and leaves the current listings alone.
"""
import concurrent.futures as cf, datetime as dt, html, json, re, sys, time, urllib.request
from zoneinfo import ZoneInfo

SITE = 'https://www.legacynorthapts.com'
TZ = ZoneInfo('America/Chicago')
MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()
CARD = re.compile(r'available-unit__name">Unit #([^<]+)</div>\s*<div data-property-unit-id="(\d+)"[^>]*>([^<]*)</div>'
                  r'.*?class="available-date">([^<]+)<', re.S)


def get(url):
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'property-map-finder inventory refresh'})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read().decode('utf-8', 'replace')
        except Exception as e:
            err = e
            time.sleep(2 ** attempt)
    raise RuntimeError(f'{url}: {err}')


def move_in(text, today):
    if 'now' in text.lower():
        return today.isoformat()
    m = re.search(r'([A-Z][a-z]{2})[a-z]*\.? (\d{1,2})(?:,? (\d{4}))?', text)
    if not m or m[1] not in MONTHS:
        raise ValueError(f'date not readable: {text!r}')
    mo, d = MONTHS.index(m[1]) + 1, int(m[2])
    day = dt.date(int(m[3]) if m[3] else today.year, mo, d)
    if not m[3] and (today - day).days > 60:      # "Feb 2" seen in December is next year
        day = day.replace(year=day.year + 1)
    elif not m[3] and (day - today).days > 270:   # "Dec 29" seen in January is last year
        day = day.replace(year=day.year - 1)
    return max(day, today).isoformat()


def rent(text):
    m = re.search(r'\d[\d,]*', text or '')
    return int(m[0].replace(',', '')) if m else 0


def read_plan(url, today):
    page = get(url)
    title = html.unescape(re.search(r'<title>([^<]*)', page)[1])
    code = re.search(r'\b(E[A-Z]|[12][A-Z]{1,2})\b', title)
    cards = CARD.findall(page)
    if len(cards) != page.count('class="unit-details"'):
        raise ValueError(f'{url}: page layout changed')
    if not cards:
        return []
    live = {}
    path = re.search(r'data-units-json-path="([^"]+)"', page)
    if path:                                       # the site overwrites page prices with this feed
        feed = json.loads(get(SITE + html.unescape(path[1]).replace(':', '%3A')))
        live = {u['propertyUnitID']: u['minRent'] for u in feed.get('units') or []}
    return [dict(u=u.strip(), plan=code[1] if code else title, premier=int('premier' in title.lower()),
                 price=rent(live.get(i)) or rent(p), date=move_in(d, today), status='available')
            for u, i, p, d in cards]


def main():
    now = dt.datetime.now(TZ)
    data = json.load(open('units.json'))
    mapped = {x[0] for s in json.load(open('property.json'))['stacks'] for x in s['u']}
    urls = sorted({u for u in re.findall(r'<loc>([^<]+)', get(SITE + '/sitemap.xml'))
                   if re.search(r'/floor-plan/[^/]+/[^/]+\.html$', u)})
    if len(urls) < 60:
        sys.exit(f'Only {len(urls)} floor plan pages found. Listings left as they were.')
    with cf.ThreadPoolExecutor(3) as pool:         # any page that fails stops the whole refresh
        rows = [r for plan in pool.map(lambda u: read_plan(u, now.date()), urls) for r in plan]

    before = {u['u']: u for u in data['units']}
    units, skipped = {}, []
    for r in rows:
        if r['u'] not in mapped or r['plan'] not in data['plans'] or not 600 <= r['price'] <= 6000:
            skipped.append(f"{r['u']} {r['plan']} ${r['price']}")
            continue
        if 'balcony' in before.get(r['u'], {}):
            r['balcony'] = before[r['u']]['balcony']
        units[r['u']] = r
    if len(units) < max(20, len(before) * .4) or len(skipped) > len(rows) * .1:
        sys.exit(f'{len(units)} units read, {len(before)} before, {len(skipped)} skipped. '
                 f'That looks wrong, so the listings were left as they were. {skipped[:10]}')

    added, gone = sorted(set(units) - set(before)), sorted(set(before) - set(units))
    moved = [u for u in units if u in before and units[u]['price'] != before[u]['price']]
    data['units'] = sorted(units.values(), key=lambda r: r['u'])
    data['updated'] = now.isoformat(timespec='minutes')
    json.dump(data, open('units.json', 'w'), separators=(',', ':'))
    print(f'{len(units)} units, {len(added)} new, {len(gone)} gone, {len(moved)} price changes')
    print('new:', *added); print('gone:', *gone); print('skipped:', *skipped)


main()
