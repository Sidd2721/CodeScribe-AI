"""Safe, bounded zip inspection without writing files to disk."""

from __future__ import annotations

import io
import posixpath
import re
import stat
import zipfile
from collections.abc import Mapping
from pathlib import PurePosixPath
from typing import Any


class ZipRejected(ValueError):
    """The archive violates an extraction safety limit."""


def _limit(limits: Any, name: str, default: int) -> int:
    if limits is None:
        return default
    if isinstance(limits, Mapping):
        value = limits.get(name, limits.get(name.upper(), default))
    else:
        value = getattr(limits, name, default)
    return int(value)


def _safe_name(name: str, *, allow_dir: bool = False) -> tuple[str, bool]:
    normalized = name.replace("\\", "/")
    is_dir = normalized.endswith("/")
    if is_dir and allow_dir:
        normalized = normalized.rstrip("/")
    if not normalized or (is_dir and not allow_dir) or "\x00" in normalized or re.match(r"^[A-Za-z]:", normalized):
        raise ZipRejected("directories and invalid paths are not accepted")
    path = PurePosixPath(normalized)
    if path.is_absolute() or any(part in {"", ".", ".."} for part in path.parts):
        raise ZipRejected("archive path traversal rejected")
    if posixpath.normpath(normalized) != normalized:
        raise ZipRejected("archive path normalization rejected")
    return normalized, is_dir


def safe_extract_zip(data: bytes, limits: Any = None) -> list[tuple[str, bytes]]:
    """Read bounded regular files from a zip archive into memory."""

    if not isinstance(data, (bytes, bytearray)):
        raise TypeError("archive must be bytes")
    max_files = _limit(limits, "max_files", 400)
    max_file_bytes = _limit(limits, "max_file_bytes", 300_000)
    max_total = _limit(limits, "max_decompressed_bytes", 30_000_000)
    max_ratio = _limit(limits, "max_compression_ratio", 100)
    result: list[tuple[str, bytes]] = []
    total = 0
    file_count = 0
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except (zipfile.BadZipFile, ValueError) as exc:
        raise ZipRejected("invalid zip archive") from exc
    with archive:
        infos = archive.infolist()
        if len(infos) > max_files * 2 + 100:
            raise ZipRejected("archive contains too many entries")
        seen: set[str] = set()
        for info in infos:
            name, is_dir = _safe_name(info.filename, allow_dir=True)
            mode = (info.external_attr >> 16) & 0o177777
            mode_type = stat.S_IFMT(mode)
            if is_dir:
                if mode_type == stat.S_IFLNK or (mode_type and mode_type != stat.S_IFDIR):
                    raise ZipRejected("archive contains a non-regular directory")
                if info.file_size != 0 or len(archive.read(info)) != 0:
                    raise ZipRejected("archive directory entry must be empty")
                continue
            file_count += 1
            if file_count > max_files:
                raise ZipRejected("archive contains too many files")
            if name in seen:
                raise ZipRejected("archive contains duplicate paths")
            seen.add(name)
            if mode_type in {stat.S_IFLNK, stat.S_IFDIR} or (mode_type and mode_type != stat.S_IFREG):
                raise ZipRejected("archive contains a non-regular file")
            if info.file_size > max_file_bytes:
                raise ZipRejected("archive member is too large")
            if info.compress_size and info.file_size / info.compress_size > max_ratio:
                raise ZipRejected("archive compression ratio is too high")
            total += info.file_size
            if total > max_total:
                raise ZipRejected("archive is too large after decompression")
            try:
                content = archive.read(info)
            except (OSError, RuntimeError, zipfile.BadZipFile) as exc:
                raise ZipRejected("archive member could not be read") from exc
            if len(content) != info.file_size:
                raise ZipRejected("archive member size changed while reading")
            result.append((name, content))
    return result
