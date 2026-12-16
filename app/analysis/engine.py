"""AST-only Python analysis with per-file fault isolation.

The engine deliberately accepts source text and produces facts.  It never
imports a target module or relies on runtime metadata, so analyzing a source
tree cannot execute code from that tree.
"""

from __future__ import annotations

import ast
import builtins
import hashlib
import os
from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from app.analysis.models import AnalysisResult


_BUILTIN_NAMES = frozenset(dir(builtins))
_STDLIB_ROOTS = frozenset(
    {
        "asyncio",
        "collections",
        "dataclasses",
        "functools",
        "itertools",
        "json",
        "logging",
        "math",
        "os",
        "pathlib",
        "re",
        "sys",
        "time",
        "typing",
        "uuid",
    }
)
_BRANCH_NODES = (ast.If, ast.For, ast.AsyncFor, ast.While, ast.Try, ast.IfExp, ast.With, ast.AsyncWith)


@dataclass(slots=True)
class _FileContext:
    path: str
    source: str
    tree: ast.Module
    module_id: str
    module_name: str


def _path(path: str) -> str:
    value = str(path).replace("\\", "/").lstrip("./")
    return value or "source.py"


def _module_name(path: str) -> str:
    normalized = path[:-3] if path.endswith(".py") else path
    parts = normalized.split("/")
    if parts[-1] == "__init__":
        parts.pop()
    return ".".join(part for part in parts if part) or "__main__"


def _signature(node: ast.FunctionDef | ast.AsyncFunctionDef) -> str:
    prefix = "async def" if isinstance(node, ast.AsyncFunctionDef) else "def"
    rendered_args = _unparse(node.args) or "..."
    rendered = f"{prefix} {node.name}({rendered_args})"
    if node.returns is not None:
        rendered += f" -> {_unparse(node.returns) or 'Any'}"
    return rendered


def _unparse(node: ast.AST | None) -> str | None:
    if node is None:
        return None
    try:
        return ast.unparse(node)
    except (AttributeError, RecursionError, ValueError):
        return None


def _docstring(node: ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef | ast.Module) -> str | None:
    try:
        value = ast.get_docstring(node, clean=False)
    except (RecursionError, ValueError):
        return None
    return value if isinstance(value, str) else None


def _annotation(node: ast.arg | None) -> str | None:
    return _unparse(node.annotation if node else None)


def _default_map(arguments: ast.arguments) -> dict[str, ast.expr | None]:
    positional = [*getattr(arguments, "posonlyargs", []), *arguments.args]
    defaults: dict[str, ast.expr | None] = {}
    missing = len(positional) - len(arguments.defaults)
    for index, argument in enumerate(positional):
        defaults[argument.arg] = arguments.defaults[index - missing] if index >= missing else None
    for argument, default in zip(arguments.kwonlyargs, arguments.kw_defaults):
        defaults[argument.arg] = default
    return defaults


def _parameters(arguments: ast.arguments) -> list[dict[str, Any]]:
    defaults = _default_map(arguments)
    result: list[dict[str, Any]] = []

    def add(argument: ast.arg, kind: str) -> None:
        default = defaults.get(argument.arg)
        result.append(
            {
                "name": argument.arg,
                "annotation": _annotation(argument),
                "default": _unparse(default),
                "kind": kind,
            }
        )

    for argument in getattr(arguments, "posonlyargs", []):
        add(argument, "positional_only")
    for argument in arguments.args:
        add(argument, "positional_or_keyword")
    if arguments.vararg:
        add(arguments.vararg, "var_positional")
    for argument in arguments.kwonlyargs:
        add(argument, "keyword_only")
    if arguments.kwarg:
        add(arguments.kwarg, "var_keyword")
    return result


def _complexity(node: ast.AST) -> int:
    score = 1
    try:
        for child in ast.walk(node):
            if isinstance(child, _BRANCH_NODES):
                score += 1
            elif isinstance(child, ast.BoolOp):
                score += max(0, len(child.values) - 1)
            elif isinstance(child, ast.ExceptHandler):
                score += 1
            elif isinstance(child, ast.match_case):
                score += 1
    except RecursionError:
        return score
    return score


def _names_in_body(node: ast.AST) -> set[str]:
    names: set[str] = set()
    try:
        for child in ast.walk(node):
            if isinstance(child, ast.Name):
                names.add(child.id)
            elif isinstance(child, ast.arg):
                names.add(child.arg)
    except RecursionError:
        pass
    return names


