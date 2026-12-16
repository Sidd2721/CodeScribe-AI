# Mutation testing

The required command is:

```text
mutmut run
```

This checkout includes `mutmut==3.8.0` in `requirements-dev.txt`. Installation
now succeeds, but execution explicitly requires WSL on Windows. No mutation
score is claimed. CI should run the configured mutation command before
treating B-21/AC-71 as complete.

Status: partial, environment-blocked; the ordinary unit/verifier suite remains
the regression gate.

Acceptance attempts on 2026-12-16: `mutmut run` exited with the tool's
Windows/WSL requirement message. No local score is reported. Native Windows
support is tracked in issue https://github.com/boxed/mutmut/issues/397.
