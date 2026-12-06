#!/usr/bin/env python3
"""The demo's admin and data, made through the web analytics app's own API, from this machine (Python's standard
library only; nothing is fetched from anywhere but the demo itself):

    python3 -I demo/umami-demo.py <address> < password-file

- the admin's default password (admin / umami, which the app seeds) replaced with the one read on the input (12
  characters or more), so the default never stays; a second run signs in with the new one and changes nothing;
- a demo website, "Allotment Society" (allotment.example, a made-up domain), made when it is not there;
- made-up page views of it, sent the way its tracker sends them (/api/send, a browser's user agent): a few visitors
  reading a few pages, all to the demo, nothing elsewhere.

It prints "The demo: ..." and never the password.
"""
import json
import sys
import urllib.error
import urllib.request

BASE = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://127.0.0.1:8792'
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
SITE = {'name': 'Allotment Society', 'domain': 'allotment.example'}
PAGES = [('/', 'Allotment Society'), ('/plots', 'Plots to let'), ('/events', 'Events'), ('/events/spring-meeting', 'Spring meeting'), ('/contact', 'Contact us')]
# Made-up visits: (a visitor's language and screen, the pages they read, where they came from).
VISITS = [
    ('en-GB', '1920x1080', ['/', '/plots', '/contact'], 'https://search.example/'),
    ('en-US', '1366x768', ['/', '/events', '/events/spring-meeting'], ''),
    ('de-DE', '390x844', ['/plots'], 'https://news.example/garden'),
    ('en-GB', '1440x900', ['/', '/events'], ''),
]


def call(method, path, data=None, token=None, ua=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(data).encode() if data is not None else None)
    req.add_header('Content-Type', 'application/json')
    req.add_header('User-Agent', ua or 'webship-demo')
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            body = res.read().decode() or '{}'
            return res.status, (json.loads(body) if body.strip().startswith(('{', '[')) else body)
    except urllib.error.HTTPError as e:
        return e.code, {}


def main():
    password = sys.stdin.readline().strip()
    if len(password) < 12:
        raise SystemExit('The demo password must be 12 characters or more.')
    status, body = call('POST', '/api/auth/login', {'username': 'admin', 'password': 'umami'})
    if status == 200:
        token = body['token']
        status, _ = call('POST', '/api/me/password', {'currentPassword': 'umami', 'newPassword': password}, token)
        if status != 200:
            raise SystemExit(f'The default admin password could not be changed (the app answered {status}).')
        said = 'its default password replaced'
    else:
        said = 'its password already set'
    status, body = call('POST', '/api/auth/login', {'username': 'admin', 'password': password})
    if status != 200:
        raise SystemExit(f'The admin could not sign in with the demo password (the app answered {status}).')
    token = body['token']
    status, body = call('GET', '/api/websites?pageSize=100', token=token)
    sites = body.get('data', []) if isinstance(body, dict) else []
    site = next((s for s in sites if s.get('domain') == SITE['domain']), None)
    if not site:
        status, site = call('POST', '/api/websites', SITE, token)
        if status != 200:
            raise SystemExit(f'The demo website could not be made (the app answered {status}).')
    titles = dict(PAGES)
    sent = 0
    for language, screen, pages, referrer in VISITS:
        for i, page in enumerate(pages):
            payload = {'website': site['id'], 'hostname': SITE['domain'], 'url': page, 'title': titles[page],
                       'language': language, 'screen': screen, 'referrer': referrer if i == 0 else ''}
            status, _ = call('POST', '/api/send', {'type': 'event', 'payload': payload}, ua=UA.replace('140.0', f'140.{len(language) + len(screen) + sent % 3}'))
            if status == 200:
                sent += 1
    print(f'The demo: the admin, {said}; the website "{SITE["name"]}" ({SITE["domain"]}); {sent} page views sent.')


if __name__ == '__main__':
    main()
