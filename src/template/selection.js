import { validateManifest } from "./manifest.js";

function resolveOption(options, requestedId, label) {
    if (requestedId !== undefined && requestedId !== null) {
        if (typeof requestedId !== "string" || requestedId.trim() === "") throw new Error(`Please provide a valid ${label} id.`);
        const option = options.find(item => item.id === requestedId);
        if (!option) throw new Error(`Unknown ${label} '${requestedId}'. Available options: ${options.map(item => item.id).join(", ")}.`);
        return option;
    }
    return options.find(option => option.default === true);
}

export function resolveTechnologySelection(manifest, { frontend, backend } = {}) {
    validateManifest(manifest);
    if (!Array.isArray(manifest.frontends) || !Array.isArray(manifest.backends)) throw new Error("This template does not support technology selection.");
    const selectedFrontend = resolveOption(manifest.frontends, frontend, "frontend");
    const selectedBackend = resolveOption(manifest.backends, backend, "backend");
    const compatibilityChecked = manifest.compatibility !== undefined;
    if (compatibilityChecked && !manifest.compatibility[selectedFrontend.id].includes(selectedBackend.id)) {
        throw new Error(`The combination frontend '${selectedFrontend.id}' and backend '${selectedBackend.id}' is not supported by this template.`);
    }
    return { frontend: selectedFrontend, backend: selectedBackend, compatibilityChecked };
}

export function resolveAuthenticationSelection(manifest, requestedId) {
    validateManifest(manifest);
    const catalogue = manifest.authentication;
    if (!catalogue) {
        if (requestedId !== undefined) throw new Error("This template does not support authentication selection.");
        return null;
    }
    const requested = requestedId ?? catalogue.selection.default;
    if (typeof requested !== "string" || !requested.trim()) throw new Error("Please provide a valid authentication id.");
    const option = catalogue.options.find(item => item.id === requested);
    if (!option) throw new Error(`Unknown authentication strategy '${requested}'. Available options: ${catalogue.options.map(item => item.id).join(", ")}.`);
    if (option.status !== "available") throw new Error(`Authentication strategy '${requested}' is not implemented yet (status: ${option.status}). Choose an available strategy.`);
    if (catalogue.selection.required && !requested) throw new Error("An authentication strategy must be selected.");
    return option;
}

export function validateAuthenticationCompatibility(authentication, technologySelection) {
    if (!authentication || !authentication.compatibility) return true;
    const allowed = authentication.compatibility[technologySelection.frontend.id] ?? [];
    if (!allowed.includes(technologySelection.backend.id)) {
        throw new Error(`Authentication strategy '${authentication.id}' is not supported with ${technologySelection.frontend.id} + ${technologySelection.backend.id}.`);
    }
    return true;
}


/**
 * Machine identity is opt-in and independent from human sign-in. An omitted
 * machine strategy means the generated project has no machine credential
 * provider selected.
 */
export function resolveMachineIdentitySelection(manifest, requestedId, technologySelection) {
    const catalogue = manifest.authentication?.machineIdentity;
    if (!catalogue) {
        if (requestedId !== undefined) throw new Error("This template does not support machine identity selection.");
        return null;
    }
    if (requestedId === undefined) return null;

    if (typeof requestedId !== "string" || !requestedId.trim()) {
        throw new Error("Please provide a valid machine identity id.");
    }
    const option = catalogue.find(item => item.id === requestedId);
    if (!option) {
        throw new Error(`Unknown machine identity strategy '${requestedId}'. Available options: ${catalogue.map(item => item.id).join(", ")}.`);
    }
    if (option.status !== "available") {
        throw new Error(`Machine identity strategy '${requestedId}' is not implemented yet (status: ${option.status}). Choose an available strategy.`);
    }
    const adapterPath = option.backendAdapters?.[technologySelection.backend.id];
    if (!adapterPath) {
        throw new Error(`Machine identity strategy '${requestedId}' does not support backend '${technologySelection.backend.id}'.`);
    }
    return option;
}
