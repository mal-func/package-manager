# Legacy template snapshot (reference only)

This directory contains a historical, single-stack CDIS engineering-template snapshot. It is **not** the current canonical template and must not be used as the source of truth for new CDIS projects.

The current canonical template is maintained separately at [mal-func/cdis-template-edit](https://github.com/mal-func/cdis-template-edit). It supports React and Vue frontends with Express and FastAPI backends, as declared in that repository's `cdis-template.json`.

## Why this directory exists

The snapshot preserves the earlier React + Express + MySQL/Prisma layout and its associated documentation. It is useful only when inspecting the historical layout and legacy manifest/archive compatibility behavior. The current CLI default source is `mal-func/cdis-template-edit`, not this directory.

## Historical structure

- `front-end/`: legacy React frontend.
- `back-end/`: legacy Express backend.
- `deployment/`: legacy deployment setup for that single-stack snapshot.
- `docs/`: documentation bundled with that snapshot.
- `cdis-template.json`: legacy manifest without the current selectable `frontends` and `backends` arrays.

Do not copy setup commands or architecture guidance from these historical component READMEs into a current modular project. For current instructions, use the [template root README](https://github.com/mal-func/cdis-template-edit#readme) and its implementation-specific READMEs.