import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import {
    selectTemplateFiles,
    downloadSelectedComponents
} from "../../src/template/component-download.js";

const manifest = {
    components: ["front-end", "back-end", "deployment", "docs"],
    files: {
        include: [".gitignore"],
        exclude: [".env", "node_modules", ".git"]
    }
};
const selection = {
    frontend: { id: "vue", path: "front-end/vue" },
    backend: { id: "fastapi", path: "back-end/fastapi" }
};
const tree = [
    { path: "front-end/react/src/App.tsx", type: "blob" },
    { path: "front-end/vue/src/App.vue", type: "blob" },
    { path: "front-end/vue/.env", type: "blob" },
    { path: "front-end/vue/node_modules/pkg/index.js", type: "blob" },
    { path: "back-end/express/src/server.ts", type: "blob" },
    { path: "back-end/fastapi/app/main.py", type: "blob" },
    { path: "deployment/compose/compose.yaml", type: "blob" },
    { path: "deployment/scripts/deploy.sh", type: "blob", mode: "100755" },
    { path: "docs/START-HERE.md", type: "blob" },
    { path: ".gitignore", type: "blob" },
    { path: "README.md", type: "blob" },
    { path: "cdis-template.json", type: "blob" },
    { path: "front-end/vue/link", type: "blob", mode: "120000" }
];

test("selects only requested technologies, shared components and declared root files", () => {
    const selected = selectTemplateFiles(tree, manifest, selection).map(file => file.path);
    assert.deepEqual(selected, [
        "front-end/vue/src/App.vue",
        "back-end/fastapi/app/main.py",
        "deployment/compose/compose.yaml",
        "deployment/scripts/deploy.sh",
        "docs/START-HERE.md",
        ".gitignore"
    ]);
});

