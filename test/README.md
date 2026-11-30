# Legacy template snapshot (not the current CDIS template)

This directory contains a historical, monolithic CDIS project snapshot. Its manifest, **cdis-template.json**, uses the older format and does not declare selectable frontend/backend implementations. The source here is React + TypeScript, Node.js + Express + TypeScript, Prisma and MySQL.

**Do not use this directory as the canonical source for new CDIS projects.** The current modular template is [mal-func/cdis-template-edit](https://github.com/mal-func/cdis-template-edit), which declares React/Vue frontends and Express/FastAPI backends. The CLI defaults to that repository.

The files under this directory are retained as a legacy snapshot inside the package-manager repository. Their README files and instructions describe this older snapshot only; they should not be copied into or treated as documentation for newly generated modular projects.

For the current CLI and template workflow, start with the [package-manager README](../README.md) and the [canonical template README](https://github.com/mal-func/cdis-template-edit#readme).
