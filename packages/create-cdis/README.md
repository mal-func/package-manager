# create-cdis

`create-cdis` is the npm initializer for CDIS. It provides the `npm create cdis` entry point and launches the `cdis` executable supplied by the compatible `cdis-cli` dependency. The core CLI owns project generation, manifest handling and template commands.

## Requirements

- Node.js 22 or newer
- npm

## Usage

Start the interactive generator:

```bash
npm create cdis@latest
```

Provide a project name:

```bash
npm create cdis@latest my-project
```

Select a stack explicitly:

```bash
npm create cdis@latest -- my-project --frontend vue --backend fastapi
```

Forward core CLI commands and flags:

```bash
npm create cdis@latest -- --help
npm create cdis@latest -- template options
npm create cdis@latest -- template info
npm create cdis@latest -- template versions
npm create cdis@latest -- create my-project
```

With no project name, the core CLI prompts for one. If frontend/backend IDs are omitted, it uses the defaults declared in the current template manifest. The initializer does not contain a separate copy of the generator.

## Package development

This directory contains the initializer package. Its executable forwards arguments to the installed `cdis` command and inherits the terminal's standard input/output. To change project generation, update the core CLI in the repository root rather than duplicating generator logic here.