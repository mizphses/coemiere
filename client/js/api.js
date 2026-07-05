/*
 * CoeFont API v2 client.
 * Auth: HMAC-SHA256 signature of (unix seconds + request body) with the
 * access secret, sent as X-Coefont-Content alongside X-Coefont-Date.
 */
(function () {
    "use strict";

    var crypto = require("crypto");
    var https = require("https");
    var http = require("http");

    var API_HOST = "api.coefont.cloud";
    var REQUEST_TIMEOUT_MS = 60000;
    var MAX_REDIRECTS = 5;

    function signedRequest(method, apiPath, apiKey, apiSecret, body) {
        return new Promise(function (resolve, reject) {
            var date = String(Math.floor(Date.now() / 1000));
            var dataStr = body ? JSON.stringify(body) : "";
            var signature = crypto
                .createHmac("sha256", apiSecret)
                .update(date + dataStr)
                .digest("hex");

            // Note: the signed message must match the sent body byte-for-byte;
            // for body-less requests only the date is signed.
            var headers = {
                "Content-Type": "application/json",
                Authorization: apiKey,
                "X-Coefont-Date": date,
                "X-Coefont-Content": signature,
            };
            if (dataStr) {
                headers["Content-Length"] = Buffer.byteLength(dataStr);
            }

            var req = https.request(
                { hostname: API_HOST, path: apiPath, method: method, headers: headers },
                function (res) {
                    resolve(res);
                }
            );
            req.setTimeout(REQUEST_TIMEOUT_MS, function () {
                req.destroy(new Error("APIリクエストがタイムアウトしました"));
            });
            req.on("error", function (e) {
                reject(new Error("ネットワークエラー: " + e.message));
            });
            if (dataStr) req.write(dataStr);
            req.end();
        });
    }

    function readBody(res) {
        return new Promise(function (resolve, reject) {
            var chunks = [];
            res.on("data", function (chunk) { chunks.push(chunk); });
            res.on("end", function () { resolve(Buffer.concat(chunks)); });
            res.on("error", reject);
        });
    }

    function apiError(statusCode, bodyBuffer) {
        var text = bodyBuffer.toString("utf-8");
        var message = text;
        try {
            var parsed = JSON.parse(text);
            message = parsed.message || parsed.error || text;
        } catch (e) { /* not JSON */ }
        var hint = "";
        if (statusCode === 401) {
            hint = " — Access Key / Secret、またはポイント残高を確認してください";
        } else if (statusCode === 403) {
            hint = " — このCoeFontへのアクセス権がありません";
        } else if (statusCode === 404) {
            hint = " — CoeFont IDが正しいか確認してください";
        } else if (statusCode === 429) {
            hint = " — レート制限中です。少し待ってから再試行してください";
        }
        return new Error("CoeFont APIエラー (" + statusCode + "): " + message + hint);
    }

    function download(url, redirectsLeft) {
        return new Promise(function (resolve, reject) {
            if (redirectsLeft <= 0) {
                return reject(new Error("リダイレクトが多すぎます"));
            }
            var mod = url.indexOf("https:") === 0 ? https : http;
            var req = mod.get(url, function (res) {
                if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                    res.resume();
                    return download(res.headers.location, redirectsLeft - 1)
                        .then(resolve, reject);
                }
                if (res.statusCode !== 200) {
                    return readBody(res).then(function (body) {
                        reject(apiError(res.statusCode, body));
                    }, reject);
                }
                readBody(res).then(resolve, reject);
            });
            req.setTimeout(REQUEST_TIMEOUT_MS, function () {
                req.destroy(new Error("音声ダウンロードがタイムアウトしました"));
            });
            req.on("error", function (e) {
                reject(new Error("ネットワークエラー: " + e.message));
            });
        });
    }

    // Generate speech. Resolves to a Buffer of audio data (wav/mp3).
    function text2speech(apiKey, apiSecret, params) {
        return signedRequest("POST", "/v2/text2speech", apiKey, apiSecret, params)
            .then(function (res) {
                if (res.statusCode >= 300 && res.statusCode < 400) {
                    var location = res.headers.location;
                    res.resume();
                    if (!location) {
                        throw new Error("音声URLが取得できませんでした");
                    }
                    return download(location, MAX_REDIRECTS);
                }
                if (res.statusCode === 200) {
                    return readBody(res);
                }
                return readBody(res).then(function (body) {
                    throw apiError(res.statusCode, body);
                });
            });
    }

    // List available CoeFonts. Resolves to [{coefont, name, description, ...}].
    function listCoefontsPro(apiKey, apiSecret) {
        return signedRequest("GET", "/v2/coefonts/pro", apiKey, apiSecret, null)
            .then(function (res) {
                return readBody(res).then(function (body) {
                    if (res.statusCode !== 200) {
                        throw apiError(res.statusCode, body);
                    }
                    return JSON.parse(body.toString("utf-8"));
                });
            });
    }

    window.CoeMiere = window.CoeMiere || {};
    window.CoeMiere.api = {
        text2speech: text2speech,
        listCoefontsPro: listCoefontsPro,
    };
})();
