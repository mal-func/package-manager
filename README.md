# CDIS CLI

CDIS CLI generates a CDIS project from the canonical [CDIS engineering template](https://github.com/mal-func/cdis-template-edit).

## Requirements

- Node.js 22 or newer
- npm

## Use through npm

Start a new project with the interactive initializer:

```bash
npm create cdis@latest
```

The initializer is a lightweight launcher for the `cdis-cli` package. It forwards commands and flags to the same CLI, so template inspection and help remain available:

```bash
npm create cdis@latest -- --help
npm create cdis@latest -- template options
npm create cdis@latest -- template info
npm create cdis@latest -- template versions
npm create cdis@latest -- my-project
npm create cdis@latest -- --frontend vue --backend fastapi
```

The initializer package (`create-cdis`) and core CLI package (`cdis-cli`) are published separately. The initializer installs and launches the core CLI; it does not duplicate the generator.

## Run locally

```bash
npm ci
node bin/cdis.js help
```

After installing the core package globally, use the same commands with `cdis`.

## Configure the template source

The CLI keeps its template source configuration in `src/config.js`. The defaults point to the canonical template repository and its `main` branch. You can override either value through environment variables without editing the CLI:

| Environment variable | Purpose | Default |
| --- | --- | --- |
| `CDIS_TEMPLATE_REPOSITORY` | GitHub repository in `owner/repository` format | `mal-func/cdis-template-edit` |
| `CDIS_TEMPLATE_BRANCH` | Default branch used when no `--branch` or `--version` is supplied | `main` |

macOS/Linux:
```bash
CDIS_TEMPLATE_REPOSITORY=my-org/my-template CDIS_TEMPLATE_BRANCH=main cdis create portal
```

PowerShell:
```powershell
$env:CDIS_TEMPLATE_REPOSITORY = "my-org/my-template"
$env:CDIS_TEMPLATE_BRANCH = "main"
cdis create portal
```

The repository override applies to component downloads, manifest retrieval, tag listing and legacy archive downloads. The target must be a public GitHub repository accessible to the CLI.

## Commands

| Command | Purpose |
| --- | --- |
| `cdis create <project-name>` | Generate a project using manifest defaults |
| `cdis create <name> --frontend <id> --backend <id>` | Select frontend and backend implementations |
| `cdis template versions` | List published template tags |
| `cdis template info` | Show template metadata and technology options |
| `cdis template options` | Show selectable frontend/backend IDs and declared compatibility |
| `cdis version` | Show CLI version |
| `cdis help` | Show command help |

By default, generation uses the template repository's `main` branch so new users receive the merged manifest-driven template. Use `--version <tag>` for a pinned release or `--branch <branch>` for another development branch. These options are mutually exclusive.

Examples:

```bash
cdis create portal
cdis create portal --frontend vue --backend express
cdis create portal --frontend react --backend fastapi --branch main
cdis template versions
cdis template info --branch main
cdis template options --branch main
cdis create --help
```

When technology IDs are omitted, the CLI selects the options marked `"default": true` in the manifest.

## Template manifest contract

Technology choices are data, not hardcoded CLI values. The CLI reads `cdis-template.json` and resolves each selected ID to its directory path.

```json
{
  "frontends": [
    { "id": "react", "path": "front-end/react", "default": true },
    { "id": "vue", "path": "front-end/vue", "default": false }
  ],
  "backends": [
    { "id": "express", "path": "back-end/express", "default": true },
    { "id": "fastapi", "path": "back-end/fastapi", "default": false }
  ],
  "compatibility": {
    "react": ["express"],
    "vue": ["express"]
  },
  "components": ["front-end", "back-end", "deployment", "docs"],
  "files": {
    "include": [".gitignore"],
    "exclude": [".git", "node_modules", "coverage", ".env", ".env.local"]
  }
}
```

- Every technology ID must be unique within its category.
- Each technology category must declare exactly one default.
- Frontend paths must live under `front-end/`; backend paths under `back-end/`.
- `components` declares shared directories to include. The `front-end` and `back-end` entries are category containers; the CLI downloads only the selected implementation paths beneath them.
- `files.include` declares individual root-level files or extra paths to include in addition to the selected implementations and shared directories.
- `files.exclude` lists path segments to omit anywhere in the selected tree.
- `compatibility` maps each frontend ID to backend IDs supported with it. Only combinations verified by template maintainers should be listed.

For a migration manifest without compatibility rules, the CLI currently allows the combination but warns that it has not been validated.

## How component-level downloading works

For a modern manifest with frontend and backend options, the CLI does not download a repository ZIP.

1. It resolves the selected branch or tag to an immutable Git commit SHA.
2. It downloads the manifest and Git tree for that exact commit.
3. It selects files beneath the chosen frontend path, chosen backend path, shared component paths, and paths declared in `files.include`.
4. It removes files matching `files.exclude` and does not follow symbolic links.
5. It downloads only those selected file contents from GitHub's raw-content endpoint, with bounded concurrency and retries.
6. It writes each file into the same relative path in the generated project.
7. It writes a project README describing the selected stack.

Resolving the ref to a commit SHA ensures the manifest, file list and file contents all come from the same repository snapshot even if the branch moves during generation.

Git executable-file metadata (mode `100755`) is applied with `chmod` when files are written. Unix-like systems preserve and expose this executable bit. Windows does not provide the same Unix permission semantics, so a shell script generated on Windows may need `chmod +x` after it is moved to Linux or macOS.

The Git tree API returns paths and blob metadata; it does not return the contents of every file. The CLI therefore fetches only the selected file contents. This uses more HTTP requests than a ZIP download, but transfers fewer irrelevant files and avoids downloading alternative implementations.

Older manifests without technology option arrays retain a legacy ZIP fallback for backward compatibility.

## Developer tooling choices

The template manifest declares supported tools per technology. If more than one linter is supported for a selected stack, the interactive CLI asks which one to use. React, Vue and Express currently offer ESLint or Biome. FastAPI uses Ruff as its sole declared linter, so no unnecessary choice is shown.

Choose linters non-interactively with flags:

```bash
cdis create portal --frontend react --backend express --frontend-linter biome --backend-linter eslint
```

Prettier and Ruff formatting are optional additions. Interactive mode asks whether to add them; non-interactive mode accepts `--prettier` and `--ruff-format`. Choosing Biome replaces the ESLint setup for that selected JavaScript/TypeScript project. Biome's Vue single-file component support is experimental and is explicitly enabled in the generated configuration.

After selecting Biome or Prettier, run `npm install` in each affected JavaScript/TypeScript project. FastAPI developers can run `ruff format .` when Ruff formatting is enabled.

## Tests

```bash
npm test
```
