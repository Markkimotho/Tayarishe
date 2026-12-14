import pytest
from scripts.launch_config import missing, public_https


@pytest.mark.parametrize('link', ['https://127.0.0.1', 'https://192.168.2.1', 'https://[::1]', 'https://host.invalid',
    'https://app.example.com', 'https://user:secret@study.co.ke', 'http://study.co.ke', 'https://[bad', 'https://a.local'])
def test_release_links_must_be_public_origins(link):
    assert not public_https(link)


def test_configuration_checks_are_separate_and_do_not_print_secrets(tmp_path):
    token, webhook = tmp_path / 'token', tmp_path / 'webhook'
    token.write_text('x' * 40)
    webhook.write_text('https://alerts.study.co.ke/private')
    env = dict.fromkeys(missing({}), 'fixture')
    env.update(AUTH_HOST='auth.study.co.ke', PUBLIC_HOST='study.co.ke', OIDC_NATIVE_CLIENT_ID='phone',
               METRICS_TOKEN_FILE=str(token), INCIDENT_WEBHOOK_FILE=str(webhook),
               PRIVACY_URL='https://study.co.ke/privacy', SUPPORT_URL='https://study.co.ke/support',
               TERMS_URL='https://study.co.ke/terms', REVENUECAT_PRODUCTS='{"pack":"store-5"}')
    assert missing(env) == []
    token.write_text('too-short')
    env.update(SUPPORT_URL='https://user:secret@host.co.ke', REVENUECAT_PRODUCTS='{"pack":"fake"}')
    assert missing(env) == ['METRICS_TOKEN_FILE','REVENUECAT_PRODUCTS','SUPPORT_URL']
    mobile = dict(EXPO_PUBLIC_API_URL='https://study.co.ke', EXPO_PUBLIC_REVENUECAT_IOS_KEY='appl_fixture',
                  EXPO_PUBLIC_REVENUECAT_ANDROID_KEY='goog_fixture')
    assert not missing(mobile, mobile=True)
    assert missing(dict(mobile, EXPO_PUBLIC_API_URL='https://study.co.ke/api'), mobile=True) == ['EXPO_PUBLIC_API_URL']
