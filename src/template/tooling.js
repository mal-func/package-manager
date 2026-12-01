import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const BIOME_VERSION = "^2.6.9";
const PRETTIER_VERSION = "^3.6.2";
const LOCKFILE_NPM_VERSION = "^11.6.0";

function optionsFor(manifest, area, id, capability) {
    return manifest.tooling?.[area]?.[id]?.[capability]?.options ?? [];
}

function choose(options, requested, label) {
    if (requested !== undefined) {
        const found = options.find(option => option.id === requested);
        if (!found) {
            throw new Error(`Unknown ${label} '${requested}'. Available options: ${options.map(option => option.id).join(", ")}.`);
        }
        return found.id;
    }
    return options.find(option => option.default === true)?.id ?? options[0]?.id ?? null;
}

export function resolveToolingSelection(manifest, technologySelection, requested = {}) {
    if (requested.ruffFormat === true && technologySelection.backend.id !== "fastapi") {
        throw new Error("Ruff formatting can only be enabled for the FastAPI backend.");
    }
    const frontendOptions = optionsFor(manifest, "frontends", technologySelection.frontend.id, "linting");
    const backendOptions = optionsFor(manifest, "backends", technologySelection.backend.id, "linting");
    return {
        frontendLinter: choose(frontendOptions, requested.frontendLinter, "frontend linter"),
        backendLinter: choose(backendOptions, requested.backendLinter, "backend linter"),
        prettier: requested.prettier === true,
        ruffFormat: requested.ruffFormat === true
    };
}

function readPackage(packagePath) {
    if (!fs.existsSync(packagePath)) {
        throw new Error(`Cannot configure developer tooling because '${packagePath}' is missing.`);
    }
    return JSON.parse(fs.readFileSync(packagePath, "utf8"));
}

function writePackage(packagePath, value) {
    fs.writeFileSync(packagePath, `${JSON.stringify(value, null, 2)}\n`);
}

// npm 10.9.x can crash in Arborist's peer-set construction for some valid
// dependency graphs (including the template's Vitest 4.1 graph). Use npm 11
// only to create the lockfile; the generated project can still be installed
// with npm 10 because its lockfile is already complete and consistent.
export function regenerateLockfile(projectDirectory) {
    const executable = process.platform === "win32" ? "npx.cmd" : "npx";
    const args = [
        "--yes",
        `npm@${LOCKFILE_NPM_VERSION}`,
        "install",
        "--package-lock-only",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund"
    ];
    const result = spawnSync(executable, args, {
        cwd: projectDirectory,
        encoding: "utf8",
        windowsHide: true,
        shell: process.platform === "win32",
        timeout: 300000,
        maxBuffer: 10 * 1024 * 1024,
        env: { ...process.env, npm_config_update_notifier: "false" }
    });

    if (result.error || result.status !== 0) {
        const detail = result.error?.message || result.stderr?.trim() || result.stdout?.trim() || `exit code ${result.status}`;
        throw new Error(
            `Could not regenerate package-lock.json in '${projectDirectory}' using npm ${LOCKFILE_NPM_VERSION}. ${detail}`
        );
    }

    const lockPath = path.join(projectDirectory, "package-lock.json");
    if (!fs.existsSync(lockPath)) {
        throw new Error(`npm completed without creating '${lockPath}'.`);
    }
}

function useBiome(projectDirectory, technologyId) {
    const packagePath = path.join(projectDirectory, "package.json");
    const packageJson = readPackage(packagePath);
    packageJson.devDependencies ??= {};
    for (const name of Object.keys(packageJson.devDependencies)) {
        if (name === "eslint" || name === "@eslint/js" || name === "globals" ||
            name === "typescript-eslint" || name.startsWith("eslint-") ||
            name.startsWith("@typescript-eslint/")) {
            delete packageJson.devDependencies[name];
        }
    }
    packageJson.devDependencies["@biomejs/biome"] = BIOME_VERSION;
    packageJson.scripts ??= {};
    packageJson.scripts.lint = "biome lint .";
    writePackage(packagePath, packageJson);

    for (const name of ["eslint.config.js", "eslint.config.mjs", ".eslintrc", ".eslintrc.json"]) {
        const configPath = path.join(projectDirectory, name);
        if (fs.existsSync(configPath)) fs.rmSync(configPath, { force: true });
    }
    const biomeConfig = {
        "$schema": "https://biomejs.dev/schemas/2.6.9/schema.json",
        "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true },
        "files": { "ignoreUnknown": true },
        "linter": { "enabled": true, "rules": { "recommended": true } },
        "formatter": { "enabled": false }
    };
    if (technologyId === "vue") biomeConfig.html = { experimentalFullSupportEnabled: true, formatter: { enabled: false } };
    fs.writeFileSync(path.join(projectDirectory, "biome.json"), `${JSON.stringify(biomeConfig, null, 2)}\n`);
}

function addPrettier(projectDirectory) {
    const packagePath = path.join(projectDirectory, "package.json");
    const packageJson = readPackage(packagePath);
    packageJson.devDependencies ??= {};
    packageJson.devDependencies.prettier = PRETTIER_VERSION;
    packageJson.scripts ??= {};
    packageJson.scripts.format = "prettier --write .";
    packageJson.scripts["format:check"] = "prettier --check .";
    writePackage(packagePath, packageJson);
    fs.writeFileSync(path.join(projectDirectory, ".prettierrc.json"), `${JSON.stringify({
        "semi": true,
        "singleQuote": false,
        "trailingComma": "all",
        "printWidth": 100
    }, null, 2)}\n`);
    fs.writeFileSync(path.join(projectDirectory, ".prettierignore"), "node_modules\ndist\ncoverage\n");
}

function enableRuffFormat(projectDirectory) {
    const pyprojectPath = path.join(projectDirectory, "pyproject.toml");
    if (!fs.existsSync(pyprojectPath)) {
        throw new Error(`Cannot enable Ruff formatting because '${pyprojectPath}' is missing.`);
    }
    let content = fs.readFileSync(pyprojectPath, "utf8");
    if (!/^\[tool\.ruff\.format\]/m.test(content)) {
        content = content.trimEnd() + "\n\n[tool.ruff.format]\nquote-style = \"double\"\n";
    }
    fs.writeFileSync(pyprojectPath, content);
}

export function applyToolingSelection(
    destination,
    technologySelection,
    toolingSelection,
    { regenerate = regenerateLockfile } = {}
) {
    const frontendDirectory = path.join(destination, technologySelection.frontend.path);
    const backendDirectory = path.join(destination, technologySelection.backend.path);
    const changedJavaScriptProjects = new Set();

    if (toolingSelection.frontendLinter === "biome") {
        useBiome(frontendDirectory, technologySelection.frontend.id);
        changedJavaScriptProjects.add(frontendDirectory);
    }
    if (toolingSelection.backendLinter === "biome") {
        useBiome(backendDirectory, technologySelection.backend.id);
        changedJavaScriptProjects.add(backendDirectory);
    }
    if (toolingSelection.prettier) {
        addPrettier(frontendDirectory);
        changedJavaScriptProjects.add(frontendDirectory);
        if (technologySelection.backend.id === "express") {
            addPrettier(backendDirectory);
            changedJavaScriptProjects.add(backendDirectory);
        }
    }
    if (toolingSelection.ruffFormat && technologySelection.backend.id === "fastapi") {
        enableRuffFormat(backendDirectory);
    }

    // Regenerate only after all package.json mutations so each lockfile
    // describes the final dependency graph and remains usable with npm ci.
    for (const projectDirectory of changedJavaScriptProjects) {
        regenerate(projectDirectory);
    }
}
