// Render (like most hosts) assigns the port to listen on via $PORT at
// runtime — shell parameter expansion for that ("${PORT:-3000}") is bash-only
// and breaks on Windows, so this reads it in Node instead, portable across
// both dev machines and Render's Linux runtime. Resolves the local `serve`
// binary directly (rather than relying on PATH). shell:true is required on
// Windows since node_modules/.bin/serve.cmd can't be spawned directly — but
// passed a single pre-built command string (not a separate args array), so
// there's nothing ambiguous for the shell to (mis)escape; `port` is coerced
// to a plain number first so nothing but digits ever reaches that string.
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const bin = path.join(__dirname, "node_modules", ".bin", process.platform === "win32" ? "serve.cmd" : "serve");
const port = Number(process.env.PORT) || 3000;

const child = spawn(`"${bin}" -s dist -l ${port}`, { stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code ?? 0));