test("downloads selected files into their original template paths", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-component-download-"));
    const snapshot = { sha: "abc123", tree };
    const requested = [];
    try {
        const result = await downloadSelectedComponents(
            root, snapshot, manifest, selection,
            {
                concurrency: 3,
                request: async url => {
                    requested.push(url);
                    return { data: Buffer.from(url.split("/").at(-1)) };
                }
            }
        );

        assert.equal(result.downloadedFiles, 6);
        assert.equal(fs.existsSync(path.join(root, "front-end/vue/src/App.vue")), true);
        assert.equal(fs.existsSync(path.join(root, "back-end/fastapi/app/main.py")), true);
        assert.equal(fs.existsSync(path.join(root, "front-end/react/src/App.tsx")), false);
        assert.equal(fs.existsSync(path.join(root, "back-end/express/src/server.ts")), false);
        assert.equal(fs.existsSync(path.join(root, ".gitignore")), true);
        // Windows does not expose Unix executable bits through fs.stat() reliably.
        // Verify the preserved Git mode on Unix-like platforms only.
        if (process.platform !== "win32") {
            assert.equal(
                (fs.statSync(path.join(root, "deployment/scripts/deploy.sh")).mode & 0o777),
                0o755
            );
        }
        assert.equal(requested.length, 6);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("reports an empty selection instead of creating an empty project", async () => {
    await assert.rejects(
        downloadSelectedComponents(
            path.join(os.tmpdir(), "unused-cdis-destination"),
            { sha: "abc", tree: [] },
            manifest,
            selection,
            { request: async () => ({ data: Buffer.from("") }) }
        ),
        /No files matched/
    );
});

test("prunes auth-profile paths while keeping the remaining selected stack", () => {
    const authManifest = {
        components: ["front-end", "back-end"],
        files: { exclude: [] }
    };
    const authTree = [
        { path: "front-end/react/src/App.tsx", type: "blob" },
        { path: "front-end/react/src/auth/AuthProvider.tsx", type: "blob" },
        { path: "back-end/express/src/server.ts", type: "blob" },
        { path: "back-end/express/src/routes/auth.routes.ts", type: "blob" }
    ];
    const chosen = {
        frontend: { id: "react", path: "front-end/react" },
        backend: { id: "express", path: "back-end/express" },
        authentication: { id: "none", generation: { excludePaths: ["front-end/react/src/auth", "back-end/express/src/routes/auth.routes.ts"] } }
    };
    assert.deepEqual(selectTemplateFiles(authTree, authManifest, chosen).map(file => file.path), [
        "front-end/react/src/App.tsx",
        "back-end/express/src/server.ts"
    ]);
});

test("includes only the selected machine identity adapter directory", () => {
    const machineTree = [
        { path: "front-end/react/src/App.tsx", type: "blob" },
        { path: "back-end/express/src/server.ts", type: "blob" },
        { path: "back-end/express/src/machine-auth/guard.ts", type: "blob" },
        { path: "back-end/express/src/other-provider/guard.ts", type: "blob" },
        { path: "deployment/compose/compose.yaml", type: "blob" }
    ];
    const machineManifest = {
        components: ["front-end", "back-end", "deployment"],
        files: { exclude: [] },
        authentication: {
            machineIdentity: [
                { id: "api-key", backendAdapters: { express: "back-end/express/src/machine-auth" } },
                { id: "mtls", backendAdapters: { express: "back-end/express/src/other-provider" } }
            ]
        }
    };
    const baseSelection = {
        frontend: { id: "react", path: "front-end/react" },
        backend: { id: "express", path: "back-end/express" }
    };
    assert.deepEqual(
        selectTemplateFiles(machineTree, machineManifest, baseSelection).map(file => file.path),
        [
            "front-end/react/src/App.tsx",
            "back-end/express/src/server.ts",
            "deployment/compose/compose.yaml"
        ]
    );
    const chosen = {
        ...baseSelection,
        machineIdentity: {
            id: "api-key",
            backendAdapters: { express: "back-end/express/src/machine-auth" }
        }
    };
    assert.deepEqual(
        selectTemplateFiles(machineTree, machineManifest, chosen).map(file => file.path),
        [
            "front-end/react/src/App.tsx",
            "back-end/express/src/server.ts",
            "back-end/express/src/machine-auth/guard.ts",
            "deployment/compose/compose.yaml"
        ]
    );
});


test("applies machine identity profile exclusions independently from human auth", () => {
    const machineTree = [
        { path: "front-end/react/src/App.tsx", type: "blob" },
        { path: "back-end/express/src/machine-auth/guard.ts", type: "blob" },
        { path: "back-end/express/src/machine-auth/dev-fixture.ts", type: "blob" },
        { path: "back-end/express/src/server.ts", type: "blob" }
    ];
    const chosen = {
        frontend: { id: "react", path: "front-end/react" },
        backend: { id: "express", path: "back-end/express" },
        machineIdentity: {
            id: "api-key",
            backendAdapters: { express: "back-end/express/src/machine-auth" },
            generation: { excludePaths: ["back-end/express/src/machine-auth/dev-fixture.ts"] }
        }
    };
    assert.deepEqual(
        selectTemplateFiles(machineTree, { components: ["front-end", "back-end"], files: { exclude: [] } }, chosen)
            .map(file => file.path),
        [
            "front-end/react/src/App.tsx",
            "back-end/express/src/machine-auth/guard.ts",
            "back-end/express/src/server.ts"
        ]
    );
});

test("applies machine identity replacements only to selected files", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-machine-replacement-"));
    const replacementTree = [
        { path: "front-end/react/src/App.tsx", type: "blob" },
        { path: "back-end/express/src/server.ts", type: "blob" },
        { path: "back-end/express/src/machine-auth/config.ts", type: "blob" }
    ];
    const chosen = {
        frontend: { id: "react", path: "front-end/react" },
        backend: { id: "express", path: "back-end/express" },
        machineIdentity: {
            id: "api-key",
            backendAdapters: { express: "back-end/express/src/machine-auth" },
            generation: {
                replacements: {
                    "back-end/express/src/machine-auth/config.ts": "export const enabled = true;\\n"
                }
            }
        }
    };
    try {
        await downloadSelectedComponents(
            root,
            { sha: "abc123", tree: replacementTree },
            { components: ["front-end", "back-end"], files: { exclude: [] } },
            chosen,
            { request: async () => ({ data: Buffer.from("template") }) }
        );
        assert.equal(
            fs.readFileSync(path.join(root, "back-end/express/src/machine-auth/config.ts"), "utf8"),
            "export const enabled = true;\\n"
        );
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});


test("default project profile removes unselected machine auth routes and files", () => {
    const defaultManifest = {
        components: ["front-end", "back-end"],
        files: { exclude: [] },
        authentication: {
            machineIdentity: [{ id: "api-key", backendAdapters: { express: "back-end/express/src/machine-auth" } }],
            machineIdentityDefaults: {
                generation: {
                    excludePaths: ["back-end/express/src/routes/machineApiKey.routes.ts"]
                }
            }
        }
    };
    const files = [
        { path: "front-end/react/src/App.tsx", type: "blob" },
        { path: "back-end/express/src/routes/index.ts", type: "blob" },
        { path: "back-end/express/src/routes/machineApiKey.routes.ts", type: "blob" },
        { path: "back-end/express/src/machine-auth/guard.ts", type: "blob" }
    ];
    assert.deepEqual(
        selectTemplateFiles(files, defaultManifest, {
            frontend: { id: "react", path: "front-end/react" },
            backend: { id: "express", path: "back-end/express" }
        }).map(file => file.path),
        ["front-end/react/src/App.tsx", "back-end/express/src/routes/index.ts"]
    );
});

test("default project profile applies machine auth route unmount replacements", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-default-machine-profile-"));
    const files = [
        { path: "front-end/react/src/App.tsx", type: "blob" },
        { path: "back-end/express/src/routes/index.ts", type: "blob" }
    ];
    const replacement = 'import { Router } from "express";\\nexport const apiV1Router = Router();\\n';
    const defaultManifest = {
        components: ["front-end", "back-end"],
        files: { exclude: [] },
        authentication: {
            machineIdentityDefaults: {
                generation: {
                    replacements: {
                        "back-end/express/src/routes/index.ts": replacement,
                        // The FastAPI replacement is valid for another backend
                        // selection and must not block this Express generation.
                        "back-end/fastapi/app/main.py": "app = FastAPI()\\n"
                    }
                }
            }
        }
    };
    try {
        await downloadSelectedComponents(
            root,
            { sha: "abc123", tree: files },
            defaultManifest,
            {
                frontend: { id: "react", path: "front-end/react" },
                backend: { id: "express", path: "back-end/express" }
            },
            { request: async () => ({ data: Buffer.from("original template") }) }
        );
        assert.equal(
            fs.readFileSync(path.join(root, "back-end/express/src/routes/index.ts"), "utf8"),
            replacement
        );
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("rejects a missing replacement target inside the selected backend", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-missing-selected-replacement-"));
    try {
        await assert.rejects(
            downloadSelectedComponents(
                root,
                { sha: "abc123", tree: [{ path: "front-end/react/src/App.tsx", type: "blob" }] },
                {
                    components: ["front-end", "back-end"],
                    files: { exclude: [] },
                    authentication: {
                        machineIdentityDefaults: {
                            generation: {
                                replacements: {
                                    "back-end/express/src/routes/index.ts": "export {};"
                                }
                            }
                        }
                    }
                },
                {
                    frontend: { id: "react", path: "front-end/react" },
                    backend: { id: "express", path: "back-end/express" }
                },
                { request: async () => ({ data: Buffer.from("template") }) }
            ),
            /replacement target was not selected/
        );
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("applies text transformations to selected files and skips other backend adapters", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-text-transform-"));
    const files = [
        { path: "front-end/react/src/App.tsx", type: "blob" },
        { path: "back-end/express/prisma/schema.prisma", type: "blob" },
        { path: "back-end/fastapi/app/models.py", type: "blob" }
    ];
    const manifest = {
        components: ["front-end", "back-end"],
        files: { exclude: [] },
        authentication: {
            machineIdentityDefaults: {
                generation: {
                    textReplacements: {
                        "back-end/express/prisma/schema.prisma": [
                            { find: "model MachineApiKey {}", replace: "" }
                        ],
                        "back-end/fastapi/app/models.py": [
                            { find: "class MachineApiKey(Base):", replace: "# machine auth omitted" }
                        ]
                    }
                }
            }
        }
    };
    try {
        await downloadSelectedComponents(
            root,
            { sha: "abc123", tree: files },
            manifest,
            {
                frontend: { id: "react", path: "front-end/react" },
                backend: { id: "express", path: "back-end/express" }
            },
            {
                request: async url => ({
                    data: Buffer.from(url.includes("schema.prisma")
                        ? "generator client {}\\nmodel MachineApiKey {}\\n"
                        : url.includes("models.py") ? "class MachineApiKey(Base):\\n" : "export {};")
                })
            }
        );
        assert.equal(
            fs.readFileSync(path.join(root, "back-end/express/prisma/schema.prisma"), "utf8"),
            "generator client {}\\n\\n"
        );
        assert.equal(
            fs.existsSync(path.join(root, "back-end/fastapi/app/models.py")),
            false,
            "unselected backend files must not be downloaded or transformed"
        );
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("rejects a text transformation that does not match exactly once", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-text-transform-missing-"));
    try {
        await assert.rejects(
            downloadSelectedComponents(
                root,
                { sha: "abc123", tree: [{ path: "back-end/express/src/server.ts", type: "blob" }] },
                {
                    components: ["back-end"],
                    files: { exclude: [] },
                    authentication: {
                        machineIdentityDefaults: {
                            generation: {
                                textReplacements: {
                                    "back-end/express/src/server.ts": [
                                        { find: "missing marker", replace: "" }
                                    ]
                                }
                            }
                        }
                    }
                },
                {
                    frontend: { id: "react", path: "front-end/react" },
                    backend: { id: "express", path: "back-end/express" }
                },
                { request: async () => ({ data: Buffer.from("export {};") }) }
            ),
            /must match exactly once/
        );
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
