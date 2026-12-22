# Windows frontend setup

The frontend uses the official `@rollup/wasm-node` package under the name `rollup`. This replaces Rollup's native Windows binary, which Application Control blocked on a development laptop. The npm override ensures Vite uses the same package. Keep `package.json` and `package-lock.json` together when committing dependency changes.

After pulling this fix, stop any running development server and run these commands in PowerShell from the project root:

```powershell
git pull
npm ci
npm run dev
```

`git pull` updates source files but does not update `node_modules`. `npm ci` replaces installed dependencies using the committed lockfile; it does not delete your `.env` files. If Windows reports a file is in use, close the running development server before retrying.

To check which Rollup package is installed:

```powershell
node -p "require('./node_modules/rollup/package.json').name"
```

The result must be `@rollup/wasm-node`. If it says `rollup`, the old native installation is still present or the dependency changes were not pulled successfully.

No Windows security settings need to be disabled. This change addresses the reported native Rollup file specifically; it cannot guarantee that a device policy will permit every other development dependency. Windows execution still needs verification on the affected laptop.

The WebAssembly package has the same Rollup interface and CLI. It is a development/build dependency, not a new frontend runtime requirement. Reference: https://github.com/rollup/rollup/blob/master/ARCHITECTURE.md
