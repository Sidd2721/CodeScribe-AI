"""Runtime-generated malicious ZIP archive tests (AC-41)."""

from __future__ import annotations

import io
import stat
import zipfile

import pytest

from app.security import ZipRejected, safe_extract_zip


def _build_zip(
    entries: list[tuple[str, bytes, int | None]],
    *,
    compression: int = zipfile.ZIP_DEFLATED,
) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=compression) as zf:
        for filename, data, external_attr in entries:
            info = zipfile.ZipInfo(filename)
            info.compress_type = compression
            if external_attr is not None:
                info.external_attr = external_attr
            zf.writestr(info, data)
    return buf.getvalue()


@pytest.mark.parametrize(
    "malicious_name",
    [
        "../evil.py",
        "pkg/../../evil.py",
        "..\\evil.py",
        "/etc/passwd",
        "//etc/passwd",
        "\\Windows\\System32\\drivers\\etc\\hosts",
        "pkg/\x00evil.py",
    ],
)
def test_zip_slip_and_absolute_paths_rejected(malicious_name: str) -> None:
    payload = _build_zip([(malicious_name, b"print('pwned')\n", None)])
    with pytest.raises(ZipRejected):
        safe_extract_zip(payload)


def test_windows_drive_letter_path_rejected() -> None:
    payload = _build_zip([(r"C:\evil.py", b"print('pwned')\n", None)])
    with pytest.raises(ZipRejected):
        safe_extract_zip(payload)


def test_symlink_entry_rejected() -> None:
    symlink_attr = (stat.S_IFLNK | 0o777) << 16
    payload = _build_zip([("link.py", b"/etc/passwd", symlink_attr)])
    with pytest.raises(ZipRejected):
        safe_extract_zip(payload)


def test_special_fifo_entry_rejected() -> None:
    fifo_attr = (stat.S_IFIFO | 0o600) << 16
    payload = _build_zip([("pipe.py", b"", fifo_attr)])
    with pytest.raises(ZipRejected):
        safe_extract_zip(payload)


def test_zip_bomb_high_compression_ratio_rejected() -> None:
    # 200 KB of zeros compresses to < 1 KB (> 200:1 ratio, exceeding max_compression_ratio=100).
    payload = _build_zip([("bomb.py", b"0" * 200_000, None)], compression=zipfile.ZIP_DEFLATED)
    with pytest.raises(ZipRejected):
        safe_extract_zip(payload)


def test_file_count_flood_rejected() -> None:
    # Default MAX_FILES is 400.
    entries = [(f"mod_{i}.py", b"x = 1\n", None) for i in range(401)]
    payload = _build_zip(entries, compression=zipfile.ZIP_STORED)
    with pytest.raises(ZipRejected):
        safe_extract_zip(payload)


def test_per_file_size_exceeded_rejected() -> None:
    # Default MAX_FILE_BYTES is 300_000; use ZIP_STORED so compression ratio is 1:1.
    payload = _build_zip([("huge.py", b"a" * 300_001, None)], compression=zipfile.ZIP_STORED)
    with pytest.raises(ZipRejected):
        safe_extract_zip(payload)


def test_total_decompressed_size_exceeded_rejected() -> None:
    # Default MAX_DECOMPRESSED_BYTES is 30_000_000; 101 * 300_000 = 30_300_000 bytes.
    entries = [(f"part_{i}.py", b"a" * 300_000, None) for i in range(101)]
    payload = _build_zip(entries, compression=zipfile.ZIP_STORED)
    with pytest.raises(ZipRejected):
        safe_extract_zip(payload)


def test_valid_zip_extracts_cleanly() -> None:
    payload = _build_zip([("pkg/app.py", b"def ok():\n    return 1\n", None)])
    extracted = safe_extract_zip(payload)
    assert extracted == [("pkg/app.py", b"def ok():\n    return 1\n")]


def test_github_style_directory_entries_skipped_safely() -> None:
    dir_attr = (stat.S_IFDIR | 0o755) << 16
    payload = _build_zip(
        [
            ("repo-sha/", b"", dir_attr),
            ("repo-sha/pkg/", b"", dir_attr),
            ("repo-sha/pkg/app.py", b"def ok():\n    return 1\n", None),
        ]
    )
    assert safe_extract_zip(payload) == [("repo-sha/pkg/app.py", b"def ok():\n    return 1\n")]


def test_malicious_directory_entries_rejected() -> None:
    dir_attr = (stat.S_IFDIR | 0o755) << 16
    symlink_attr = (stat.S_IFLNK | 0o777) << 16
    with pytest.raises(ZipRejected):
        safe_extract_zip(_build_zip([("../evil/", b"", dir_attr)]))
    with pytest.raises(ZipRejected):
        safe_extract_zip(_build_zip([("evil/", b"payload", dir_attr)]))
    with pytest.raises(ZipRejected):
        safe_extract_zip(_build_zip([("linkdir/", b"", symlink_attr)]))
