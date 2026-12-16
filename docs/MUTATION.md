# Mutation testing

The required command is:

```text
mutmut run
```

This checkout includes `mutmut==3.2.2` in `requirements-dev.txt`. An isolated
temporary environment installed that pin successfully, but execution fails on
Windows because mutmut imports the Unix-only `resource` module (and its runner
uses `os.fork`). No mutation score is claimed. CI should run the configured
mutation command before treating B-21/AC-71 as complete.

Status: partial, environment-blocked; the ordinary unit/verifier suite remains
the regression gate.

Acceptance attempts on 2026-12-16: the system `mutmut` command was initially
unavailable; after isolated installation, `mutmut --version` failed with
`ModuleNotFoundError: No module named 'resource'`. No local score is reported.
