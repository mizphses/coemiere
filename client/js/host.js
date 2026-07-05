/*
 * Bridge to the ExtendScript host (host/coefont.jsx).
 */
/* global CSInterface */
(function () {
    "use strict";

    var cs = new CSInterface();

    function escapeArg(value) {
        if (typeof value === "number" || typeof value === "boolean") {
            return String(value);
        }
        return '"' + String(value)
            .replace(/\\/g, "\\\\")
            .replace(/"/g, '\\"')
            .replace(/\n/g, "\\n")
            .replace(/\r/g, "\\r")
            // U+2028/2029 are line terminators in ES3 string literals
            .replace(/\u2028/g, "\\u2028")
            .replace(/\u2029/g, "\\u2029") + '"';
    }

    function call(fnName) {
        var args = Array.prototype.slice.call(arguments, 1).map(escapeArg);
        var script = fnName + "(" + args.join(", ") + ")";
        return new Promise(function (resolve, reject) {
            cs.evalScript(script, function (result) {
                if (result === "EvalScript error.") {
                    return reject(new Error(
                        "Premiere Pro側でエラーが発生しました (" + fnName + ")"));
                }
                try {
                    resolve(JSON.parse(result));
                } catch (e) {
                    resolve(result);
                }
            });
        });
    }

    window.CoeMiere = window.CoeMiere || {};
    window.CoeMiere.host = {
        getSequenceInfo: function () {
            return call("getSequenceInfo");
        },
        getProjectDir: function () {
            return call("getProjectDir");
        },
        importAndPlaceAudio: function (filePath, trackIndex, mode, movePlayhead) {
            return call("importAndPlaceAudio", filePath, trackIndex,
                mode || "overwrite", movePlayhead ? 1 : 0);
        },
        openExtensionUrl: function (url) {
            cs.openURLInDefaultBrowser(url);
        },
    };
})();