def _raises(node: ast.AST) -> list[str]:
    values: list[str] = []
    try:
        for child in ast.walk(node):
            if isinstance(child, ast.Raise) and child.exc is not None:
                value = _unparse(child.exc)
                if value:
                    values.append(value)
    except RecursionError:
        pass
    return sorted(set(values))


def _is_entry_point(node: ast.AST, path: str) -> bool:
    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
        if node.name == "main":
            return True
        for decorator in node.decorator_list:
            rendered = _unparse(decorator) or ""
            if any(marker in rendered for marker in ("route", "command", "task", "click")):
                return True
    if isinstance(node, ast.Module):
        return any(
            isinstance(child, ast.If)
            and isinstance(child.test, ast.Compare)
            and _unparse(child.test.left) == "__name__"
            for child in node.body
        )
    return path.endswith("__main__.py")


def _symbol_id(path: str, qualified_name: str) -> str:
    return f"{path}::{qualified_name}"


def _line_range(node: ast.AST) -> tuple[int, int]:
    return int(getattr(node, "lineno", 1)), int(getattr(node, "end_lineno", getattr(node, "lineno", 1)))


def _source_hash(source: str, start: int, end: int) -> str:
    lines = source.splitlines()
    excerpt = "\n".join(lines[max(0, start - 1) : end])
    return hashlib.sha256(excerpt.encode("utf-8", "replace")).hexdigest()


def _symbol_from_node(
    context: _FileContext,
    node: ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef,
    qualified: str,
    kind: str,
) -> dict[str, Any]:
    start, end = _line_range(node)
    function_node = node if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) else None
    class_node = isinstance(node, ast.ClassDef)
    parameters = _parameters(function_node.args) if function_node else []
    decorators = [_unparse(item) for item in getattr(node, "decorator_list", [])]
    decorators = [item for item in decorators if item]
    returns = _unparse(function_node.returns) if function_node else None
    facts: dict[str, Any] = {
        "parameters": parameters,
        "returns_annotation": returns,
        "decorators": decorators,
        "existing_docstring": _docstring(node),
        "raises": _raises(node),
        "complexity": _complexity(node),
        "local_names": sorted(_names_in_body(node)),
        "is_async": isinstance(node, ast.AsyncFunctionDef),
    }
    if class_node:
        assert isinstance(node, ast.ClassDef)
        facts["bases"] = [_unparse(base) for base in node.bases if _unparse(base)]
    return {
        "id": _symbol_id(context.path, qualified),
        "kind": kind,
        "qualified_name": qualified,
        "name": qualified.rsplit(".", 1)[-1],
        "file": context.path,
        "start_line": start,
        "end_line": end,
        "signature": _signature(function_node) if function_node else None,
        "params": parameters,
        "returns_annotation": returns,
        "decorators": decorators,
        "existing_docstring": facts["existing_docstring"],
        "facts": facts,
        "source_hash": _source_hash(context.source, start, end),
        "is_entry_point": _is_entry_point(node, context.path),
    }


def _iter_definitions(
    body: Iterable[ast.stmt], prefix: str = "", class_context: bool = False
) -> Iterable[tuple[ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef, str, str]]:
    for node in body:
        if isinstance(node, ast.ClassDef):
            qualified = f"{prefix}.{node.name}" if prefix else node.name
            yield node, qualified, "class"
            yield from _iter_definitions(node.body, qualified, True)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            qualified = f"{prefix}.{node.name}" if prefix else node.name
            yield node, qualified, "method" if class_context else "function"
            yield from _iter_definitions(node.body, qualified, False)


def _constants(tree: ast.Module) -> Iterable[tuple[ast.Assign | ast.AnnAssign, str]]:
    for node in tree.body:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id.isupper():
                    yield node, target.id
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id.isupper():
            yield node, node.target.id


def _module_target(module_name: str, paths: Mapping[str, _FileContext]) -> str | None:
    for context in paths.values():
        if context.module_name == module_name:
            return context.module_id
    return None


def _resolve_import(context: _FileContext, module: str | None, level: int, name: str | None, contexts: Mapping[str, _FileContext]) -> str | None:
    current = context.module_name.split(".")
    if current and current[-1] == "__main__":
        current = current[:-1]
    if level:
        base = current if context.path.endswith("/__init__.py") else current[:-1]
        for _ in range(max(0, level - 1)):
            base = base[:-1]
    else:
        base = []
    parts = [part for part in (module or "").split(".") if part]
    candidate = ".".join([*base, *parts])
    target = _module_target(candidate, contexts)
    if target:
        return target
    if name:
        target = _module_target(".".join([*base, *parts, name]), contexts)
        if target:
            return target
    return _module_target(module or "", contexts)


