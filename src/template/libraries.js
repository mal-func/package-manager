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

function prependImports(source, imports) {
    for (const statement of imports) {
        if (!source.includes(statement)) source = statement + "\\n" + source;
    }
    return source;
}

function applyReactProvider(directory, provider) {
    const mainFile = path.join(directory, "src", "main.tsx");
    if (!fs.existsSync(mainFile)) throw new Error(`Cannot configure React UI library: '${mainFile}' is missing.`);
    let source = fs.readFileSync(mainFile, "utf8");
    const configs = {
        chakra: {
            imports: ['import { ChakraProvider, defaultSystem } from "@chakra-ui/react";'],
            wrapper: '<ChakraProvider value={defaultSystem}><App /></ChakraProvider>'
        },
        mantine: {
            imports: ['import { MantineProvider } from "@mantine/core";', 'import "@mantine/core/styles.css";'],
            wrapper: '<MantineProvider><App /></MantineProvider>'
        },
        mui: {
            imports: ['import { ThemeProvider, createTheme } from "@mui/material/styles";', 'import CssBaseline from "@mui/material/CssBaseline";'],
            wrapper: '<ThemeProvider theme={cdisTheme}><CssBaseline /><App /></ThemeProvider>',
            setup: 'const cdisTheme = createTheme();'
        }
    };
    const config = configs[provider];
    if (!config) return;
    source = prependImports(source, config.imports);
    if (config.setup && !source.includes("const cdisTheme = createTheme()")) source = source.replace(/(createRoot\\([^;]+;)/, `const cdisTheme = createTheme();\\n$1`);
    if (!source.includes(config.wrapper)) source = source.replace("<App />", config.wrapper);
    fs.writeFileSync(mainFile, source);
}

function applyVuePlugin(directory, plugin) {
    const mainFile = path.join(directory, "src", "main.ts");
    if (!fs.existsSync(mainFile)) throw new Error(`Cannot configure Vue UI library: '${mainFile}' is missing.`);
    let source = fs.readFileSync(mainFile, "utf8");
    if (plugin === "primevue") {
        source = prependImports(source, ['import PrimeVue from "primevue/config";', 'import Aura from "@primevue/themes/aura";']);
        source = source.replace("createApp(App).use(createPinia())", "createApp(App).use(PrimeVue, { theme: { preset: Aura } }).use(createPinia())");
    } else if (plugin === "element-plus") {
        source = prependImports(source, ['import ElementPlus from "element-plus";', 'import "element-plus/dist/index.css";']);
        source = source.replace("createApp(App).use(createPinia())", "createApp(App).use(ElementPlus).use(createPinia())");
    } else if (plugin === "vuetify") {
        source = prependImports(source, ['import "vuetify/styles";', 'import { createVuetify } from "vuetify";', 'import * as components from "vuetify/components";', 'import * as directives from "vuetify/directives";']);
        if (!source.includes("const cdisVuetify = createVuetify")) source = source.replace("const queryClient =", "const cdisVuetify = createVuetify({ components, directives });\\n\\nconst queryClient =");
        source = source.replace("createApp(App).use(createPinia())", "createApp(App).use(cdisVuetify).use(createPinia())");
    } else if (plugin === "quasar") {
        source = prependImports(source, ['import { Quasar } from "quasar";', 'import "quasar/src/css/index.sass";']);
        source = source.replace("createApp(App).use(createPinia())", "createApp(App).use(Quasar, { plugins: {} }).use(createPinia())");
        const viteFile = path.join(directory, "vite.config.ts");
        if (!fs.existsSync(viteFile)) throw new Error(`Cannot configure Quasar: '${viteFile}' is missing.`);
        let vite = fs.readFileSync(viteFile, "utf8");
        vite = prependImports(vite, ['import { quasar, transformAssetUrls } from "@quasar/vite-plugin";']);
        vite = vite.replace("plugins: [vue()],", "plugins: [vue({ template: { transformAssetUrls } }), quasar()],");
        fs.writeFileSync(viteFile, vite);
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
        if (frontendOption.devDependencies) { value.devDependencies ??= {}; Object.assign(value.devDependencies, frontendOption.devDependencies); }
        writePackage(file, value);
        if (["primevue", "element-plus", "vuetify", "quasar"].includes(frontendOption.setup)) applyVuePlugin(frontendDirectory, frontendOption.setup);
        if (["chakra", "mantine", "mui"].includes(frontendOption.setup)) applyReactProvider(frontendDirectory, frontendOption.setup);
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
