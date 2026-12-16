# CDIS Template

CDIS Template is the project generator and template manager for the canonical [CDIS engineering template](https://github.com/mal-func/cdis-template-edit). It downloads the selected frontend and backend implementations, shared project components and generated-project CI workflow.

The current template offers React or Vue frontends and Express or FastAPI backends. React + Express are the defaults; the template manifest declares all four combinations.

## Requirements

- Node.js 22.9 or newer
- npm 10 or newer
- Internet access to the public GitHub template repository

## Create a project

Use the npm initializer:

~~~bash
npm create cdis@latest
~~~

It prompts for a project name, frontend, backend, developer-tooling choices and applicable optional library choices. React and Vue offer selectable UI libraries; Express offers Zod or Joi validation, while FastAPI uses native Pydantic validation. You can also provide the project name and stack directly:

~~~bash
npm create cdis@latest -- portal --frontend react --backend express
npm create cdis@latest -- portal --frontend vue --backend express
npm create cdis@latest -- portal --frontend react --backend fastapi
npm create cdis@latest -- portal --frontend vue --backend fastapi
~~~

The initializer is a small launcher for the separately published **cdis-template** package. Project generation and template commands are implemented by the core CLI, not duplicated in the initializer.

See [packages/create-cdis/README.md](packages/create-cdis/README.md) for initializer-specific usage.

## Run the CLI locally

From the repository root:

~~~bash
npm ci
node bin/cdis.js help
node bin/cdis.js template options
node bin/cdis.js template info
node bin/cdis.js template versions
node bin/cdis.js create portal --frontend vue --backend fastapi
~~~

After installing the core package globally with **npm install --global cdis-template**, use the **cdis** command instead of **node bin/cdis.js**.

## Commands and options

| Command or option | Purpose |
|---|---|
| cdis create [project-name] | Generate a project; prompts for a name when omitted |
| --frontend FRONTEND_ID | Select a manifest frontend ID |
| --backend BACKEND_ID | Select a manifest backend ID |
| --frontend-linter LINTER_ID | Select a frontend linter when alternatives exist |
| --backend-linter LINTER_ID | Select a backend linter when alternatives exist |
| --frontend-ui UI_ID | Select a React/Vue UI library declared by the template |
| --backend-validation VALIDATOR_ID | Select the Express validation option declared by the template |
| --prettier | Add optional Prettier formatting |
| --ruff-format | Enable optional Ruff formatting for FastAPI |
| --no-interactive | Use manifest defaults and skip optional prompts |
| --version TAG | Generate from a published template tag |
| --branch BRANCH | Generate from a branch, typically for development |
| cdis template versions | List published template tags |
| cdis template info | Show template metadata and technology options |
| cdis template options | Show selectable IDs and declared compatibility |
| cdis version / cdis help | Show version or help |

Use **--version** or **--branch**, not both. With neither supplied, the CLI uses the configured default branch.

## Configure the template source

The default source is **mal-func/cdis-template-edit**, branch **main**. These values are configured in **src/config.js** and can be overridden with environment variables:

| Variable | Purpose | Default |
|---|---|---|
| CDIS_TEMPLATE_REPOSITORY | GitHub repository in owner/repository format | mal-func/cdis-template-edit |
| CDIS_TEMPLATE_BRANCH | Default branch when no --branch or --version is supplied | main |

macOS/Linux:

~~~bash
CDIS_TEMPLATE_REPOSITORY=my-org/my-template CDIS_TEMPLATE_BRANCH=main cdis create portal
~~~

PowerShell:

~~~powershell
$env:CDIS_TEMPLATE_REPOSITORY = "my-org/my-template"
$env:CDIS_TEMPLATE_BRANCH = "main"
cdis create portal
~~~

The override is used for manifest retrieval, component downloads, tag listing and the legacy archive fallback. The target must be a public GitHub repository accessible to the CLI.

## Template manifest contract

Technology choices are data declared in **cdis-template.json**, not hardcoded CLI options. The current template's relevant manifest shape is:

~~~json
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
    "react": ["express", "fastapi"],
    "vue": ["express", "fastapi"]
  },
  "components": ["front-end", "back-end", "deployment", "docs"],
  "files": {
    "include": [".gitignore", ".github/workflows/cdis-generated.yml"],
    "exclude": [".git", "node_modules", "coverage", ".env", ".env.local", ".venv", "__pycache__"]
  }
}
~~~

