"""Simple analysis fixture."""

VALUE = 3


def greet(name: str, punctuation: str = "!") -> str:
    """Return a greeting."""
    return format_name(name) + punctuation


def format_name(name: str) -> str:
    return name.strip()


if __name__ == "__main__":
    print(greet("world"))
