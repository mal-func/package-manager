# create-cdis

The npm initializer for CDIS. It is a small launcher around the `cdis-cli` package; all project generation and template commands remain implemented in the core CLI.

## Usage

Start interactive project creation:

```bash
npm create cdis@latest
```

Pass a project name:

```bash
npm create cdis@latest my-project
```

Forward CLI commands and options after `--`:

```bash
npm create cdis@latest -- --help
npm create cdis@latest -- template options
npm create cdis@latest -- template info
npm create cdis@latest -- template versions
npm create cdis@latest -- create my-project
npm create cdis@latest -- my-project --frontend vue --backend fastapi
```

The initializer requires Node.js 22 or newer and depends on a compatible published version of `cdis-cli`.
