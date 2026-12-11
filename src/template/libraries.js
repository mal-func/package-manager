import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

function optionList(manifest, area, technology, capability) {
    return manifest.libraries?.[area]?.[technology]?.[capability]?.options ?? [];
}

function choose(options, requested, label) {
    if (requested !== undefined) {
        const option = options.find(item => item.id === requested);
        if (!option) throw new Error(`Unknown ${label} '${requested}'. Available options: ${options.map(item => item.id).join(", ") || "none"}.`);
        return option;
    }
    return options.find(item => item.default === true) ?? options[0] ?? null;
}

export function resolveLibrarySelection(manifest, technologySelection, requested = {}) {
    const frontendUiOptions = optionList(manifest, "frontends", technologySelection.frontend.id, "ui");
    const backendValidationOptions = optionList(manifest, "backends", technologySelection.backend.id, "validation");
    const frontendUi = choose(frontendUiOptions, requested.frontendUi, "frontend UI library");
    const backendValidation = choose(backendValidationOptions, requested.backendValidation, "backend validation library");
    return {
        frontendUi: frontendUi?.id ?? null,
        backendValidation: backendValidation?.id ?? null,
        frontendUiOption: frontendUi,
        backendValidationOption: backendValidation
    };
}

function readPackage(directory) {
    const file = path.join(directory, "package.json");
    if (!fs.existsSync(file)) throw new Error(`Cannot apply selected library because '${file}' is missing.`);
    return { file, value: JSON.parse(fs.readFileSync(file, "utf8")) };
}

function writePackage(file, value) {
    fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function regenerateLockfile(directory) {
    const executable = process.platform === "win32" ? "npx.cmd" : "npx";
    const result = spawnSync(executable, ["--yes", "npm@11.6.0", "install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], {
        cwd: directory, encoding: "utf8", windowsHide: true, shell: process.platform === "win32",
        timeout: 300000, maxBuffer: 10 * 1024 * 1024,
        env: { ...process.env, npm_config_update_notifier: "false" }
    });
    if (result.error || result.status !== 0) {
        const detail = result.error?.message || result.stderr?.trim() || result.stdout?.trim() || `exit code ${result.status}`;
        throw new Error(`Could not regenerate package-lock.json in '${directory}'. ${detail}`);
    }
    if (!fs.existsSync(path.join(directory, "package-lock.json"))) throw new Error(`npm did not create a lockfile in '${directory}'.`);
}

function applyVuePlugin(directory, plugin) {
    const mainFile = path.join(directory, "src", "main.ts");
    if (!fs.existsSync(mainFile)) throw new Error(`Cannot configure Vue UI library: '${mainFile}' is missing.`);
    let source = fs.readFileSync(mainFile, "utf8");
    if (plugin === "primevue") {
        if (!source.includes('from "primevue/config"')) source = 'import PrimeVue from "primevue/config";\nimport Aura from "@primevue/themes/aura";\n' + source;
        source = source.replace("createApp(App).use(createPinia())", "createApp(App).use(PrimeVue, { theme: { preset: Aura } }).use(createPinia())");
    } else if (plugin === "element-plus") {
        if (!source.includes('from "element-plus"')) source = 'import ElementPlus from "element-plus";\nimport "element-plus/dist/index.css";\n' + source;
        source = source.replace("createApp(App).use(createPinia())", "createApp(App).use(ElementPlus).use(createPinia())");
    }
    fs.writeFileSync(mainFile, source);
}

export function applyLibrarySelection(destination, technologySelection, selection, { regenerate = regenerateLockfile } = {}) {
    const changedProjects = new Set();
    const frontendDirectory = path.join(destination, technologySelection.frontend.path);
    const backendDirectory = path.join(destination, technologySelection.backend.path);

    const frontendOption = selection.frontendUiOption;
    if (frontendOption && frontendOption.id !== "none") {
        const { file, value } = readPackage(frontendDirectory);
        value.dependencies ??= {};
        Object.assign(value.dependencies, frontendOption.dependencies ?? {});
        writePackage(file, value);
        if (frontendOption.setup === "primevue" || frontendOption.setup === "element-plus") applyVuePlugin(frontendDirectory, frontendOption.setup);
        changedProjects.add(frontendDirectory);
    }

    const backendOption = selection.backendValidationOption;
    if (backendOption && backendOption.id !== "zod" && Object.keys(backendOption.dependencies ?? {}).length > 0) {
        const { file, value } = readPackage(backendDirectory);
        value.dependencies ??= {};
        Object.assign(value.dependencies, backendOption.dependencies);
        writePackage(file, value);
        changedProjects.add(backendDirectory);
        if (backendOption.id === "joi") {
            const helperDirectory = path.join(backendDirectory, "src", "lib", "validation");
            fs.mkdirSync(helperDirectory, { recursive: true });
            fs.writeFileSync(path.join(helperDirectory, "joi.ts"), [
                'import Joi from "joi";',
                'import type { Request, Response, NextFunction } from "express";',
                '',
                'export function validateWithJoi(schema: Joi.ObjectSchema) {',
                '  return (req: Request, res: Response, next: NextFunction) => {',
                '    const { error, value } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });',
                '    if (error) {',
                '      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: error.details[0]?.message ?? "Invalid request." } });',
                '      return;',
                '    }',
                '    req.body = value;',
                '    next();',
                '  };',
                '}',
                ''
            ].join("\n"));
        }
    }

    for (const directory of changedProjects) regenerate(directory);
}
