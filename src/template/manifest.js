import fs from "fs";
import path from "path";
import axios from "axios";
import { TEMPLATE_RAW_BASE } from "../config.js";

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const AUTH_STATUSES = new Set(["available", "planned", "deprecated"]);

function validateCatalogue(options, label, { requirePath = false } = {}) {
    if (!Array.isArray(options) || options.length === 0) throw new Error(`Manifest '${label}' must be a non-empty array.`);
    const ids = new Set(); let defaults = 0;
    for (const option of options) {
        if (!option || typeof option !== "object" || Array.isArray(option) ||
            typeof option.id !== "string" || !ID_PATTERN.test(option.id)) {
            throw new Error(`Every '${label}' entry must be an object with a valid lowercase id.`);
        }
        if (ids.has(option.id)) throw new Error(`Duplicate id '${option.id}' in '${label}'.`);
        ids.add(option.id);
        if (requirePath) {
            if (typeof option.path !== "string" || !option.path.trim()) throw new Error(`Technology '${option.id}' in '${label}' must define a path.`);
            const segments = option.path.split("/");
            if (option.path.startsWith("/") || option.path.includes("\\") || segments.some(s => !s || s === "." || s === "..")) {
                throw new Error(`Technology '${option.id}' in '${label}' has an unsafe path: '${option.path}'.`);
            }
            const expected = label === "frontends" ? "front-end/" : "back-end/";
            if (!option.path.startsWith(expected)) throw new Error(`Technology '${option.id}' in '${label}' must be located under '${expected}'.`);
        }
        if (option.default === true) defaults++;
        if (option.default !== undefined && typeof option.default !== "boolean") throw new Error(`The default field for '${option.id}' in '${label}' must be a boolean.`);
    }
    if (requirePath && defaults !== 1) throw new Error(`Manifest '${label}' must contain exactly one default technology.`);
    if (!requirePath && defaults > 1) throw new Error(`Manifest '${label}' may have at most one default option.`);
    return ids;
}

function validateTooling(tooling, frontendIds, backendIds) {
    if (!tooling || typeof tooling !== "object" || Array.isArray(tooling)) throw new Error("Manifest 'tooling' must be an object.");
    for (const [area, validIds] of [["frontends", frontendIds], ["backends", backendIds]]) {
        if (tooling[area] === undefined) continue;
        if (!tooling[area] || typeof tooling[area] !== "object" || Array.isArray(tooling[area])) throw new Error(`Manifest 'tooling.${area}' must be an object.`);
        for (const [technologyId, capabilities] of Object.entries(tooling[area])) {
            if (!validIds.has(technologyId)) throw new Error(`Tooling references unknown technology '${technologyId}'.`);
            if (!capabilities || typeof capabilities !== "object" || Array.isArray(capabilities)) throw new Error(`Tooling for '${technologyId}' must be an object.`);
            for (const [capability, config] of Object.entries(capabilities)) {
                if (!config || typeof config !== "object" || Array.isArray(config) || !Array.isArray(config.options) || config.options.length === 0) throw new Error(`Tooling '${technologyId}.${capability}' must declare a non-empty options array.`);
                validateCatalogue(config.options, `tooling.${technologyId}.${capability}`);
                if (config.options.filter(option => option.default === true).length !== 1) throw new Error(`Tooling '${technologyId}.${capability}' must declare exactly one default option.`);
            }
        }
    }
}

function validateAdapterMap(adapterMap, label, validIds, pathPrefix) {
    if (!adapterMap || typeof adapterMap !== "object" || Array.isArray(adapterMap) ||
        Object.keys(adapterMap).length === 0) {
        throw new Error(`'${label}' must be a non-empty object of adapter paths.`);
    }
    for (const [technologyId, adapterPath] of Object.entries(adapterMap)) {
        if (validIds && !validIds.has(technologyId)) {
            throw new Error(`'${label}' references unknown technology '${technologyId}'.`);
        }
        if (typeof adapterPath !== "string" || !adapterPath.trim() ||
            adapterPath.startsWith("/") || adapterPath.includes("\\") ||
            adapterPath.split("/").some(segment => !segment || segment === "." || segment === "..") ||
            (pathPrefix && !adapterPath.startsWith(`${pathPrefix}${technologyId}/`))) {
            throw new Error(`'${label}' has an unsafe adapter path for '${technologyId}'.`);
        }
    }
}

