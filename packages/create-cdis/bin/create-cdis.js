#!/usr/bin/env node

import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const commands = new Set(["create", "template", "help", "version"]);
const first = args[0];

// npm create cdis with no arguments should start the interactive generator.
// A command/help invocation is forwarded unchanged. Any other first argument
// is treated as the project name and routed to "cdis create".
const forwardedArgs = args.length === 0
    ? ["create"]
    : commands.has(first) || first === "--help" || first === "-h" || first === "--version" || first === "-v"
        ? args
        : ["create", ...args];

const child = spawn("cdis", forwardedArgs, {
    stdio: "inherit",
    shell: process.platform === "win32"
});

child.on("error", error => {
    console.error(`Unable to start the CDIS CLI: ${error.message}`);
    process.exitCode = 1;
});

child.on("exit", (code, signal) => {
    if (signal) {
        process.kill(process.pid, signal);
        return;
    }
    process.exitCode = code ?? 1;
});
