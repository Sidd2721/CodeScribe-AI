"""Small deterministic fixture."""

LIMIT = 3


def normalize(value: str) -> str:
    return value.strip()


def run(value: str) -> str:
    return normalize(value)