- Technology IDs must be unique within their category.
- Each category must declare exactly one default.
- Frontend paths must be under **front-end/**; backend paths must be under **back-end/**.
- The **front-end** and **back-end** component entries identify category containers; the CLI downloads only the selected implementation beneath each.
- Other entries in **components** identify shared directories to include.
- **files.include** adds explicit files such as the generated-project workflow.
- **files.exclude** excludes matching path segments from the selected tree.
- **compatibility** lists the backend IDs permitted for each frontend. Only declare combinations that template maintainers intend to support and validate.

For older manifests without compatibility rules, the CLI allows a declared selection but warns that compatibility has not been validated. Manifests without the modern frontend/backend selection arrays use the legacy ZIP-download fallback.

## How component downloads work

For a modern manifest, the CLI does not download the entire template repository as a ZIP:

1. Resolve the selected branch or tag to an immutable Git commit SHA.
2. Retrieve the manifest and Git tree for that exact commit.
3. Select files under the chosen frontend, chosen backend, shared component directories and explicit include paths.
4. Exclude configured path segments and do not follow symbolic links.
5. Download selected file contents from GitHub's raw-content endpoint with bounded concurrency and retries.
6. Write files at their corresponding relative paths in the generated project.
7. Generate a root README describing the selected stack and its startup/deployment commands.

Resolving the ref to a commit SHA keeps the manifest, tree and downloaded file contents on the same repository snapshot if the branch moves during generation. The Git tree API supplies paths and blob metadata; the CLI separately fetches only the selected file contents.

Git executable-file metadata (mode `100755`) is applied with `chmod` when files are written. Unix-like systems preserve and expose this executable bit. Windows does not provide the same Unix permission semantics, so a shell script generated on Windows may need `chmod +x` after it is moved to Linux or macOS.

## Developer tooling

The current template manifest declares:

- React, Vue and Express: ESLint or Biome, with ESLint as the default.
- FastAPI: Ruff as its only declared linter.
- Prettier: optional formatting for the selected frontend and, for Express, the backend.
- Ruff formatting: optional for FastAPI; it adds the Ruff format configuration to pyproject.toml.
- Biome's Vue single-file-component support is experimental and is enabled in the generated Biome configuration.

Interactive mode asks about available linter alternatives and optional formatters. Use the linter flags, **--prettier**, **--ruff-format** and **--no-interactive** for non-interactive generation. When Biome or Prettier changes JavaScript dependencies, the CLI regenerates each affected package-lock.json with a temporary npm 11.6.0 invocation. This keeps the lockfile consistent with package.json and avoids asking users to regenerate it themselves. The generated lockfile can then be installed with the user's normal npm version (npm 10+).

## Optional library integrations

The template manifest declares library choices for the selected stack. Interactive creation prompts for these when more than one option is available. Non-interactive creation uses the manifest defaults; use flags to override them:

~~~bash
cdis create portal --frontend react --backend express --frontend-ui mui --backend-validation joi
cdis create portal --frontend vue --backend fastapi --frontend-ui primevue
cdis create portal --frontend react --backend express --frontend-ui chakra
cdis create portal --frontend react --backend express --frontend-ui mantine
cdis create portal --frontend vue --backend express --frontend-ui vuetify
cdis create portal --frontend vue --backend express --frontend-ui quasar
cdis create portal --frontend vue --backend express --frontend-ui naive-ui
~~~

Current options:

- React UI: existing Tailwind/Radix setup (default), Material UI, Chakra UI, Ant Design, or Mantine. MUI, Chakra UI and Mantine receive their root providers; Ant Design works through component imports and runtime styling. The CLI does not add MUI CssBaseline or Mantine's global stylesheet.
- Vue UI: existing styles (default), PrimeVue, Element Plus, Vuetify, Quasar, or Naive UI. PrimeVue, Element Plus and Vuetify are registered in the Vue app; Quasar also receives its Vite plugin; Naive UI is available through component imports. The CLI does not import global UI-library stylesheets or CSS resets by default.
- Express validation: existing Zod implementation (default), or Joi as a replacement. The Joi option rewrites the generated request DTO schemas and validation middleware, moves Zod to development dependencies for the existing validation tests, and preserves the validation contract.
- FastAPI validation: Pydantic, the native FastAPI validation system.

### Visual consistency

Selecting a UI library makes that library available to the generated project; it does not automatically replace the template's existing screens or change their visual design. The generated React and Vue applications continue to use the template's own components and design tokens. The CLI avoids adding global CSS resets and library-wide stylesheets during generation so the existing appearance is preserved.

If developers choose to use components from the selected library, they should adapt them to the template's colours, typography, spacing, borders and responsive behaviour. Importing a library's global stylesheet or reset is an explicit styling decision and may change the appearance. Library selection alone must not change routes, API integrations, state handling or core application behaviour.

shadcn/ui and shadcn-vue are intentionally not listed as ordinary package options. They require a source-generation workflow (component selection, generated files, aliases and styling configuration), which is designed as a separate integration rather than treating package installation as complete setup.

Library package versions and supported options are data in the template's `cdis-template.json`; the CLI does not hardcode the list. Selected npm dependencies are added to the relevant package.json and the affected package-lock.json is regenerated. Existing defaults leave the generated project unchanged.

## Tests and CI

Run the local unit and component tests:

~~~bash
npm ci
npm test
~~~

The GitHub Actions workflow also runs live GitHub integration tests:
- Component-download integration test with CDIS_LIVE_TESTS=1.
- Full live project-generation test with CDIS_FULL_LIVE_TESTS=1.

These live tests run in CI against the configured public template repository. A local **npm test** does not enable those live-test flags.

The generated-library workflow also:
- Generates and builds all nine optional React/Vue UI library configurations with real library components imported into the generated app, then uses Playwright to check that the components render and accept input.
- Generates Express projects with both Zod and Joi, then installs dependencies, runs lint, type-checks the backend and executes its unit tests.
- Packs the core CLI and npm initializer and exercises the initializer-to-CLI-to-template path with the selected MUI and Joi options.


## Legacy template snapshot

The **test/** directory contains an older, monolithic React + Express template snapshot with a legacy manifest shape. Its README files describe that snapshot only. It is not the canonical modular template source used by default; new project generation uses **mal-func/cdis-template-edit** unless the template source is explicitly overridden.

## Troubleshooting GitHub API responses

The modern downloader resolves branches and tags and reads the Git tree through GitHub's public REST API. When `GH_TOKEN` or `GITHUB_TOKEN` is set, requests use that token; otherwise they are unauthenticated. If template resolution or tree retrieval returns HTTP 403, confirm that the configured repository is public and accessible, then check the applicable GitHub API rate limit and token permissions. A 403 at this stage is an API-access failure; it does not by itself indicate an invalid manifest or broken template files. The CI live integration tests use the Actions-provided `GITHUB_TOKEN` to reduce anonymous rate-limit failures.