def _external_target(name: str) -> str:
    return f"external:{name.split('.')[0]}"


def _add_edge(edges: dict[tuple[str, str, str, str], dict[str, str]], source: str, target: str, edge_type: str, confidence: str) -> None:
    key = (source, target, edge_type, confidence)
    edges[key] = {"source": source, "target": target, "type": edge_type, "confidence": confidence}


def _name_target(name: str, context: _FileContext, symbols_by_name: Mapping[tuple[str, str], str], candidates: Mapping[str, list[str]]) -> tuple[str, str]:
    if (context.path, name) in symbols_by_name:
        return symbols_by_name[(context.path, name)], "resolved"
    matches = candidates.get(name, [])
    if len(matches) == 1:
        return matches[0], "resolved"
    if len(matches) > 1:
        return _external_target(name), "ambiguous"
    root = name.split(".", 1)[0]
    if root in _BUILTIN_NAMES or root in _STDLIB_ROOTS:
        return _external_target(name), "external"
    return _external_target(name), "unresolved"


def _symbol_for_node(node: ast.AST, node_symbols: Mapping[int, str], module_id: str) -> str:
    return node_symbols.get(id(node), module_id)


def _owner_map(tree: ast.AST, node_symbols: Mapping[int, str], module_id: str) -> dict[int, str]:
    owners: dict[int, str] = {}

    def visit(node: ast.AST, owner: str) -> None:
        current_owner = node_symbols.get(id(node), owner)
        for child in ast.iter_child_nodes(node):
            owners[id(child)] = current_owner
            visit(child, current_owner)

    visit(tree, module_id)
    return owners


