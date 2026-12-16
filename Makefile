.PHONY: unit integration contract property security eval architecture api-lint api-fuzz mutation dev verify

PYTHON ?= python

unit:
	$(PYTHON) -m pytest tests/unit -q

integration:
	$(PYTHON) -m pytest tests/integration -q

contract:
	$(PYTHON) -m pytest tests/contract -q

property:
	$(PYTHON) -m pytest tests/property -q

security:
	$(PYTHON) -m pytest tests/security -q

eval:
	$(PYTHON) -m pytest tests/eval -q

architecture:
	lint-imports

api-lint:
	spectral lint docs/openapi.yaml

api-fuzz:
	CODESCRIBE_FAKE_LLM=1 schemathesis run docs/openapi.yaml --url http://localhost:5000

mutation:
	mutmut run

dev:
	$(PYTHON) -m flask --app api.index run --port 5000

verify:
	bash scripts/verify_all.sh
