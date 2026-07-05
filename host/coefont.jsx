// ExtendScript for Premiere Pro
// Handles importing generated audio and placing it on the timeline.

var COEMIERE_BIN_NAME = "CoeFont";

function _json(obj) {
    // Minimal JSON serializer (ExtendScript has no built-in JSON)
    if (typeof JSON !== "undefined" && JSON.stringify) {
        return JSON.stringify(obj);
    }
    var parts = [];
    for (var key in obj) {
        if (!obj.hasOwnProperty(key)) continue;
        var v = obj[key];
        var enc;
        if (typeof v === "number" || typeof v === "boolean") {
            enc = String(v);
        } else {
            enc = '"' + String(v)
                .replace(/\\/g, "\\\\")
                .replace(/"/g, '\\"')
                .replace(/\n/g, "\\n")
                .replace(/\r/g, "\\r") + '"';
        }
        parts.push('"' + key + '":' + enc);
    }
    return "{" + parts.join(",") + "}";
}

function _error(msg) {
    return _json({ error: msg });
}

function _normalizePath(p) {
    return String(p).replace(/\\/g, "/").toLowerCase();
}

// Find (or create) the bin that holds generated audio.
function _getCoeFontBin() {
    var root = app.project.rootItem;
    for (var i = 0; i < root.children.numItems; i++) {
        var child = root.children[i];
        // type 2 == BIN
        if (child.type === 2 && child.name === COEMIERE_BIN_NAME) {
            return child;
        }
    }
    return root.createBin(COEMIERE_BIN_NAME);
}

function _findItemByPath(bin, filePath) {
    var want = _normalizePath(filePath);
    for (var i = bin.children.numItems - 1; i >= 0; i--) {
        var child = bin.children[i];
        try {
            if (child.getMediaPath && _normalizePath(child.getMediaPath()) === want) {
                return child;
            }
        } catch (e) { /* some item types have no media path */ }
    }
    return null;
}

// Returns the directory of the saved project file ("" if unsaved).
function getProjectDir() {
    try {
        var projPath = app.project.path;
        if (!projPath) return _json({ dir: "" });
        var f = new File(projPath);
        return _json({ dir: f.parent.fsName });
    } catch (e) {
        return _json({ dir: "" });
    }
}

function getSequenceInfo() {
    var seq = app.project.activeSequence;
    if (!seq) return _error("アクティブなシーケンスがありません");
    return _json({
        name: seq.name,
        audioTracks: seq.audioTracks.numTracks,
        videoTracks: seq.videoTracks.numTracks,
        playhead: seq.getPlayerPosition().seconds
    });
}

// Import an audio file into the CoeFont bin and place it on the timeline
// at the playhead. mode: "overwrite" (default, does not ripple) | "insert".
// movePlayhead: 1 to advance the playhead to the end of the placed clip.
function importAndPlaceAudio(filePath, trackIndex, mode, movePlayhead) {
    var seq = app.project.activeSequence;
    if (!seq) return _error("アクティブなシーケンスがありません");

    var file = new File(filePath);
    if (!file.exists) return _error("音声ファイルが見つかりません: " + filePath);

    trackIndex = parseInt(trackIndex, 10);
    if (isNaN(trackIndex) || trackIndex < 0) trackIndex = 0;

    var trackCount = seq.audioTracks.numTracks;
    if (trackIndex >= trackCount) {
        return _error("オーディオトラック A" + (trackIndex + 1) +
            " がありません（トラック数: " + trackCount + "）");
    }
    var audioTrack = seq.audioTracks[trackIndex];
    if (audioTrack.isLocked && audioTrack.isLocked()) {
        return _error("トラック A" + (trackIndex + 1) + " はロックされています");
    }

    var bin = _getCoeFontBin();
    var countBefore = bin.children.numItems;
    // Note: the return value of importFiles is inconsistent across Premiere
    // versions, so success is judged by the bin contents instead.
    app.project.importFiles([filePath], true, bin, false);

    var importedItem = _findItemByPath(bin, filePath);
    if (!importedItem && bin.children.numItems > countBefore) {
        importedItem = bin.children[bin.children.numItems - 1];
    }
    if (!importedItem) {
        return _error("ファイルのインポートに失敗しました: " + filePath);
    }

    var playerPos = seq.getPlayerPosition();

    if (mode === "insert") {
        audioTrack.insertClip(importedItem, playerPos);
    } else {
        audioTrack.overwriteClip(importedItem, playerPos);
    }

    // Locate the placed clip to report (and optionally jump to) its end.
    var endTicks = null;
    var endSeconds = null;
    for (var c = audioTrack.clips.numItems - 1; c >= 0; c--) {
        var clip = audioTrack.clips[c];
        if (clip.start.ticks === playerPos.ticks) {
            endTicks = clip.end.ticks;
            endSeconds = clip.end.seconds;
            break;
        }
    }

    if (movePlayhead && Number(movePlayhead) === 1 && endTicks !== null) {
        seq.setPlayerPosition(endTicks);
    }

    return _json({
        success: true,
        position: playerPos.seconds,
        end: endSeconds !== null ? endSeconds : -1,
        track: trackIndex,
        file: filePath
    });
}
