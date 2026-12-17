import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cliPath = fileURLToPath(new URL("../../bin/cdis.js", import.meta.url));

const supportedStacks = [
    { frontend: "react", backend: "express" },
    { frontend: "react", backend: "fastapi" },
    { frontend: "vue", backend: "express" },
    { frontend: "vue", backend: "fastapi" }
];

test("cdis create generates projects for all four supported frontend/backend combinations", {
    skip: process.env.CDIS_FULL_LIVE_TESTS !== "1",
    timeout: 900000
}, () => {
    for (const { frontend, backend } of supportedStacks) {
        const projectName = `generated-${frontend}-${backend}`;
        const workingDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-full-create-"));
        const projectDirectory = path.join(workingDirectory, projectName);

        try {
            const result = spawnSync(
                process.execPath,
                [
                    cliPath,
                    "create",
                    projectName,
                    "--frontend",
                    frontend,
                    "--backend",
                    backend,
                    "--auth",
                    "password-session"
                ],
                {
                    cwd: workingDirectory,
                    encoding: "utf8",
                    timeout: 240000,
                    maxBuffer: 10 * 1024 * 1024,
                    env: { ...process.env, CDIS_TEMPLATE_BRANCH: "feat/auth-provider-selection" }
                }
            );

            assert.equal(
                result.status,
                0,
                `CLI failed for ${frontend} + ${backend}:\n${result.stdout}\n${result.stderr}`
            );
            assert.match(
                result.stdout,
                new RegExp(`Project '${projectName}' created successfully`)
            );

            assert.equal(
                fs.existsSync(path.join(projectDirectory, `front-end/${frontend}/package.json`)),
                true,
                `selected frontend ${frontend} should be generated`
            );
            assert.equal(
                fs.existsSync(path.join(projectDirectory, `back-end/${backend}`)),
                true,
                `selected backend ${backend} should be generated`
            );

            const otherFrontend = frontend === "react" ? "vue" : "react";
            const otherBackend = backend === "express" ? "fastapi" : "express";
            assert.equal(
                fs.existsSync(path.join(projectDirectory, `front-end/${otherFrontend}`)),
                false,
                `unselected frontend ${otherFrontend} must not be generated`
            );
            assert.equal(
                fs.existsSync(path.join(projectDirectory, `back-end/${otherBackend}`)),
                false,
                `unselected backend ${otherBackend} must not be generated`
            );

            assert.equal(fs.existsSync(path.join(projectDirectory, "deployment/compose/compose.yaml")), true);
            assert.equal(fs.existsSync(path.join(projectDirectory, "docs/START-HERE.md")), true);
            assert.equal(fs.existsSync(path.join(projectDirectory, ".gitignore")), true);

            const generatedReadme = fs.readFileSync(path.join(projectDirectory, "README.md"), "utf8");
            assert.match(generatedReadme, new RegExp(`Frontend: \\*\\*${frontend}\\*\\*`));
            assert.match(generatedReadme, new RegExp(`Backend: \\*\\*${backend}\\*\\*`));

            assert.ok(generatedReadme.includes("- Authentication: **password-session**"));
            assert.ok(generatedReadme.includes("- Machine identity: **none selected**"));

            const frontendAuthDirectory = path.join(projectDirectory, `front-end/${frontend}/src/auth`);
            assert.equal(fs.existsSync(frontendAuthDirectory), true,
                `password-session frontend adapter should be generated for ${frontend}`);
            const backendAuthPath = backend === "express"
                ? path.join(projectDirectory, "back-end/express/src/routes/auth.routes.ts")
                : path.join(projectDirectory, "back-end/fastapi/app/routers/auth.py");
            assert.equal(fs.existsSync(backendAuthPath), true,
                `password-session backend adapter should be generated for ${backend}`);

            if (backend === "express") {
                const prismaSchema = fs.readFileSync(
                    path.join(projectDirectory, "back-end/express/prisma/schema.prisma"),
                    "utf8"
                );
                assert.equal(prismaSchema.includes("model MachineApiKey"), false,
                    "default Express generation must not retain the unselected machine-key ORM model");
                assert.equal(fs.existsSync(path.join(
                    projectDirectory,
                    "back-end/express/prisma/migrations/20261216090000_add_machine_api_keys"
                )), false);
            } else {
                const sqlalchemyModels = fs.readFileSync(
                    path.join(projectDirectory, "back-end/fastapi/app/models.py"),
                    "utf8"
                );
                assert.equal(sqlalchemyModels.includes("class MachineApiKey"), false,
                    "default FastAPI generation must not retain the unselected machine-key ORM model");
                assert.equal(fs.existsSync(path.join(
                    projectDirectory,
                    "back-end/fastapi/alembic/versions/0002_machine_api_keys.py"
                )), false);
            }

            const deployScript = path.join(projectDirectory, "deployment/scripts/deploy.sh");
            assert.equal(fs.existsSync(deployScript), true);
            // Windows does not expose Unix executable bits through fs.stat() reliably.
            // Keep this assertion on Unix-like platforms where the mode is meaningful.
            if (process.platform !== "win32") {
                assert.notEqual(
                    fs.statSync(deployScript).mode & 0o111,
                    0,
                    "generated deployment script should retain executable permissions"
                );
            }
        } finally {
            fs.rmSync(workingDirectory, { recursive: true, force: true });
        }
    }
});


