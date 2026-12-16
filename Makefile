.PHONY: unit integration contract property security eval architecture api-lint api-fuzz mutation verify-all dev

unit:
	pytest tests/unit -q

integration:
	pytest tests/integration -q

contract:
	pytest tests/contract -q

property:
	pytest tests/property -q

security:
	pytest tests/security -q

eval:
	pytest tests/eval -q

architecture:
	lint-imports

api-lint:
	spectral lint docs/openapi.yaml

api-fuzz:
	schemathesis run docs/openapi.yaml --url http://localhost:5000

mutation:
	mutmut run

verify-all:
	bash scripts/verify_all.sh

dev:
	flask --app api.index run --port 5000
