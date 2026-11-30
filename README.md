# CDIS CLI

CDIS CLI is the project generator and template manager for the canonical [CDIS engineering template](https://github.com/mal-func/cdis-template-edit). It reads the template's `cdis-template.json` manifest, lets the developer select a frontend/backend combination and downloads only the selected implementation directories plus shared components.

## Requirements

- Node.js 22 or newer
- npm
- Internet access to the configured public GitHub template repository

## Start with npm

The recommended entry point is the `create-cdis` npm initializer, which launches the core `cdis-cli` package:

```bash
npm create cdis@latest
npm create cdis@latest my-project
npm create cdis@latest -- my-project --frontend vue --backend fastapi
```

With no project name, the CLI prompts for one. With no stack options, it uses the defaults declared in the template manifest. The initializer is a launcher; project generation and template inspection are implemented by `cdis-cli`.

## Core CLI commands

```bash
cdis create my-project
cdis create my-project --frontend react --backend express
cdis create my-project --frontend vue --backend fastapi
cdis create my-project --no-interactive
cdis template options
cdis template info
cdis template versions
cdis help
cdis version
```

| Command | Purpose |
|---|---|
| `cdis create [project-name]` | Generate a project; prompts for a name if omitted |
| `cdis template options` | List frontend/backend IDs and declared compatibility |
| `cdis template info` | Show manifest metadata and technology choices |
| `cdis template versions` | List published template tags |
| `cdis help` | Show help |
| `cdis version` | Show CLI version |

### Create options

- `--frontend <id>` and `--backend <id>` select manifest-declared implementations.
- `--frontend-linter <id>` and `--backend-linter <id>` select a declared linter option.
- `--prettier` adds optional Prettier formatting to selected JavaScript/TypeScript projects.
- `--ruff-format` enables optional Ruff formatting for FastAPI.
- `--no-interactive` uses manifest defaults and skips optional prompts.
- `--version <tag>` selects a published template tag.
- `--branch <branch>` selects a development branch. `--version` and `--branch` are mutually exclusive.

## Current template options

The default source repository is `mal-func/cdis-template-edit`, whose current manifest declares:

| Category | ID | Directory | Default |
|---|---|---|---|
| Frontend | `react` | `front-end/react` | Yes |
| Frontend | `vue` | `front-end/vue` | No |
| Backend | `express` | `back-end/express` | Yes |
| Backend | `fastapi` | `back-end/fastapi` | No |

The current compatibility map declares all four combinations: React + Express, React + FastAPI, Vue + Express and Vue + FastAPI. The CLI enforces the compatibility map when one is present; only combinations listed by the template can be selected.

## Configure the template source

The defaults are defined in `src/config.js`. Override them without changing the CLI source:

| Environment variable | Purpose | Default |
|---|---|---|
| `CDIS_TEMPLATE_REPOSITORY` | GitHub repository in `owner/repository` format | `mal-func/cdis-template-edit` |
| `CDIS_TEMPLATE_BRANCH` | Default branch when neither `--branch` nor `--version` is supplied | `main` |

PowerShell:

```powershell
$env:CDIS_TEMPLATE_REPOSITORY = "my-org/my-template"
$env:CDIS_TEMPLATE_BRANCH = "main"
cdis create portal
```

macOS/Linux:

```bash
CDIS_TEMPLATE_REPOSITORY=my-org/my-template CDIS_TEMPLATE_BRANCH=main cdis create portal
```

The configured source must be a public GitHub repository accessible to the CLI. The override is used for manifest retrieval, Git tree/file downloads, tag listing and the legacy archive fallback.

## How generation works

For a modern manifest with `frontends` and `backends`, the CLI:

1. Resolves the selected branch or tag to an immutable Git commit SHA.
2. Retrieves the manifest and Git tree for that commit.
3. Selects the chosen frontend and backend directories, declared shared component directories, and `files.include` paths.
4. Excludes paths matching `files.exclude` and does not follow symbolic links.
5. Downloads selected file contents from GitHub raw content and writes them at the same relative paths in the generated project.
6. Applies the selected developer-tooling options and writes a generated root README describing the selected stack.

Resolving a commit SHA keeps the manifest, file list and downloaded contents on the same repository snapshot. Older manifests without selectable frontend/backend arrays use the legacy ZIP download path for backward compatibility.

## Developer tooling

The template manifest is the source of truth for supported linting options and defaults. The current template declares ESLint or Biome for React, Vue and Express, and Ruff for FastAPI. Biome's Vue single-file-component support is experimental.

Prettier and Ruff formatting are optional additions; they are not linters. If Biome or Prettier is selected, the CLI updates the affected `package.json` and removes its `package-lock.json`, so run `npm install` in each affected JavaScript/TypeScript project. If Ruff formatting is selected for FastAPI, the CLI adds a `[tool.ruff.format]` section to `pyproject.toml`; then run `ruff format .` in that backend.

## Run the CLI from this repository

```bash
npm ci
node bin/cdis.js help
npm test
```

Install the published core package globally with `npm install --global cdis-cli` to use the `cdis` command directly. The `create-cdis` initializer is the npm-create entry point.

The default test command runs the Node.js test suite. Live GitHub download tests are opt-in with `CDIS_LIVE_TESTS=1`; the full four-combination project-generation test is opt-in with `CDIS_FULL_LIVE_TESTS=1` and can take several minutes because it downloads and assembles real template projects.

## Repository layout

- `bin/`: core CLI executable.
- `src/cli/`: interactive prompts.
- `src/template/`: manifest validation, selection, downloads, assembly and generated README creation.
- `packages/create-cdis/`: npm initializer package.
- `tests/`: automated CLI, manifest, tooling and template-generation tests.
- `test/`: historical single-stack template snapshot, retained as legacy reference material; it is not the canonical template source.

## Related repository

[`mal-func/cdis-template-edit`](https://github.com/mal-func/cdis-template-edit) is the canonical source of the current modular template. Make template implementation changes there; make generator and initializer changes here.