test("generated Biome + Prettier projects retain lockfiles that install with npm 10", {
    skip: process.env.CDIS_FULL_LIVE_TESTS !== "1",
    timeout: 900000
}, () => {
    const projectName = "generated-biome-prettier";
    const workingDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-tooling-create-"));
    const projectDirectory = path.join(workingDirectory, projectName);

    try {
        const create = spawnSync(
            process.execPath,
            [
                cliPath,
                "create",
                projectName,
                "--frontend",
                "react",
                "--backend",
                "express",
                "--frontend-linter",
                "biome",
                "--backend-linter",
                "biome",
                "--prettier"
            ],
            {
                cwd: workingDirectory,
                encoding: "utf8",
                timeout: 360000,
                maxBuffer: 10 * 1024 * 1024
            }
        );

        assert.equal(create.status, 0, `CLI failed:\n${create.stdout}\n${create.stderr}`);

        const frontend = path.join(projectDirectory, "front-end/react");
        const backend = path.join(projectDirectory, "back-end/express");
        for (const directory of [frontend, backend]) {
            const packageJson = JSON.parse(fs.readFileSync(path.join(directory, "package.json"), "utf8"));
            const lockPath = path.join(directory, "package-lock.json");
            assert.equal(fs.existsSync(lockPath), true, `expected regenerated lockfile in ${directory}`);
            const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
            assert.equal(lock.lockfileVersion, 3);
            assert.ok(lock.packages[""].devDependencies["@biomejs/biome"]);
            assert.ok(lock.packages[""].devDependencies.prettier);
            assert.ok(packageJson.devDependencies["@biomejs/biome"]);
            assert.ok(packageJson.devDependencies.prettier);
        }

        // CI deliberately uses Node 22.13/npm 10.9 here: npm 10 must be able
        // to consume the lockfiles generated with npm 11 without legacy flags.
        const npmExecutable = process.platform === "win32" ? "npm.cmd" : "npm";
        for (const directory of [frontend, backend]) {
            const install = spawnSync(
                npmExecutable,
                ["ci", "--no-audit", "--no-fund"],
                {
                    cwd: directory,
                    encoding: "utf8",
                    timeout: 360000,
                    maxBuffer: 10 * 1024 * 1024,
                    windowsHide: true,
                    shell: process.platform === "win32"
                }
            );
            assert.equal(
                install.status,
                0,
                `npm ci failed in ${directory}:\n${install.stdout}\n${install.stderr}`
            );
        }
    } finally {
        fs.rmSync(workingDirectory, { recursive: true, force: true });
    }
});


test("cdis create refuses a machine identity provider that is still planned", {
    skip: process.env.CDIS_FULL_LIVE_TESTS !== "1",
    timeout: 240000
}, () => {
    const projectName = "generated-planned-machine-auth";
    const workingDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-machine-auth-"));
    const projectDirectory = path.join(workingDirectory, projectName);
    try {
        const result = spawnSync(
            process.execPath,
            [
                cliPath, "create", projectName,
                "--frontend", "react",
                "--backend", "express",
                "--auth", "password-session",
                "--machine-auth", "api-key"
            ],
            {
                cwd: workingDirectory,
                encoding: "utf8",
                timeout: 120000,
                maxBuffer: 10 * 1024 * 1024,
                env: { ...process.env, CDIS_TEMPLATE_BRANCH: "feat/auth-provider-selection" }
            }
        );
        assert.notEqual(result.status, 0);
        assert.match(result.stderr + result.stdout, /Machine identity strategy 'api-key' is not implemented yet/);
        assert.equal(fs.existsSync(projectDirectory), false);
    } finally {
        fs.rmSync(workingDirectory, { recursive: true, force: true });
    }
});
