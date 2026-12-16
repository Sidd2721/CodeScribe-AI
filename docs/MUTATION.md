# Mutation testing

The required command is:

```text
mutmut run
```

This checkout includes `mutmut==3.8.0` in `requirements-dev.txt`. Native
Windows execution explicitly requires WSL, so the acceptance was run in an
ephemeral Linux Docker container with only `app/`, `tests/`,
`requirements.txt`, `requirements-dev.txt`, and `pytest.ini` mounted
read-only. No environment files or credentials were mounted.

The pinned Linux run used the analysis, graph, robustness-property, and
verifier tests. It generated 1,672 mutants across six files and reported 811
killed, 696 survived, 165 with no tests, and no timeouts or suspicious
mutants. The tested denominator is 1,507, so the mutmut score is
`811 / 1,507 = 53.88%`. This is below the 70 percent target; B-21 remains
partial with the surviving-mutant and no-test gaps explicitly recorded.

Status: partial; the measured Linux score is below target, and the ordinary
unit/verifier/property suites remain the regression gate. Native Windows
support is tracked in https://github.com/boxed/mutmut/issues/397.