function validateTextReplacements(generation, label) {
    if (generation.textReplacements === undefined) return;
    const edits = generation.textReplacements;
    if (!edits || typeof edits !== "object" || Array.isArray(edits)) {
        throw new Error(`${label} textReplacements must be an object.`);
    }
    for (const [filePath, replacements] of Object.entries(edits)) {
        if (filePath.startsWith("/") || filePath.includes("\\\\") ||
            filePath.split("/").some(segment => !segment || segment === "." || segment === "..") ||
            !Array.isArray(replacements) || replacements.length === 0) {
            throw new Error(`${label} has invalid text replacement configuration.`);
        }
        for (const replacement of replacements) {
            if (!replacement || typeof replacement !== "object" || Array.isArray(replacement) ||
                typeof replacement.find !== "string" || !replacement.find ||
                typeof replacement.replace !== "string") {
                throw new Error(`${label} has an invalid text replacement for '${filePath}'.`);
            }
        }
    }
}

function validateAuth(auth, frontendIds, backendIds) {
    if (!auth || typeof auth !== "object" || Array.isArray(auth)) throw new Error("Manifest 'authentication' must be an object.");
    const selection = auth.selection;
    if (!selection || typeof selection !== "object" || Array.isArray(selection)) throw new Error("Manifest 'authentication.selection' must be an object.");
    if (typeof selection.required !== "boolean") throw new Error("Manifest 'authentication.selection.required' must be a boolean.");
    if (typeof selection.default !== "string") throw new Error("Manifest 'authentication.selection.default' must be a string.");
    const options = auth.options;
    const ids = validateCatalogue(options, "authentication.options");
    if (!ids.has(selection.default)) throw new Error("Authentication default must reference a declared option.");
    for (const option of options) {
        if (!AUTH_STATUSES.has(option.status)) throw new Error(`Authentication option '${option.id}' must have status available, planned, or deprecated.`);
        if (option.status === "available" && option.id !== "none") {
            if (!option.frontendAdapters || !option.backendAdapters || typeof option.frontendAdapters !== "object" || typeof option.backendAdapters !== "object") {
                throw new Error(`Available authentication option '${option.id}' must declare frontendAdapters and backendAdapters.`);
            }
            validateAdapterMap(option.frontendAdapters, `Authentication frontendAdapters for '${option.id}'`, frontendIds, "front-end/");
            validateAdapterMap(option.backendAdapters, `Authentication backendAdapters for '${option.id}'`, backendIds, "back-end/");
        }
        if (option.compatibility !== undefined) {
            if (!option.compatibility || typeof option.compatibility !== "object" || Array.isArray(option.compatibility)) throw new Error(`Authentication compatibility for '${option.id}' must be an object.`);
            for (const [frontend, backends] of Object.entries(option.compatibility)) {
                if (!Array.isArray(backends) || backends.some(id => typeof id !== "string")) throw new Error(`Authentication compatibility for '${option.id}' and '${frontend}' must be an array of backend ids.`);
            }
        }
    }
    for (const option of options) {
        const generation = option.generation;
        if (generation === undefined) continue;
        if (!generation || typeof generation !== "object" || Array.isArray(generation)) {
            throw new Error(`Authentication generation config for '${option.id}' must be an object.`);
        }
        if (generation.excludePaths !== undefined &&
            (!Array.isArray(generation.excludePaths) || generation.excludePaths.some(item =>
                typeof item !== "string" || !item.trim() || item.startsWith("/") || item.includes("\\") ||
                item.split("/").some(segment => !segment || segment === "." || segment === "..")))) {
            throw new Error(`Authentication generation exclusions for '${option.id}' must be safe relative paths.`);
        }
        if (generation.replacements !== undefined) {
            if (!generation.replacements || typeof generation.replacements !== "object" || Array.isArray(generation.replacements)) {
                throw new Error(`Authentication generation replacements for '${option.id}' must be an object.`);
            }
            for (const [filePath, content] of Object.entries(generation.replacements)) {
                if (typeof content !== "string" || filePath.startsWith("/") || filePath.includes("\\") ||
                    filePath.split("/").some(segment => !segment || segment === "." || segment === "..")) {
                    throw new Error(`Authentication replacement for '${option.id}' has an invalid path or content.`);
                }
            }
        }
        validateTextReplacements(generation, `Authentication generation for '${option.id}'`);
    }
    const selected = options.find(option => option.id === selection.default);
    if (selected.status !== "available") throw new Error("Authentication default must be an available option.");
    if (auth.machineIdentity !== undefined) {
        validateCatalogue(auth.machineIdentity, "authentication.machineIdentity");
        for (const option of auth.machineIdentity) {
            if (!AUTH_STATUSES.has(option.status)) {
                throw new Error(`Machine identity option '${option.id}' must have status available, planned, or deprecated.`);
            }
            if (option.status === "available") {
                validateAdapterMap(option.backendAdapters, `Machine identity backendAdapters for '${option.id}'`, backendIds, "back-end/");
            }
            if (option.backendAdapters !== undefined && Object.keys(option.backendAdapters).length > 0) {
                validateAdapterMap(
                    option.backendAdapters,
                    `Machine identity backendAdapters for '${option.id}'`,
                    backendIds,
                    "back-end/"
                );
            }
            if (option.generation !== undefined) {
                const generation = option.generation;
                if (!generation || typeof generation !== "object" || Array.isArray(generation)) {
                    throw new Error(`Machine identity generation config for '${option.id}' must be an object.`);
                }
                if (generation.excludePaths !== undefined &&
                    (!Array.isArray(generation.excludePaths) || generation.excludePaths.some(item =>
                        typeof item !== "string" || !item.trim() || item.startsWith("/") || item.includes("\\") ||
                        item.split("/").some(segment => !segment || segment === "." || segment === "..")))) {
                    throw new Error(`Machine identity exclusions for '${option.id}' must be safe relative paths.`);
                }
                if (generation.replacements !== undefined) {
                    if (!generation.replacements || typeof generation.replacements !== "object" || Array.isArray(generation.replacements)) {
                        throw new Error(`Machine identity replacements for '${option.id}' must be an object.`);
                    }
                    for (const [filePath, content] of Object.entries(generation.replacements)) {
                        if (typeof content !== "string" || filePath.startsWith("/") || filePath.includes("\\") ||
                            filePath.split("/").some(segment => !segment || segment === "." || segment === "..")) {
                            throw new Error(`Machine identity replacement for '${option.id}' has an invalid path or content.`);
                        }
                    }
                }
                validateTextReplacements(generation, `Machine identity generation for '${option.id}'`);
            }
        }
    }
    if (auth.machineIdentityDefaults !== undefined) {
        const generation = auth.machineIdentityDefaults.generation;
        if (!generation || typeof generation !== "object" || Array.isArray(generation)) {
            throw new Error("Manifest 'authentication.machineIdentityDefaults.generation' must be an object.");
        }
        if (generation.excludePaths !== undefined &&
            (!Array.isArray(generation.excludePaths) || generation.excludePaths.some(item =>
                typeof item !== "string" || !item.trim() || item.startsWith("/") || item.includes("\\") ||
                item.split("/").some(segment => !segment || segment === "." || segment === "..")))) {
            throw new Error("Default machine identity exclusions must be safe relative paths.");
        }
        if (generation.replacements !== undefined) {
            if (!generation.replacements || typeof generation.replacements !== "object" || Array.isArray(generation.replacements)) {
                throw new Error("Default machine identity replacements must be an object.");
            }
            for (const [filePath, content] of Object.entries(generation.replacements)) {
                if (typeof content !== "string" || filePath.startsWith("/") || filePath.includes("\\") ||
                    filePath.split("/").some(segment => !segment || segment === "." || segment === "..")) {
                    throw new Error("Default machine identity replacement has an invalid path or content.");
                }
            }
        }
        validateTextReplacements(generation, "Default machine identity generation");
    }
}

