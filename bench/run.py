"""Benchmark CodeScribe against a raw-prompt-shaped baseline.

The default mode uses the fake provider and never executes downloaded code.
``--dry-run`` is network-free and is the CI smoke command. Real runs fetch
only immutable GitHub zipballs through the same ingest code as the product.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.analysis import analyze_files  # noqa: E402
from app.analysis.graph import analyze_graph  # noqa: E402
from app.config import Settings  # noqa: E402
from app.ingest.github import ingest_github_url  # noqa: E402
from app.llm.fake import FakeProvider  # noqa: E402
from app.llm.router import Router  # noqa: E402
from app.pipeline.executor import PipelineExecutor  # noqa: E402


def run_one(repo: dict, *, dry_run: bool) -> dict:
    if dry_run:
        return {"name": repo["name"], "commit_sha": repo["commit_sha"], "status": "planned", "files": 0, "symbols": 0, "raw_ms": 0, "pipeline_ms": 0, "provider": "fake"}
    started = time.perf_counter()
    settings = Settings(max_repo_bytes=8_000_000, max_files=5000, max_file_bytes=2_000_000, max_decompressed_bytes=60_000_000)
    try:
        ingested = ingest_github_url(f"{repo['url']}/tree/{repo['commit_sha']}", settings)
    except Exception as exc:
        return {"name": repo["name"], "commit_sha": repo["commit_sha"], "status": f"rejected:{type(exc).__name__}", "files": 0, "symbols": 0, "raw_ms": 0, "pipeline_ms": 0, "provider": "fake"}
    files = dict(ingested.files)
    analysis = analyze_files(files)
    graph = analyze_graph(analysis.edges, analysis.symbols)
    raw_ms = round((time.perf_counter() - started) * 1000, 2)
    job = {"job_id": repo["name"], "analysis": analysis.to_dict(), "graph": graph, "docs": {}}
    pipeline_started = time.perf_counter()
    executor = PipelineExecutor(router=Router([FakeProvider("ok")], max_retries=0))
    pipeline = executor.advance(job, budget_seconds=0.5)
    return {"name": repo["name"], "commit_sha": repo["commit_sha"], "status": pipeline["status"], "files": len(files), "symbols": len(analysis.symbols), "raw_ms": raw_ms, "pipeline_ms": round((time.perf_counter() - pipeline_started) * 1000, 2), "provider": "fake"}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    repos = json.loads((Path(__file__).with_name("repos.json")).read_text(encoding="utf-8"))
    results = [run_one(repo, dry_run=args.dry_run) for repo in repos]
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    result_dir = Path(__file__).with_name("results")
    result_dir.mkdir(parents=True, exist_ok=True)
    output = {"generated_at": datetime.now(timezone.utc).isoformat(), "dry_run": args.dry_run, "results": results}
    (result_dir / f"{stamp}.json").write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    lines = ["# CodeScribe benchmark", "", "| Repo | Commit | Status | Files | Symbols | Raw ms | Pipeline ms |", "|---|---|---|---:|---:|---:|---:|"]
    lines.extend(f"| {item['name']} | `{item['commit_sha']}` | {item['status']} | {item['files']} | {item['symbols']} | {item['raw_ms']} | {item['pipeline_ms']} |" for item in results)
    (result_dir / f"{stamp}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps(output, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
