"""In-memory ZIP extraction with traversal and resource guards."""

from __future__ import annotations

import io
import posixpath
import stat
import zipfile
from typing import Mapping

from app.security.errors import SecurityViolation


DEFAULT_LIMITS = {
    "max_files": 400,
    "max_file_bytes": 300_000,
    "max_decompressed_bytes": 30_000_000,
    "max_compression_ratio": 100,
}


def safe_extract_zip(data: bytes, limits: Mapping[str, int] | None = None) -> list[tuple[str, bytes]]:
    """Return safe regular files from a ZIP without writing to disk."""

    cfg = {**DEFAULT_LIMITS, **(limits or {})}
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except (zipfile.BadZipFile, ValueError) as exc:
        raise SecurityViolation("UNSUPPORTED_SOURCE", "Invalid ZIP archive") from exc

    files: list[tuple[str, bytes]] = []
    total = 0
    with archive:
        infos = archive.infolist()
        for info in infos:
            if info.is_dir():
                continue
            if len(files) >= cfg["max_files"]:
                raise SecurityViolation("INPUT_TOO_LARGE", "ZIP contains too many files")
            mode = (info.external_attr >> 16) & 0xFFFF
            file_type = stat.S_IFMT(mode)
            if stat.S_ISLNK(mode) or file_type not in {0, stat.S_IFREG}:
                raise SecurityViolation("UNSUPPORTED_SOURCE", "ZIP contains a special file")
            name = info.filename.replace("\\", "/")
            normalized = posixpath.normpath(name)
            if name.startswith("/") or normalized in {".", ".."} or normalized.startswith("../"):
                raise SecurityViolation("UNSUPPORTED_SOURCE", "ZIP contains a path traversal")
            if "\x00" in name:
                raise SecurityViolation("UNSUPPORTED_SOURCE", "ZIP contains a null byte in a path")
            if info.file_size > cfg["max_file_bytes"]:
                raise SecurityViolation("INPUT_TOO_LARGE", "ZIP member is too large")
            if info.compress_size == 0 and info.file_size:
                raise SecurityViolation("INPUT_TOO_LARGE", "ZIP compression ratio is unsafe")
            if info.compress_size and info.file_size / info.compress_size > cfg["max_compression_ratio"]:
                raise SecurityViolation("INPUT_TOO_LARGE", "ZIP compression ratio is unsafe")
            total += info.file_size
            if total > cfg["max_decompressed_bytes"]:
                raise SecurityViolation("INPUT_TOO_LARGE", "ZIP expands beyond the configured limit")
            try:
                content = archive.read(info)
            except (OSError, RuntimeError, zipfile.BadZipFile) as exc:
                raise SecurityViolation("UNSUPPORTED_SOURCE", "ZIP member could not be read") from exc
            files.append((normalized, content))
    return files
