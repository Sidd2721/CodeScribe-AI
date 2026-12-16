# Mutation testing

The required command is:

```text
mutmut run
```

This checkout includes `mutmut==3.8.0` in `requirements-dev.txt`. Native
Windows execution explicitly requires WSL, so the acceptance was also run in
an ephemeral Linux Docker container with only `app/`, `tests/`,
`requirements.txt`, and `pytest.ini` mounted read-only. No environment files or
credentials were mounted.

The compatible scoped Linux run generated 1,672 mutants across six files and
reported 665 killed, 598 survived, 409 with no tests, and 1,263 tested
mutants. With no timeouts or suspicious mutants, the mutmut score is
`665 / 1,263 = 52.65%`. This is below the 70 percent target, so B-21 remains
partial with the surviving-mutant gap explicitly recorded. An expanded test
selection was also attempted, but mutmut 3.8.0 hit a pytest teardown
incompatibility (`Function` has no `_nodeid`) before statistics completed.

Status: partial; the measured Linux score is below target, and ordinary
unit/verifier/property suites remain the regression gate. Native Windows
support is tracked in https://github.com/boxed/mutmut/issues/397.
