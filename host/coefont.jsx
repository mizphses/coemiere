// ExtendScript for Premiere Pro
// Handles importing audio and placing it on the timeline at the playhead

function getPlayheadPosition() {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: "アクティブなシーケンスがありません" });
    var time = seq.getPlayerPosition();
    return JSON.stringify({
        ticks: time.ticks,
        seconds: time.seconds
    });
}

function importAndPlaceAudio(filePath, trackIndex) {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: "アクティブなシーケンスがありません" });

    trackIndex = parseInt(trackIndex, 10) || 0;

    // Import the file into the project
    var importOK = app.project.importFiles([filePath], true, app.project.rootItem, false);
    if (!importOK) {
        return JSON.stringify({ error: "ファイルのインポートに失敗しました: " + filePath });
    }

    // Find the imported item (most recently added)
    var rootItem = app.project.rootItem;
    var importedItem = null;
    for (var i = rootItem.children.numItems - 1; i >= 0; i--) {
        var child = rootItem.children[i];
        if (child.getMediaPath && child.getMediaPath() === filePath) {
            importedItem = child;
            break;
        }
    }

    if (!importedItem) {
        // Fallback: use the last item added
        importedItem = rootItem.children[rootItem.children.numItems - 1];
    }

    if (!importedItem) {
        return JSON.stringify({ error: "インポートされたアイテムが見つかりません" });
    }

    // Get current playhead position
    var playerPos = seq.getPlayerPosition();

    // Get audio track
    var audioTrackCount = seq.audioTracks.numTracks;
    if (trackIndex >= audioTrackCount) {
        trackIndex = audioTrackCount - 1;
    }
    if (trackIndex < 0) trackIndex = 0;

    var audioTrack = seq.audioTracks[trackIndex];

    // Insert clip at playhead position
    audioTrack.insertClip(importedItem, playerPos);

    return JSON.stringify({
        success: true,
        position: playerPos.seconds,
        track: trackIndex,
        file: filePath
    });
}

function getAudioTrackCount() {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: "アクティブなシーケンスがありません" });
    return JSON.stringify({ count: seq.audioTracks.numTracks });
}

function getSequenceInfo() {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: "アクティブなシーケンスがありません" });
    return JSON.stringify({
        name: seq.name,
        audioTracks: seq.audioTracks.numTracks,
        videoTracks: seq.videoTracks.numTracks,
        playhead: seq.getPlayerPosition().seconds
    });
}
