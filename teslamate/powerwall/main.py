"""Reads the Powerwall through the owner's Tesla account and sends it to Homeboard. Only outgoing connections."""
import json
import logging
import os
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import urljoin, urlparse

import pypowerwall

from reading import reading

EVERY, LATER = 60, 300  # seconds between readings, and after something that will not fix itself soon
URL, TOKEN, EMAIL = (os.environ.get(k, '').strip() for k in ('HOMEBOARD_URL', 'HOMEBOARD_TOKEN', 'PW_EMAIL'))
AUTH = os.environ.get('PW_AUTH_PATH', '/auth')
SETUP = 'docker compose run --rm powerwall python -m pypowerwall setup -headless -email=YOUR_TESLA_EMAIL'


def say(text):
    print(text, flush=True)


def send(body):
    request = urllib.request.Request(urljoin(URL, '/api/energy/readings'), data=json.dumps(body).encode(), method='POST',
                                     headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {TOKEN}'})
    with urllib.request.urlopen(request, timeout=20):
        pass


def connect():
    if not EMAIL or not os.path.exists(os.path.join(AUTH, '.pypowerwall.auth')):
        say(f'The home battery is not set up. Put PW_EMAIL in .env, then run: {SETUP}')
        return None
    home = pypowerwall.Powerwall(host='', email=EMAIL, cloudmode=True, authpath=AUTH, failover=False)
    if home.is_connected():
        say('Connected to Tesla.')
        return home
    say(f'Tesla would not let us in. Sign in again: {SETUP}')
    return None


def main():
    where = urlparse(URL)
    if not TOKEN or not where.hostname or (where.scheme != 'https' and where.hostname not in ('localhost', '127.0.0.1')):
        say('Set HOMEBOARD_URL (starting with https://) and HOMEBOARD_TOKEN in .env.')
        sys.exit(1)
    logging.basicConfig(level=logging.CRITICAL)  # the library's own messages can carry account details
    home, working = None, False
    while True:
        wait = EVERY
        try:
            home = home or connect()
            body = home and reading(home.level(scale=True), home.power())  # scale: the figure the Tesla app shows
            if body:
                send(body)
                if not working:
                    say('Homeboard is receiving the home battery.')
                working = True
            else:
                if home:
                    say('Tesla gave no battery level this time.')
                home, working, wait = None, False, LATER
        except urllib.error.HTTPError as e:
            working, wait = False, LATER
            say('Homeboard refused the token. Create a new one in Setup.' if e.code == 401 else f'Homeboard answered {e.code}.')
        except Exception as e:  # the network or Tesla: try again later, and never stop
            home, working, wait = None, False, LATER
            say(f'Could not read or send ({type(e).__name__}). Trying again in {LATER // 60} minutes.')
        time.sleep(wait)


if __name__ == '__main__':
    main()
