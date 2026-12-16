# Mutation testing

The required command is:

```text
mutmut run
```

This checkout includes `mutmut==3.2.2` in `requirements-dev.txt`, but the
local Windows environment could not install it because package-index DNS was
unavailable (`pip install mutmut==3.3.1` ended with “No matching distribution
found”). No mutation score is claimed. CI has the pinned dependency and should
run the configured mutation command before treating B-21/AC-71 as complete.

Status: partial, environment-blocked; the ordinary unit/verifier suite remains
the regression gate.

Acceptance attempt on 2026-12-16: `mutmut run` was unavailable (`mutmut` is
not recognized in the managed Windows environment), so no local score is
reported.