export function validateManifest        validateTextReplacements(generation, "Default machine identity generation");
t(manifest) {
    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest) || !manifest.name || !manifest.schemaVersion) throw new Error("Invalid template manifest.");
    if (manifest.components !== undefined && (!Array.isArray(manifest.components) || manifest.components.some(component => typeof component !== "string" || !component.trim()))) throw new Error("Manifest 'components' must be an array of non-empty paths.");
    const safeRelativePath = value => typeof value === "string" && value.trim() !== "" && !value.startsWith("/") && !value.includes("\\") && value.split("/").every(segment => segment && segment !== "." && segment !== "..");
    if (manifest.components?.some(component => !safeRelativePath(component))) throw new Error("Manifest 'components' contains an unsafe path.");
    if (manifest.files !== undefined && (!manifest.files || typeof manifest.files !== "object" || Array.isArray(manifest.files))) throw new Error("Manifest 'files' must be an object.");
    if (manifest.files?.include !== undefined && (!Array.isArray(manifest.files.include) || manifest.files.include.some(item => !safeRelativePath(item)))) throw new Error("Manifest 'files.include' must be an array of safe relative paths.");
    if (manifest.files?.exclude !== undefined && (!Array.isArray(manifest.files.exclude) || manifest.files.exclude.some(item => typeof item !== "string" || !item.trim() || item.includes("/") || item.includes("\\")))) throw new Error("Manifest 'files.exclude' must be an array of path names.");

    const hasFrontends = manifest.frontends !== undefined, hasBackends = manifest.backends !== undefined;
    if (hasFrontends !== hasBackends) throw new Error("Manifest must define both 'frontends' and 'backends' when technology selection is enabled.");
    if (hasFrontends) {
        const frontendIds = validateCatalogue(manifest.frontends, "frontends", { requirePath: true });
        const backendIds = validateCatalogue(manifest.backends, "backends", { requirePath: true });
        if (manifest.tooling !== undefined) validateTooling(manifest.tooling, frontendIds, backendIds);
        if (manifest.compatibility !== undefined) {
            const compatibility = manifest.compatibility;
            if (!compatibility || typeof compatibility !== "object" || Array.isArray(compatibility)) throw new Error("Manifest 'compatibility' must be an object.");
            for (const frontendId of frontendIds) {
                const allowed = compatibility[frontendId];
                if (!Array.isArray(allowed) || allowed.length === 0) throw new Error(`Compatibility for frontend '${frontendId}' must be a non-empty array of backend ids.`);
                const seen = new Set();
                for (const backendId of allowed) {
                    if (typeof backendId !== "string" || !backendIds.has(backendId)) throw new Error(`Compatibility for frontend '${frontendId}' references unknown backend '${backendId}'.`);
                    if (seen.has(backendId)) throw new Error(`Compatibility for frontend '${frontendId}' contains duplicate backend '${backendId}'.`);
                    seen.add(backendId);
                }
            }
            for (const frontendId of Object.keys(compatibility)) if (!frontendIds.has(frontendId)) throw new Error(`Compatibility references unknown frontend '${frontendId}'.`);
        }
    }
    if (manifest.authentication !== undefined) validateAuth(manifest.authentication, hasFrontends ? new Set(manifest.frontends.map(item => item.id)) : undefined, hasBackends ? new Set(manifest.backends.map(item => item.id)) : undefined);
    return manifest;
}

export function readManifest(templateDirectory) {
    const manifestPath = path.join(templateDirectory, "cdis-template.json");
    if (!fs.existsSync(manifestPath)) throw new Error("Template manifest not found.");
    let manifest;
    try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")); }
    catch (error) { throw new Error(`Could not parse template manifest: ${error.message}`); }
    return validateManifest(manifest);
}

export async function fetchTemplateManifest(version) {
    const encodedRef = version.split("/").map(encodeURIComponent).join("/");
    const manifestUrl = `${TEMPLATE_RAW_BASE}/${encodedRef}/cdis-template.json`;
    try {
        const response = await axios.get(manifestUrl);
        return validateManifest(response.data);
    } catch (error) {
        if (error.response?.status === 404) throw new Error(`Manifest not found for template version '${version}'.`);
        if (/^(Invalid template manifest|Manifest |Every |Duplicate |Technology |Compatibility |Authentication )/.test(error.message)) throw error;
        throw new Error(`Could not retrieve template manifest: ${error.message}`);
    }
}
