/*
 * Credential & settings storage.
 *
 * Secrets (API key/secret) go to the OS credential store:
 *   - macOS:  Keychain (via the `security` CLI)
 *   - Windows: DPAPI-encrypted file (via PowerShell) in %APPDATA%\CoeMiere
 * If the OS store is unavailable, falls back to a 0600 plain file and
 * reports storage="file" so the UI can surface a warning.
 *
 * Non-secret settings (voice id, speed, ...) live in settings.json in the
 * per-user app data directory.
 */
(function () {
    "use strict";

    var fs = require("fs");
    var os = require("os");
    var path = require("path");
    var execFile = require("child_process").execFile;

    var SERVICE = "CoeMiere";
    var ACCOUNT = "coefont-api";
    var LEGACY_CRED_FILE = path.join(os.homedir(), ".coemiere_credentials.json");

    function appDataDir() {
        if (process.platform === "darwin") {
            return path.join(os.homedir(), "Library", "Application Support", "CoeMiere");
        }
        if (process.platform === "win32") {
            var appData = process.env.APPDATA ||
                path.join(os.homedir(), "AppData", "Roaming");
            return path.join(appData, "CoeMiere");
        }
        return path.join(os.homedir(), ".config", "coemiere");
    }

    function ensureAppDataDir() {
        var dir = appDataDir();
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        return dir;
    }

    function run(cmd, args, stdinData) {
        return new Promise(function (resolve, reject) {
            var child = execFile(cmd, args, { timeout: 15000 }, function (err, stdout, stderr) {
                if (err) {
                    err.stderr = stderr;
                    reject(err);
                } else {
                    resolve(stdout);
                }
            });
            if (stdinData !== undefined && child.stdin) {
                // Swallow EPIPE etc. — the execFile callback reports the real error
                child.stdin.on("error", function () {});
                try {
                    child.stdin.write(stdinData);
                    child.stdin.end();
                } catch (e) { /* reported via execFile callback */ }
            }
        });
    }

    // --- macOS Keychain backend ---

    // Known tradeoff: `security` only accepts the secret via argv (-w), so it
    // is briefly visible in `ps` output while the command runs.
    function keychainSave(json) {
        return run("/usr/bin/security", [
            "add-generic-password", "-U",
            "-s", SERVICE, "-a", ACCOUNT,
            "-l", "CoeMiere (CoeFont API)",
            "-w", json,
        ]).then(function () { return "keychain"; });
    }

    function keychainLoad() {
        return run("/usr/bin/security", [
            "find-generic-password", "-s", SERVICE, "-a", ACCOUNT, "-w",
        ]).then(function (stdout) {
            return stdout.replace(/\n+$/, "");
        });
    }

    function keychainDelete() {
        return run("/usr/bin/security", [
            "delete-generic-password", "-s", SERVICE, "-a", ACCOUNT,
        ]);
    }

    // --- Windows DPAPI backend ---

    var DPAPI_FILE = function () { return path.join(appDataDir(), "credentials.dat"); };

    // stdin/stdout go through raw UTF-8 streams to avoid corruption by the
    // console code page (CP932 on Japanese Windows).
    var PS_READ_STDIN =
        "$sr = New-Object IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8); " +
        "$raw = $sr.ReadToEnd(); ";

    var PS_WRITE =
        "$sw = New-Object IO.StreamWriter([Console]::OpenStandardOutput(), (New-Object Text.UTF8Encoding($false))); " +
        "$sw.Write($out); $sw.Flush(); ";

    var PS_PROTECT =
        "Add-Type -AssemblyName System.Security; " +
        PS_READ_STDIN +
        "$bytes = [Text.Encoding]::UTF8.GetBytes($raw); " +
        "$enc = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, 'CurrentUser'); " +
        "$out = [Convert]::ToBase64String($enc); " +
        PS_WRITE;

    var PS_UNPROTECT =
        "Add-Type -AssemblyName System.Security; " +
        PS_READ_STDIN +
        "$enc = [Convert]::FromBase64String($raw); " +
        "$bytes = [Security.Cryptography.ProtectedData]::Unprotect($enc, $null, 'CurrentUser'); " +
        "$out = [Text.Encoding]::UTF8.GetString($bytes); " +
        PS_WRITE;

    function powershell(script, stdinData) {
        return run("powershell.exe",
            ["-NoProfile", "-NonInteractive", "-Command", script],
            stdinData);
    }

    function dpapiSave(json) {
        return powershell(PS_PROTECT, json).then(function (b64) {
            ensureAppDataDir();
            fs.writeFileSync(DPAPI_FILE(), b64.trim(), "utf-8");
            return "dpapi";
        });
    }

    function dpapiLoad() {
        if (!fs.existsSync(DPAPI_FILE())) {
            return Promise.reject(new Error("not found"));
        }
        var b64 = fs.readFileSync(DPAPI_FILE(), "utf-8");
        return powershell(PS_UNPROTECT, b64);
    }

    function dpapiDelete() {
        return Promise.resolve().then(function () {
            if (fs.existsSync(DPAPI_FILE())) fs.unlinkSync(DPAPI_FILE());
        });
    }

    // --- Plain-file fallback ---

    var FALLBACK_FILE = function () { return path.join(appDataDir(), "credentials.json"); };

    function fileSave(json) {
        ensureAppDataDir();
        fs.writeFileSync(FALLBACK_FILE(), json, { encoding: "utf-8", mode: 384 /* 0600 */ });
        return Promise.resolve("file");
    }

    function fileLoad() {
        if (!fs.existsSync(FALLBACK_FILE())) {
            return Promise.reject(new Error("not found"));
        }
        return Promise.resolve(fs.readFileSync(FALLBACK_FILE(), "utf-8"));
    }

    function fileDelete() {
        return Promise.resolve().then(function () {
            if (fs.existsSync(FALLBACK_FILE())) fs.unlinkSync(FALLBACK_FILE());
        });
    }

    // --- Public API ---

    // Resolves to the storage backend used: "keychain" | "dpapi" | "file"
    function saveSecrets(apiKey, apiSecret) {
        var json = JSON.stringify({ apiKey: apiKey, apiSecret: apiSecret });
        var primary;
        if (process.platform === "darwin") {
            primary = keychainSave(json);
        } else if (process.platform === "win32") {
            primary = dpapiSave(json);
        } else {
            primary = Promise.reject(new Error("no os store"));
        }
        return primary.then(
            function (backend) {
                // OS store succeeded — make sure no stale fallback file remains
                // (best effort: a leftover file must not fail the save)
                return fileDelete()
                    .catch(function () {})
                    .then(function () { return backend; });
            },
            function () { return fileSave(json); }
        );
    }

    // Resolves to {apiKey, apiSecret, storage} or null if nothing stored.
    function loadSecrets() {
        var primary;
        var backend;
        if (process.platform === "darwin") {
            backend = "keychain";
            primary = keychainLoad();
        } else if (process.platform === "win32") {
            backend = "dpapi";
            primary = dpapiLoad();
        } else {
            primary = Promise.reject(new Error("no os store"));
        }
        return primary
            .then(function (json) {
                var data = JSON.parse(json);
                return { apiKey: data.apiKey || "", apiSecret: data.apiSecret || "", storage: backend };
            })
            .catch(function () {
                return fileLoad()
                    .then(function (json) {
                        var data = JSON.parse(json);
                        return { apiKey: data.apiKey || "", apiSecret: data.apiSecret || "", storage: "file" };
                    })
                    .catch(function () { return migrateLegacy(); });
            });
    }

    function clearSecrets() {
        var ops = [fileDelete()];
        if (process.platform === "darwin") {
            ops.push(keychainDelete().catch(function () {}));
        } else if (process.platform === "win32") {
            ops.push(dpapiDelete().catch(function () {}));
        }
        return Promise.all(ops);
    }

    // One-time migration from the old plaintext dotfile in $HOME.
    function migrateLegacy() {
        try {
            if (!fs.existsSync(LEGACY_CRED_FILE)) return Promise.resolve(null);
            var data = JSON.parse(fs.readFileSync(LEGACY_CRED_FILE, "utf-8"));
            if (!data.apiKey && !data.apiSecret) return Promise.resolve(null);
            return saveSecrets(data.apiKey || "", data.apiSecret || "").then(function (backend) {
                // Preserve the voice id in settings, then remove the old file
                if (data.coefontId) {
                    var settings = loadSettings();
                    if (!settings.coefontId) {
                        settings.coefontId = data.coefontId;
                        saveSettings(settings);
                    }
                }
                try { fs.unlinkSync(LEGACY_CRED_FILE); } catch (e) {}
                return {
                    apiKey: data.apiKey || "",
                    apiSecret: data.apiSecret || "",
                    storage: backend,
                    migrated: true,
                };
            });
        } catch (e) {
            return Promise.resolve(null);
        }
    }

    // --- Non-secret settings ---

    var SETTINGS_FILE = function () { return path.join(appDataDir(), "settings.json"); };

    function loadSettings() {
        try {
            if (fs.existsSync(SETTINGS_FILE())) {
                return JSON.parse(fs.readFileSync(SETTINGS_FILE(), "utf-8"));
            }
        } catch (e) { /* corrupted settings → defaults */ }
        return {};
    }

    function saveSettings(settings) {
        ensureAppDataDir();
        fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2), "utf-8");
    }

    window.CoeMiere = window.CoeMiere || {};
    window.CoeMiere.credentials = {
        saveSecrets: saveSecrets,
        loadSecrets: loadSecrets,
        clearSecrets: clearSecrets,
        loadSettings: loadSettings,
        saveSettings: saveSettings,
        appDataDir: appDataDir,
    };
})();
