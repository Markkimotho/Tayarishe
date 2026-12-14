"""Validate release configuration without printing any configured values."""
import argparse
import ipaddress
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit

from services.billing.billing.packs import STORE_PACKS


def public_https(value, *, origin=False):
    try:
        url = urlsplit(value)
        host = (url.hostname or '').lower().rstrip('.')
        if (url.scheme != 'https' or not host or url.username is not None or url.password is not None
                or url.port == 0 or any(c.isspace() or c == '\\' for c in value)):
            return False
        if origin and (url.path not in ('', '/') or url.query or url.fragment):
            return False
        try:
            return ipaddress.ip_address(host).is_global
        except ValueError:
            return (len(host) <= 253 and '.' in host
                    and all(re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', part) for part in host.split('.'))
                    and not host.split('.')[-1].isdigit()
                    and not re.search(r'(^|\.)(localhost|test|invalid|example|local|internal|example\.(org|net|com))$', host))
    except ValueError:
        return False


def missing(env, mobile=False):
    def get(key):
        return env.get(key, '').strip()

    if mobile:
        errors = [key for key, prefix in [('EXPO_PUBLIC_REVENUECAT_IOS_KEY','appl_'),
                  ('EXPO_PUBLIC_REVENUECAT_ANDROID_KEY','goog_')]
                  if not get(key).startswith(prefix) or len(get(key)) <= len(prefix)]
        if not public_https(get('EXPO_PUBLIC_API_URL'), origin=True):
            errors.append('EXPO_PUBLIC_API_URL')
        return errors

    required = ('APP_DB_PASSWORD', 'LOGTO_DB_PASSWORD', 'BILLING_DB_PASSWORD', 'BILLING_SERVICE_TOKEN',
                'GATEWAY_API_KEY', 'GATEWAY_ADMIN_KEY', 'OIDC_AUDIENCE', 'OIDC_WEB_CLIENT_ID',
                'OIDC_NATIVE_CLIENT_ID', 'LOGTO_MANAGEMENT_APP_ID', 'LOGTO_MANAGEMENT_APP_SECRET',
                'REVENUECAT_WEBHOOK_AUTH', 'GRAFANA_ADMIN_PASSWORD')
    errors = [key for key in required if not get(key) or get(key).lower() in {'changeme','admin','placeholder'}]
    for key in ('PUBLIC_HOST', 'AUTH_HOST'):
        if not public_https('https://' + get(key), origin=True) or '/' in get(key):
            errors.append(key)
    if get('PUBLIC_HOST') and get('PUBLIC_HOST').casefold() == get('AUTH_HOST').casefold():
        errors.append('AUTH_HOST')
    for key in ('PRIVACY_URL','SUPPORT_URL','TERMS_URL'):
        if not public_https(get(key)):
            errors.append(key)
    if get('OIDC_NATIVE_CLIENT_ID') and get('OIDC_NATIVE_CLIENT_ID') == get('OIDC_WEB_CLIENT_ID'):
        errors.append('OIDC_NATIVE_CLIENT_ID')
    try:
        products = json.loads(get('REVENUECAT_PRODUCTS'))
        if not isinstance(products, dict) or not products or not all(
                k and k == k.strip() and isinstance(v, str) and v in STORE_PACKS for k,v in products.items()):
            errors.append('REVENUECAT_PRODUCTS')
    except ValueError:
        errors.append('REVENUECAT_PRODUCTS')
    for key in ('METRICS_TOKEN_FILE','INCIDENT_WEBHOOK_FILE'):
        try:
            path = Path(get(key))
            if not path.is_absolute() or not path.is_file() or path.stat().st_size > 8192:
                raise ValueError
            value = path.read_text().strip()
            if key == 'METRICS_TOKEN_FILE':
                if not re.fullmatch(r'[!-~]{32,}', value):
                    errors.append(key)
            elif not public_https(value):
                errors.append(key)
        except (OSError, ValueError):
            errors.append(key)
    return sorted(set(errors))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('environment', choices=['hosted', 'mobile'])
    target = parser.parse_args().environment
    errors = missing(os.environ, mobile=target == 'mobile')
    print(json.dumps(dict(environment=target, configuration_passed=not errors, missing_or_invalid=errors)))
    return int(bool(errors))


if __name__ == '__main__':
    raise SystemExit(main())
