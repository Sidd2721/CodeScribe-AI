# CodeScribe-AI

CodeScribe-AI is a prototype for an AI-assisted documentation generator. Its intended purpose is to accept source code, combine deterministic code-structure analysis with generative AI reasoning, and return technical documentation that is easier for developers to understand and maintain.

> Current status: frontend prototype / proof of concept. The repository currently contains the user interface and client request flow, but it does not yet contain the backend endpoint that performs parsing, analysis, AI generation, or diagram generation.

## Table of contents

- [Project definition](#project-definition)
- [Problem statement](#problem-statement)
- [Proposed solution](#proposed-solution)
- [Verified features](#verified-features)
- [Repository structure](#repository-structure)
- [Observed request flow](#observed-request-flow)
- [Proposed architecture](#proposed-architecture)
- [Detailed feature plan](#detailed-feature-plan)
- [Current limitations](#current-limitations)
- [Getting started](#getting-started)
- [Security and accuracy requirements](#security-and-accuracy-requirements)
- [Roadmap](#roadmap)

## Project definition

CodeScribe-AI is designed as a developer-tooling system that turns source code into structured technical explanations. The central idea is a hybrid pipeline:

1. A deterministic analysis layer inspects the code and extracts facts such as functions, classes, imports, parameters, return values, relationships, and control-flow or dependency information.
2. A generative AI layer uses those facts and the source code as context to write readable documentation.
3. A presentation layer returns the result in a form that a developer can read, review, and eventually export as documentation or diagrams.

The hybrid approach matters because language models are good at explaining concepts in natural language, while static analysis is better at preserving exact implementation facts. A production version should use the analysis layer to ground the generated explanation, detect unsupported claims, and make the output explainable.

The current repository demonstrates the beginning of that workflow through a browser interface. The page asks the user to paste Python code, sends the code to a generate endpoint, and displays the returned documentation. The remaining analysis and generation layers are planned work rather than present functionality in this repository snapshot.

## Problem statement

Software projects often accumulate implementation knowledge faster than teams can document it. Important information is distributed across source files, function names, imports, configuration, and implicit relationships. This creates several related problems:

- Developers spend significant time writing and updating README files, API references, module explanations, and onboarding notes.
- Documentation becomes stale when code changes but the corresponding explanation is not updated.
- Large or unfamiliar repositories are difficult to understand because the architecture is spread across many files and abstractions.
- Manual documentation frequently describes intent but misses implementation details such as actual dependencies, call relationships, inputs, outputs, and error paths.
- Asking a general-purpose AI model to explain code without structural evidence can produce plausible but incorrect statements, omit important symbols, or invent behavior that is not present in the code.
- New contributors need a quick, reliable way to understand how a codebase is organized before making changes.

The problem is therefore not simply “generate text from code.” The real problem is to produce documentation that is readable enough for humans, grounded enough to be trusted, and structured enough to remain useful across multiple files and future code changes.

A useful solution should answer questions such as:

- What does this project or module do?
- Which files, classes, and functions are central?
- How does data move through the system?
- Which components depend on one another?
- What are the inputs, outputs, side effects, and failure cases?
- Which parts of the generated documentation are directly supported by source analysis?
- What should a developer read or run first when onboarding?

## Proposed solution

CodeScribe-AI proposes an analysis-and-explanation workflow:

1. Accept source code from a user or, in a later version, from a repository or multi-file workspace.
2. Validate the input and identify its language and supported file types.
3. Parse the source with language-aware static-analysis tools.
4. Build an intermediate representation containing symbols, dependencies, calls, data flow, and other relationships.
5. Pass the source and verified structural facts to an AI reasoning component with instructions to avoid unsupported claims.
6. Generate one or more documentation formats, such as a project overview, module reference, API explanation, architecture summary, or diagram description.
7. Display the result for human review and provide export or regeneration options in later iterations.

This design should keep factual extraction separate from prose generation. If the AI output disagrees with the parsed structure, the system can flag the discrepancy instead of silently presenting an inaccurate explanation.

## Verified features

The following features are visible in the current repository and are documented as implemented:

- A single-page interface titled CodeScribe AI.
- A dark-themed presentation with a centered content area, heading, subtitle, code input area, submit button, and output panel.
- A textarea for pasting Python source code.
- A form submission handler in static/script.js.
- A loading message, “Generating documentation...”, while the request is sent.
- A JSON POST request to the relative endpoint /generate with a request body shaped as { code: string }.
- Rendering of the returned documentation property in a preformatted output block.
- Jinja-style static asset references in frontend/ templates/index.html, indicating that the page is intended to be served by a web framework.

These are the verified frontend behaviors. The current repository does not include the server-side implementation required to make the /generate request succeed.

## Repository structure

| Path | Verified purpose |
| --- | --- |
| README.md | Project description and usage documentation. |
| frontend/ templates/index.html | Browser page containing the input form and documentation output area. The directory name includes a leading space after frontend/, which should be normalized before production use. |
| static/script.js | Prevents the default form submission, sends source code to /generate, and displays the returned documentation. |
| static/style.css | Defines the dark visual theme, layout, form controls, button styling, and output formatting. |

At the time of this update, the repository tree does not contain a backend module, dependency manifest, test suite, parser, AI integration, diagram generator, deployment configuration, or environment-variable example. Those should be added before describing the project as a complete application.

## Observed request flow

The frontend currently implies the following API contract:

~~~text
POST /generate
Content-Type: application/json

{
  "code": "<Python source code>"
}

Expected JSON response:

{
  "documentation": "<generated documentation>"
}
~~~

The client currently assumes a successful JSON response and reads data.documentation. It does not yet display structured errors for non-success HTTP responses, invalid JSON, oversized input, or a missing documentation field. A backend implementation should define and validate this contract explicitly.

## Proposed architecture

The following architecture is a design target, not a claim about the current repository contents:

~~~text
Browser UI
   |
   | POST /generate
   v
API layer
   |
   +--> Input validation and size limits
   +--> Language detection
   +--> Static parser / AST analysis
   +--> Symbol, dependency, call, and data-flow graph
   +--> AI reasoning with grounded context
   +--> Documentation and diagram generation
   v
Structured response for review and export
~~~

A multi-file version could extend the same pipeline with workspace management, file-to-file dependency resolution, incremental analysis, and repository-level documentation. The AI component should receive a compact, verified representation instead of relying only on a raw prompt containing source code.

## Detailed feature plan

### Source analysis

- Parse supported languages with language-specific parsers.
- Extract modules, classes, functions, methods, imports, parameters, return annotations, constants, and docstrings.
- Build import and call graphs.
- Track relevant data-flow relationships where the parser can do so reliably.
- Record source locations so explanations can link back to code.
- Return explicit “unknown” values when a fact cannot be determined statically.

### AI-assisted documentation

- Generate project overviews, module summaries, function references, usage examples, and onboarding notes.
- Use structured analysis results as grounding context.
- Preserve names and signatures from the source.
- Separate observed facts from inferred explanations.
- Support regeneration with focused instructions, such as “explain the error path” or “summarize this module for a new contributor.”
- Make model, prompt, temperature, and token limits configurable through secure server-side settings.

### Architecture visualization

- Convert dependency and call relationships into Mermaid or another text-based diagram format.
- Show the direction of imports, calls, and data movement.
- Keep diagram generation deterministic for the same analysis result.
- Provide readable fallbacks when a graph is too large to render.

### Multi-file and repository analysis

- Accept a collection of files rather than only one pasted snippet.
- Respect ignore rules and configurable file-size limits.
- Resolve relative imports and identify entry points.
- Summarize the repository at project, package, module, and symbol levels.
- Support incremental updates so a small code change does not require reprocessing the entire repository.

### Quality and safety

- Add confidence or evidence indicators to generated sections.
- Detect secrets and sensitive data before sending code to an external model.
- Enforce request size, execution time, and rate limits.
- Add tests for parser output, API validation, malformed input, and model failures.
- Log operational metadata without storing source code or credentials by default.
- Keep human review in the loop before generated documentation is published.

## Current limitations

The current snapshot is a frontend proof of concept, not a complete documentation service:

- No /generate server route is included.
- No static-analysis or AST implementation is included.
- No AI provider integration is included.
- No architecture or call-graph generator is included.
- The interface accepts pasted Python text; it does not upload or inspect a repository.
- The page does not yet support multiple files, language selection, history, export, authentication, or persistence.
- The client does not yet handle network errors or malformed responses gracefully.
- There is no dependency file or verified installation command in the repository.
- There are no automated tests in the current tree.

These limitations are important because the original project description suggests a broader system than the files currently implement. This README intentionally distinguishes the implemented frontend from the intended product direction.

## Getting started

### Current repository state

There is no verified end-to-end local run command yet because the repository does not contain the backend server or its dependency manifest. Opening the HTML file directly is also insufficient: the template uses server-side static URL helpers and the browser expects a /generate endpoint.

### Minimum backend contract for the next implementation step

A future server should:

1. Serve frontend/ templates/index.html through a web framework that resolves the static asset helpers.
2. Expose POST /generate.
3. Accept a JSON object containing a non-empty code string.
4. Return a JSON object containing a documentation string.
5. Return clear 4xx responses for invalid input and clear 5xx responses for generation failures.
6. Add tests before integrating an external AI provider.

## Security and accuracy requirements

Source code can contain credentials, private business logic, personal data, and proprietary algorithms. A production implementation should never place API keys in frontend code or commit them to the repository. Secrets should be loaded through environment variables or a managed secret store, and sensitive input should be detected and handled according to the deployment’s privacy requirements.

Generated documentation must be reviewed as AI-assisted output. Static analysis can improve grounding, but it cannot prove the meaning of every dynamic operation, reflection call, external service, or runtime configuration. The system should clearly distinguish facts found in the code from explanations inferred by the model.

## Roadmap

- [ ] Normalize the frontend/ templates directory name and define a conventional application layout.
- [ ] Add a minimal backend with the /generate endpoint.
- [ ] Add request validation, error handling, and input limits.
- [ ] Add Python AST extraction with tests.
- [ ] Add deterministic graph generation.
- [ ] Add a provider-neutral AI service with secure configuration.
- [ ] Add evidence-aware prompts and output schemas.
- [ ] Add multi-file workspace and repository import support.
- [ ] Add Mermaid rendering, export, and documentation download.
- [ ] Add CI, dependency pinning, and deployment documentation.

## Contributing

When extending the project, keep the README aligned with the code that actually exists. New features should include focused tests, clear error behavior, and documentation of any external services or credentials required to run them.

## License

No license file is currently present in the repository. Add an explicit license before distributing or accepting external contributions.
