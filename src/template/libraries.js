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


function writeJoiIntegration(backendDirectory) {
    const files = {
        "src/lib/validation/joiAdapter.ts": [
            'import type { AnySchema } from "joi";',
            '',
            'export function fromJoi<T>(schema: AnySchema) {',
            '  const safeParse = (input: unknown) => {',
            '    const { error, value } = schema.validate(input, { abortEarly: false, stripUnknown: true, convert: true });',
            '    if (error) return { success: false as const, error: { issues: error.details.map((detail) => ({ message: detail.message })) } };',
            '    return { success: true as const, data: value as T };',
            '  };',
            '  return {',
            '    safeParse,',
            '    parse(input: unknown): T {',
            '      const result = safeParse(input);',
            '      if (!result.success) throw new Error(result.error.issues.map((issue) => issue.message).join(" "));',
            '      return result.data;',
            '    },',
            '  };',
            '}',
            ''
        ],
        "src/data-transfer-object/auth.dto.ts": [
            'import Joi from "joi";',
            'import { fromJoi } from "../lib/validation/joiAdapter.js";',
            '',
            'export interface RegisterInput { email: string; name: string; password: string; }',
            'export const registerSchema = fromJoi<RegisterInput>(Joi.object({',
            '  email: Joi.string().trim().email().required().messages({ "string.email": "Please provide a valid email address." }),',
            '  name: Joi.string().trim().min(1).max(255).required().messages({ "string.empty": "Name is required.", "any.required": "Name is required." }),',
            '  password: Joi.string().min(8).required().messages({ "string.min": "Password must be at least 8 characters." }),',
            '}));',
            '',
            'export interface LoginInput { email: string; password: string; }',
            'export const loginSchema = fromJoi<LoginInput>(Joi.object({',
            '  email: Joi.string().trim().email().required().messages({ "string.email": "Please provide a valid email address." }),',
            '  password: Joi.string().min(1).required().messages({ "string.empty": "Password is required.", "any.required": "Password is required." }),',
            '}));',
            ''
        ],
        "src/data-transfer-object/user.dto.ts": [
            'import Joi from "joi";',
            'import { fromJoi } from "../lib/validation/joiAdapter.js";',
            '',
            'export interface SetUserRolesInput { roles: string[]; }',
            'export const setUserRolesSchema = fromJoi<SetUserRolesInput>(Joi.object({',
            '  roles: Joi.array().items(Joi.string().trim().min(1).messages({ "string.empty": "Role names can\'t be empty." })).min(1).max(50).required()',
            '    .custom((names: string[]) => Array.from(new Set(names)))',
            '    .messages({ "array.min": "A user must keep at least one role." }),',
            '}));',
            ''
        ],
        "src/data-transfer-object/pagination.dto.ts": [
            'import Joi from "joi";',
            'import { fromJoi } from "../lib/validation/joiAdapter.js";',
            '',
            'export interface PaginationQuery { limit: number; offset: number; }',
            'export const paginationQuerySchema = fromJoi<PaginationQuery>(Joi.object({',
            '  limit: Joi.number().integer().min(1).max(100).default(20),',
            '  offset: Joi.number().integer().min(0).default(0),',
            '}));',
            ''
        ],
        "src/middlewares/validate.ts": [
            'import type { NextFunction, Request, Response } from "express";',
            'import { ValidationError } from "../errors/index.js";',
            '',
            'export interface RequestSchema {',
            '  safeParse(input: unknown):',
            '    | { success: true; data: unknown }',
            '    | { success: false; error: { issues: Array<{ message: string }> } };',
            '}',
            '',
            'export function validateBody(schema: RequestSchema) {',
            '  return (req: Request, _res: Response, next: NextFunction): void => {',
            '    const result = schema.safeParse(req.body);',
            '    if (!result.success) { next(new ValidationError(result.error.issues.map((issue) => issue.message).join(" "))); return; }',
            '    req.body = result.data;',
            '    next();',
            '  };',
            '}',
            '',
            'export function validateQuery(schema: RequestSchema) {',
            '  return (req: Request, _res: Response, next: NextFunction): void => {',
            '    const result = schema.safeParse(req.query);',
            '    if (!result.success) { next(new ValidationError(result.error.issues.map((issue) => issue.message).join(" "))); return; }',
            '    req.validatedQuery = result.data;',
            '    next();',
            '  };',
            '}',
            ''
        ]
    };
    for (const [relativePath, lines] of Object.entries(files)) {
        const filePath = path.join(backendDirectory, relativePath);
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, lines.join("\n"));
    }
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
        if (backendOption.id === "joi") {
            delete value.dependencies.zod;
            value.devDependencies ??= {};
            value.devDependencies.zod ??= "^4.4.3";
        }
        writePackage(file, value);
        changedProjects.add(backendDirectory);
        if (backendOption.id === "joi") writeJoiIntegration(backendDirectory);
    }

    for (const directory of changedProjects) regenerate(directory);
}