def analyze_files(files: Mapping[str, str | bytes] | Iterable[tuple[str, str | bytes]]) -> AnalysisResult:
    """Analyze a collection of relative Python paths without importing them."""

    items: Iterable[tuple[str, str | bytes]]
    if isinstance(files, Mapping):
        items = files.items()
    else:
        items = files
    source_items: list[tuple[str, str | bytes]] = [(_path(path), value) for path, value in items]
    result = AnalysisResult()
    contexts: dict[str, _FileContext] = {}
    for path, raw in source_items:
        if not path.endswith(".py"):
            result.files.append({"path": path, "python": False})
            continue
        if isinstance(raw, bytes):
            source = raw.decode("utf-8", "replace")
        elif isinstance(raw, str):
            source = raw
        else:
            result.file_errors.append({"file": path, "code": "UNSUPPORTED_SOURCE", "message": "source must be text or bytes"})
            continue
        if "\x00" in source:
            result.file_errors.append({"file": path, "code": "INVALID_SOURCE", "message": "null bytes are not valid Python source"})
            continue
        try:
            tree = ast.parse(source, filename=path, type_comments=True)
        except SyntaxError as exc:
            result.file_errors.append({"file": path, "code": "SYNTAX_ERROR", "line": exc.lineno, "offset": exc.offset, "message": "invalid Python syntax"})
            continue
        except (MemoryError, RecursionError, ValueError, UnicodeError) as exc:
            result.file_errors.append({"file": path, "code": type(exc).__name__.upper(), "message": "file could not be analyzed"})
            continue
        module_id = _symbol_id(path, "module")
        contexts[path] = _FileContext(path, source, tree, module_id, _module_name(path))
        result.files.append({"path": path, "python": True, "bytes": len(source.encode("utf-8")), "module": contexts[path].module_name})

    node_symbols: dict[int, str] = {}
    symbols_by_name: dict[tuple[str, str], str] = {}
    candidates: defaultdict[str, list[str]] = defaultdict(list)
    for context in contexts.values():
        module: dict[str, Any] = {
            "id": context.module_id,
            "kind": "module",
            "qualified_name": "module",
            "name": os.path.basename(context.path),
            "file": context.path,
            "start_line": 1,
            "end_line": max(1, len(context.source.splitlines())),
            "signature": None,
            "params": [],
            "returns_annotation": None,
            "decorators": [],
            "existing_docstring": _docstring(context.tree),
            "facts": {"complexity": _complexity(context.tree), "local_names": sorted(_names_in_body(context.tree))},
            "source_hash": hashlib.sha256(context.source.encode("utf-8", "replace")).hexdigest(),
            "is_entry_point": _is_entry_point(context.tree, context.path),
        }
        result.symbols.append(module)
        for definition_node, qualified, kind in _iter_definitions(context.tree.body):
            symbol = _symbol_from_node(context, definition_node, qualified, kind)
            result.symbols.append(symbol)
            node_symbols[id(definition_node)] = symbol["id"]
            symbols_by_name[(context.path, qualified)] = symbol["id"]
            symbols_by_name[(context.path, qualified.rsplit(".", 1)[-1])] = symbol["id"]
            candidates[qualified.rsplit(".", 1)[-1]].append(symbol["id"])
        for constant_node, name in _constants(context.tree):
            start, end = _line_range(constant_node)
            constant: dict[str, Any] = {
                "id": _symbol_id(context.path, name),
                "kind": "constant",
                "qualified_name": name,
                "name": name,
                "file": context.path,
                "start_line": start,
                "end_line": end,
                "signature": None,
                "params": [],
                "returns_annotation": None,
                "decorators": [],
                "existing_docstring": None,
                "facts": {"complexity": 1, "local_names": [name]},
                "source_hash": _source_hash(context.source, start, end),
                "is_entry_point": False,
            }
            result.symbols.append(constant)
            symbols_by_name[(context.path, name)] = constant["id"]
            candidates[name].append(constant["id"])

    edges: dict[tuple[str, str, str, str], dict[str, str]] = {}
    for context in contexts.values():
        owners = _owner_map(context.tree, node_symbols, context.module_id)
        for import_node in ast.walk(context.tree):
            if isinstance(import_node, ast.Import):
                for alias in import_node.names:
                    direct_target: str = _resolve_import(context, alias.name, 0, None, contexts) or _external_target(alias.name)
                    confidence = "resolved" if direct_target in {item["id"] for item in result.symbols} else "external"
                    _add_edge(edges, context.module_id, direct_target, "imports", confidence)
            elif isinstance(import_node, ast.ImportFrom):
                for alias in import_node.names:
                    from_target: str | None = _resolve_import(context, import_node.module, import_node.level, alias.name, contexts)
                    if from_target is None:
                        from_target = _external_target(".".join(filter(None, [import_node.module, alias.name])))
                    confidence = "resolved" if from_target in {item["id"] for item in result.symbols} else "external"
                    _add_edge(edges, context.module_id, from_target, "imports", confidence)

        for ast_node in ast.walk(context.tree):
            if isinstance(ast_node, ast.ClassDef):
                source = node_symbols.get(id(ast_node), context.module_id)
                for base in ast_node.bases:
                    rendered = _unparse(base) or "unknown"
                    target, confidence = _name_target(rendered, context, symbols_by_name, candidates)
                    _add_edge(edges, source, target, "inherits", confidence)
            if isinstance(ast_node, ast.Call):
                source = owners.get(id(ast_node), context.module_id)
                rendered = _unparse(ast_node.func) or "unknown"
                target, confidence = _name_target(rendered, context, symbols_by_name, candidates)
                target_kind = next((item["kind"] for item in result.symbols if item["id"] == target), None)
                edge_type = "instantiates" if target_kind == "class" else "calls"
                _add_edge(edges, source, target, edge_type, confidence)
    result.edges = sorted(edges.values(), key=lambda edge: (edge["source"], edge["type"], edge["target"]))
    return result


def analyze_file(path: str, source: str | bytes) -> AnalysisResult:
    return analyze_files({path: source})


def analyze_source(source: str | bytes, path: str = "source.py") -> AnalysisResult:
    return analyze_file(path, source)


def analyze_repository(root: str | os.PathLike[str]) -> AnalysisResult:
    """Read Python files beneath ``root`` and analyze them as one project."""

    root_path = os.fspath(root)
    files: dict[str, bytes] = {}
    for directory, _, names in os.walk(root_path):
        for name in names:
            if not name.endswith(".py"):
                continue
            absolute = os.path.join(directory, name)
            relative = os.path.relpath(absolute, root_path).replace(os.sep, "/")
            try:
                with open(absolute, "rb") as handle:
                    files[relative] = handle.read()
            except (OSError, ValueError):
                files[relative] = b"\x00"
    return analyze_files(files)
