import io
import tarfile
import pytest
from scripts.backup import backup, restore, verify


def test_round_trip_preserves_persistent_state(tmp_path):
    data = tmp_path / 'data'
    (data / 'coach').mkdir(parents=True)
    (data / 'coach' / 'sessions.sqlite3').write_bytes(b'durable study history')
    archive = tmp_path / 'backup.tar.gz'
    backup(data, archive)
    target = tmp_path / 'restored'
    restore(archive, target)
    assert (target / 'coach' / 'sessions.sqlite3').read_bytes() == b'durable study history'
    with pytest.raises(ValueError, match='empty'):
        restore(archive, target)


def test_restore_rejects_path_traversal(tmp_path):
    archive = tmp_path / 'bad.tar.gz'
    with tarfile.open(archive, 'w:gz') as tar:
        entry = tarfile.TarInfo('../outside')
        entry.size = 1
        tar.addfile(entry, io.BytesIO(b'x'))
    with pytest.raises(ValueError, match='Unsafe'):
        verify(archive)


def test_restore_includes_real_profile_and_queued_upload(tmp_path, monkeypatch):
    from app.config import get_base_settings
    from app import profile
    settings = get_base_settings()
    data = tmp_path / 'source'
    monkeypatch.setattr(settings, 'profiles_dir', str(data / 'profiles'))
    monkeypatch.setattr(settings, 'storage_backend', 'files')
    profile.save(profile.LearnerProfile(display_name='Test learner', onboarded=True), 'u-one')
    upload = data / 'jobs' / 'files' / 'u-one' / 'pending.pdf'
    upload.parent.mkdir(parents=True)
    upload.write_bytes(b'%PDF-fixture')
    archive = tmp_path / 'snapshot.tar.gz'
    backup(data, archive)
    restored = tmp_path / 'restore'
    restore(archive, restored)
    monkeypatch.setattr(settings, 'profiles_dir', str(restored / 'profiles'))
    assert profile.load('u-one').display_name == 'Test learner'
    assert (restored / upload.relative_to(data)).read_bytes() == b'%PDF-fixture'
