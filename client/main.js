/* global CSInterface */
(function () {
    "use strict";

    const cs = new CSInterface();
    const crypto = require("crypto");
    const https = require("https");
    const fs = require("fs");
    const path = require("path");
    const os = require("os");

    // --- DOM elements ---
    const $apiKey = document.getElementById("apiKey");
    const $apiSecret = document.getElementById("apiSecret");
    const $saveCredentials = document.getElementById("saveCredentials");
    const $coefontId = document.getElementById("coefontId");
    const $text = document.getElementById("text");
    const $speed = document.getElementById("speed");
    const $pitch = document.getElementById("pitch");
    const $volume = document.getElementById("volume");
    const $format = document.getElementById("format");
    const $trackIndex = document.getElementById("trackIndex");
    const $generate = document.getElementById("generate");
    const $status = document.getElementById("status");
    const $error = document.getElementById("error");
    const $seqInfo = document.getElementById("seqInfo");

    // --- Credential persistence ---
    const CRED_FILE = path.join(os.homedir(), ".coemiere_credentials.json");

    function loadCredentials() {
        try {
            if (fs.existsSync(CRED_FILE)) {
                const data = JSON.parse(fs.readFileSync(CRED_FILE, "utf-8"));
                $apiKey.value = data.apiKey || "";
                $apiSecret.value = data.apiSecret || "";
                $coefontId.value = data.coefontId || "";
            }
        } catch (e) {
            console.warn("Failed to load credentials:", e);
        }
    }

    function saveCredentials() {
        try {
            const data = JSON.stringify({
                apiKey: $apiKey.value.trim(),
                apiSecret: $apiSecret.value.trim(),
                coefontId: $coefontId.value.trim(),
            });
            fs.writeFileSync(CRED_FILE, data, "utf-8");
            showStatus("認証情報を保存しました");
        } catch (e) {
            showError("認証情報の保存に失敗: " + e.message);
        }
    }

    // --- UI helpers ---
    function showStatus(msg) {
        $status.textContent = msg;
        $status.classList.add("show");
        $error.classList.remove("show");
    }

    function showError(msg) {
        $error.textContent = msg;
        $error.classList.add("show");
        $status.classList.remove("show");
    }

    function setLoading(loading) {
        $generate.disabled = loading;
        $generate.textContent = loading
            ? "生成中..."
            : "音声を生成してタイムラインに配置";
    }

    // --- CoeFont API ---
    function callCoeFont(apiKey, apiSecret, body) {
        return new Promise(function (resolve, reject) {
            const date = String(Math.floor(Date.now() / 1000));
            const dataStr = JSON.stringify(body);
            const signature = crypto
                .createHmac("sha256", apiSecret)
                .update(date + dataStr)
                .digest("hex");

            const options = {
                hostname: "api.coefont.cloud",
                path: "/v2/text2speech",
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: apiKey,
                    "X-Coefont-Date": date,
                    "X-Coefont-Content": signature,
                },
            };

            const req = https.request(options, function (res) {
                // API returns 302 redirect to the audio file
                if (res.statusCode === 302 || res.statusCode === 301) {
                    const location = res.headers.location;
                    if (!location) {
                        return reject(new Error("リダイレクトURLが取得できません"));
                    }
                    // Fetch the actual audio from the redirect URL
                    downloadFile(location)
                        .then(resolve)
                        .catch(reject);
                    return;
                }

                // If 200, response body is the audio data directly
                if (res.statusCode === 200) {
                    const chunks = [];
                    res.on("data", function (chunk) {
                        chunks.push(chunk);
                    });
                    res.on("end", function () {
                        resolve(Buffer.concat(chunks));
                    });
                    return;
                }

                // Error
                let body = "";
                res.on("data", function (chunk) {
                    body += chunk;
                });
                res.on("end", function () {
                    try {
                        const err = JSON.parse(body);
                        reject(
                            new Error(
                                "API Error (" +
                                    res.statusCode +
                                    "): " +
                                    (err.message || body)
                            )
                        );
                    } catch (e) {
                        reject(
                            new Error(
                                "API Error (" + res.statusCode + "): " + body
                            )
                        );
                    }
                });
            });

            req.on("error", function (e) {
                reject(new Error("ネットワークエラー: " + e.message));
            });

            req.write(dataStr);
            req.end();
        });
    }

    function downloadFile(url) {
        return new Promise(function (resolve, reject) {
            const mod = url.startsWith("https") ? https : require("http");
            mod.get(url, function (res) {
                if (
                    res.statusCode === 301 ||
                    res.statusCode === 302 ||
                    res.statusCode === 307
                ) {
                    return downloadFile(res.headers.location)
                        .then(resolve)
                        .catch(reject);
                }
                const chunks = [];
                res.on("data", function (chunk) {
                    chunks.push(chunk);
                });
                res.on("end", function () {
                    resolve(Buffer.concat(chunks));
                });
                res.on("error", reject);
            }).on("error", reject);
        });
    }

    // --- ExtendScript bridge ---
    function evalJSX(script) {
        return new Promise(function (resolve, reject) {
            cs.evalScript(script, function (result) {
                if (
                    result === "EvalScript error." ||
                    result === "undefined"
                ) {
                    reject(new Error("ExtendScript error: " + result));
                } else {
                    try {
                        resolve(JSON.parse(result));
                    } catch (e) {
                        resolve(result);
                    }
                }
            });
        });
    }

    function importAndPlace(filePath, trackIndex) {
        // Escape backslashes for ExtendScript
        const escaped = filePath.replace(/\\/g, "\\\\");
        return evalJSX(
            'importAndPlaceAudio("' + escaped + '", ' + trackIndex + ")"
        );
    }

    // --- Sequence info ---
    function refreshSeqInfo() {
        evalJSX("getSequenceInfo()")
            .then(function (info) {
                if (info.error) {
                    $seqInfo.textContent = info.error;
                } else {
                    $seqInfo.textContent =
                        "シーケンス: " +
                        info.name +
                        " | オーディオトラック: " +
                        info.audioTracks +
                        " | 再生ヘッド: " +
                        Number(info.playhead).toFixed(2) +
                        "s";
                }
            })
            .catch(function () {
                $seqInfo.textContent = "シーケンス情報を取得できません";
            });
    }

    // --- Main flow ---
    async function generateAndPlace() {
        const apiKey = $apiKey.value.trim();
        const apiSecret = $apiSecret.value.trim();
        const coefontId = $coefontId.value.trim();
        const text = $text.value.trim();
        const trackIndex = parseInt($trackIndex.value, 10) || 0;

        if (!apiKey || !apiSecret) {
            showError("Access KeyとAccess Secretを入力してください");
            return;
        }
        if (!coefontId) {
            showError("CoeFont IDを入力してください");
            return;
        }
        if (!text) {
            showError("テキストを入力してください");
            return;
        }

        setLoading(true);
        showStatus("CoeFont APIで音声を生成中...");

        try {
            const body = {
                coefont: coefontId,
                text: text,
                speed: parseFloat($speed.value) || 1.0,
                pitch: parseInt($pitch.value, 10) || 0,
                volume: parseFloat($volume.value) || 1.0,
                format: $format.value,
            };

            const audioBuffer = await callCoeFont(apiKey, apiSecret, body);

            // Save to temp file
            const ext = $format.value === "mp3" ? ".mp3" : ".wav";
            const timestamp = Date.now();
            const tempDir = path.join(os.tmpdir(), "coemiere");
            if (!fs.existsSync(tempDir)) {
                fs.mkdirSync(tempDir, { recursive: true });
            }
            const tempFile = path.join(
                tempDir,
                "coefont_" + timestamp + ext
            );
            fs.writeFileSync(tempFile, audioBuffer);

            showStatus(
                "音声生成完了。タイムラインに配置中..."
            );

            // Import and place on timeline
            const result = await importAndPlace(tempFile, trackIndex);

            if (result.error) {
                showError(result.error);
            } else {
                showStatus(
                    "配置完了! トラック " +
                        result.track +
                        " @ " +
                        Number(result.position).toFixed(2) +
                        "s"
                );
            }

            refreshSeqInfo();
        } catch (e) {
            showError(e.message);
        } finally {
            setLoading(false);
        }
    }

    // --- Event listeners ---
    $saveCredentials.addEventListener("click", saveCredentials);
    $generate.addEventListener("click", generateAndPlace);

    // Init
    loadCredentials();
    refreshSeqInfo();
    setInterval(refreshSeqInfo, 5000);
})();
