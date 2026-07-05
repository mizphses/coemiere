/*
 * Panel UI logic. Wires the DOM to CoeMiere.credentials / .api / .host.
 */
(function () {
    "use strict";

    // If Node.js is disabled the earlier modules fail to load — surface the
    // cause instead of leaving a silently broken panel.
    var modules = window.CoeMiere || {};
    if (!modules.credentials || !modules.api || !modules.host ||
        typeof require !== "function") {
        var $err = document.getElementById("error");
        $err.textContent = "初期化に失敗しました。CEPのNode.jsが無効の可能性があります。" +
            "拡張を再インストールしてPremiere Proを再起動してください。";
        $err.classList.add("show");
        return;
    }

    var fs = require("fs");
    var os = require("os");
    var path = require("path");

    var credentials = modules.credentials;
    var api = modules.api;
    var host = modules.host;

    var API_KEYS_URL = "https://corporate.coefont.cloud/account/api";

    // --- DOM elements ---
    var $ = function (id) { return document.getElementById(id); };
    var $apiKey = $("apiKey");
    var $apiSecret = $("apiSecret");
    var $saveCredentials = $("saveCredentials");
    var $clearCredentials = $("clearCredentials");
    var $credBadge = $("credBadge");
    var $storageHint = $("storageHint");
    var $settingsSection = $("settingsSection");
    var $apiPageLink = $("apiPageLink");
    var $voiceDropdownBtn = $("voiceDropdownBtn");
    var $voiceDropdownLabel = $("voiceDropdownLabel");
    var $voiceDropdownList = $("voiceDropdownList");
    var $loadVoices = $("loadVoices");
    var $voiceNameRow = $("voiceNameRow");
    var $voiceName = $("voiceName");
    var $confirmVoiceName = $("confirmVoiceName");
    var $cancelVoiceName = $("cancelVoiceName");
    var $coefontId = $("coefontId");
    var $text = $("text");
    var $charCount = $("charCount");
    var $speed = $("speed");
    var $pitch = $("pitch");
    var $volume = $("volume");
    var $format = $("format");
    var $trackIndex = $("trackIndex");
    var $placeMode = $("placeMode");
    var $movePlayhead = $("movePlayhead");
    var $generate = $("generate");
    var $status = $("status");
    var $error = $("error");
    var $seqInfo = $("seqInfo");

    var hasCredentials = false;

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

    function clearMessages() {
        $status.classList.remove("show");
        $error.classList.remove("show");
    }

    function setLoading(loading) {
        $generate.disabled = loading;
        $generate.textContent = loading
            ? "生成中..."
            : "音声を生成してタイムラインに配置";
    }

    function storageLabel(storage) {
        if (storage === "keychain") return "macOSキーチェーンに保存されています";
        if (storage === "dpapi") return "Windows資格情報（DPAPI）で暗号化されています";
        if (storage === "file") return "注意: OSの資格情報ストアが使えないため、ファイルに保存されています";
        return "";
    }

    function updateCredentialUI(storage) {
        if (hasCredentials) {
            $credBadge.textContent = "設定済み";
            $credBadge.classList.add("ok");
            $storageHint.textContent = storageLabel(storage);
            $settingsSection.open = false;
        } else {
            $credBadge.textContent = "未設定";
            $credBadge.classList.remove("ok");
            $storageHint.textContent = "";
            $settingsSection.open = true;
        }
    }

    function updateCharCount() {
        var len = $text.value.length;
        $charCount.textContent = len > 0 ? len + " / 1000" : "";
    }

    // --- Settings persistence (non-secret) ---
    function restoreSettings() {
        var s = credentials.loadSettings();
        if (s.coefontId) $coefontId.value = s.coefontId;
        if (s.speed !== undefined) $speed.value = s.speed;
        if (s.pitch !== undefined) $pitch.value = s.pitch;
        if (s.volume !== undefined) $volume.value = s.volume;
        if (s.format) $format.value = s.format;
        if (s.placeMode) $placeMode.value = s.placeMode;
        if (s.movePlayhead !== undefined) $movePlayhead.checked = !!s.movePlayhead;
        if (s.trackIndex !== undefined) $trackIndex.dataset.restore = String(s.trackIndex);
        updateDropdownLabel();
    }

    function persistSettings() {
        var s = credentials.loadSettings();
        s.coefontId = $coefontId.value.trim();
        s.speed = parseFloat($speed.value) || 1.0;
        s.pitch = parseInt($pitch.value, 10) || 0;
        s.volume = parseFloat($volume.value) || 1.0;
        s.format = $format.value;
        s.placeMode = $placeMode.value;
        s.movePlayhead = $movePlayhead.checked;
        s.trackIndex = parseInt($trackIndex.value, 10) || 0;
        credentials.saveSettings(s);
    }

    // --- Credentials ---
    function initCredentials() {
        credentials.loadSecrets()
            .then(function (secrets) {
                if (secrets && secrets.apiKey) {
                    hasCredentials = true;
                    $apiKey.value = secrets.apiKey;
                    $apiSecret.value = secrets.apiSecret;
                    updateCredentialUI(secrets.storage);
                    if (secrets.migrated) {
                        showStatus("旧形式の認証情報を移行しました（" +
                            storageLabel(secrets.storage) + "）");
                    }
                } else {
                    updateCredentialUI(null);
                }
            })
            .catch(function () {
                updateCredentialUI(null);
            });
    }

    function onSaveCredentials() {
        var key = $apiKey.value.trim();
        var secret = $apiSecret.value.trim();
        if (!key || !secret) {
            showError("Access KeyとAccess Secretを入力してください");
            return;
        }
        credentials.saveSecrets(key, secret)
            .then(function (backend) {
                hasCredentials = true;
                updateCredentialUI(backend);
                showStatus("認証情報を保存しました");
            })
            .catch(function (e) {
                showError("認証情報の保存に失敗: " + e.message);
            });
    }

    function onClearCredentials() {
        credentials.clearSecrets()
            .then(function () {
                hasCredentials = false;
                $apiKey.value = "";
                $apiSecret.value = "";
                updateCredentialUI(null);
                showStatus("認証情報を削除しました");
            })
            .catch(function (e) {
                showError("認証情報の削除に失敗: " + e.message);
            });
    }

    // --- Voice sets ---
    // A "voice set" is {coefont, name, source, speed, pitch, volume, format,
    // lastUsed}. Every successful generation records the voice and the
    // parameters used, and recalling a set restores both. API fetches merge
    // in name-only entries. source: "api" | "manual" ("manual" also marks
    // renamed entries, which API refreshes won't touch).
    //
    // The picker is a custom dropdown because native <select> popups don't
    // open reliably inside CEP panels on macOS.
    function getVoices() {
        return credentials.loadSettings().voices || [];
    }

    function currentSpeechParams() {
        return {
            speed: Math.min(10, Math.max(0.1, parseFloat($speed.value) || 1.0)),
            pitch: Math.min(3000, Math.max(-3000, parseInt($pitch.value, 10) || 0)),
            volume: Math.min(2, Math.max(0.2, parseFloat($volume.value) || 1.0)),
            format: $format.value,
        };
    }

    function saveVoices(voices) {
        var s = credentials.loadSettings();
        s.voices = voices;
        credentials.saveSettings(s);
    }

    function findVoice(voices, coefontId) {
        for (var i = 0; i < voices.length; i++) {
            if (voices[i].coefont === coefontId) return voices[i];
        }
        return null;
    }

    function placeholderName(coefontId) {
        return "ボイス " + coefontId.slice(0, 8);
    }

    // A set counts as the user's own once it has saved settings (used or
    // explicitly created/renamed); API-fetched name-only entries are not.
    function isOwnSet(v) {
        return v.source === "manual" || v.lastUsed !== undefined;
    }

    function byName(a, b) {
        return String(a.name).localeCompare(String(b.name), "ja");
    }

    // Returns {own: [...], api: [...]} — own sets by recency, API list by name
    function groupedVoices() {
        var own = [];
        var apiList = [];
        getVoices().forEach(function (v) {
            (isOwnSet(v) ? own : apiList).push(v);
        });
        own.sort(function (a, b) {
            var au = a.lastUsed || 0;
            var bu = b.lastUsed || 0;
            if (au !== bu) return bu - au;
            return byName(a, b);
        });
        apiList.sort(byName);
        return { own: own, api: apiList };
    }

    function updateDropdownLabel() {
        var v = findVoice(getVoices(), $coefontId.value.trim());
        $voiceDropdownLabel.textContent = v ? v.name : "音声セットを選択...";
    }

    function openDropdown() {
        renderVoiceList();
        $voiceDropdownList.hidden = false;
    }

    function closeDropdown() {
        $voiceDropdownList.hidden = true;
    }

    function toggleDropdown() {
        if ($voiceDropdownList.hidden) openDropdown();
        else closeDropdown();
    }

    function makeItem(className, name, title) {
        var item = document.createElement("div");
        item.className = "dropdown-item" + (className ? " " + className : "");
        var label = document.createElement("span");
        label.className = "item-name";
        label.textContent = name;
        if (title) item.title = title;
        item.appendChild(label);
        return item;
    }

    function makeAction(text, title, handler) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "item-action";
        btn.textContent = text;
        btn.title = title;
        btn.addEventListener("click", function (e) {
            e.stopPropagation();
            handler();
        });
        return btn;
    }

    function makeGroupHeader(text) {
        var header = document.createElement("div");
        header.className = "dropdown-group-header";
        header.textContent = text;
        return header;
    }

    function appendVoiceItems(voices, itemClass) {
        var currentId = $coefontId.value.trim();
        voices.forEach(function (v) {
            var cls = itemClass +
                (v.coefont === currentId ? " selected" : "");
            var item = makeItem(cls, v.name, v.coefont);
            item.appendChild(makeAction("✎", "名前を変更", function () {
                openRenameRow(v.coefont);
            }));
            item.appendChild(makeAction("−", "音声セットを削除", function () {
                removeVoiceSet(v.coefont);
            }));
            item.addEventListener("click", function () {
                applyVoiceSet(v.coefont);
            });
            $voiceDropdownList.appendChild(item);
        });
    }

    function renderVoiceList() {
        while ($voiceDropdownList.firstChild) {
            $voiceDropdownList.removeChild($voiceDropdownList.firstChild);
        }

        // Explicit creation: save the current voice + parameters as a set
        var createItem = makeItem("create-item",
            "＋ 現在のボイスと設定をセットとして保存");
        createItem.addEventListener("click", onCreateVoiceSet);
        $voiceDropdownList.appendChild(createItem);

        var groups = groupedVoices();
        if (groups.own.length === 0 && groups.api.length === 0) {
            $voiceDropdownList.appendChild(makeItem("empty-item",
                "（保存された音声セットはありません）"));
            return;
        }

        if (groups.own.length > 0) {
            $voiceDropdownList.appendChild(makeGroupHeader("自分の音声セット"));
            appendVoiceItems(groups.own, "own-item");
        }
        if (groups.api.length > 0) {
            $voiceDropdownList.appendChild(makeGroupHeader("CoeFontボイス一覧"));
            appendVoiceItems(groups.api, "");
        }
    }

    function applyVoiceSet(coefontId) {
        var v = findVoice(getVoices(), coefontId);
        closeDropdown();
        if (!v) return;
        $coefontId.value = v.coefont;
        var restored = v.lastUsed !== undefined;
        if (v.speed !== undefined) $speed.value = v.speed;
        if (v.pitch !== undefined) $pitch.value = v.pitch;
        if (v.volume !== undefined) $volume.value = v.volume;
        if (v.format) $format.value = v.format;
        updateDropdownLabel();
        showStatus("「" + v.name + "」を呼び出しました" +
            (restored ? "（前回使用時の設定を復元）" : ""));
    }

    function onCreateVoiceSet() {
        closeDropdown();
        var id = $coefontId.value.trim();
        if (!id) {
            showError("先にCoeFont IDを入力してください");
            return;
        }
        var voices = getVoices();
        var entry = findVoice(voices, id);
        if (!entry) {
            entry = {
                coefont: id,
                name: placeholderName(id),
                source: "manual",
            };
            voices.push(entry);
        }
        var params = currentSpeechParams();
        entry.speed = params.speed;
        entry.pitch = params.pitch;
        entry.volume = params.volume;
        entry.format = params.format;
        entry.lastUsed = Date.now();
        saveVoices(voices);
        updateDropdownLabel();
        openRenameRow(id);
        showStatus("音声セットを保存しました。名前を付けてください");
    }

    function removeVoiceSet(coefontId) {
        hideVoiceNameRow();
        var voices = getVoices();
        var removed = findVoice(voices, coefontId);
        saveVoices(voices.filter(function (v) { return v.coefont !== coefontId; }));
        renderVoiceList();
        updateDropdownLabel();
        showStatus("「" + (removed ? removed.name : coefontId) +
            "」を削除しました");
    }

    // Add or refresh an entry. Manual entries (incl. renamed ones) keep
    // their name unless the caller itself is manual.
    function upsertVoice(voices, coefont, name, source) {
        var existing = findVoice(voices, coefont);
        if (!existing) {
            voices.push({ coefont: coefont, name: name, source: source });
            return true;
        }
        if (source === "manual") {
            existing.name = name;
            existing.source = "manual";
        } else if (existing.source !== "manual") {
            existing.name = name;
            existing.source = "api";
        }
        return false;
    }

    // Record a successful generation: the voice and the parameters used.
    // Returns true if the voice was new to the history.
    function recordUsage(coefontId, params) {
        var voices = getVoices();
        var entry = findVoice(voices, coefontId);
        var isNew = !entry;
        if (!entry) {
            entry = {
                coefont: coefontId,
                name: placeholderName(coefontId),
                source: "manual",
            };
            voices.push(entry);
        }
        entry.speed = params.speed;
        entry.pitch = params.pitch;
        entry.volume = params.volume;
        entry.format = params.format;
        entry.lastUsed = Date.now();
        saveVoices(voices);
        updateDropdownLabel();
        return isNew;
    }

    function onLoadVoices() {
        if (!hasCredentials) {
            $settingsSection.open = true;
            showError("先にAPI設定からAccess Key / Secretを保存してください");
            return;
        }
        $loadVoices.disabled = true;
        showStatus("ボイス一覧を取得中...");
        credentials.loadSecrets()
            .then(function (secrets) {
                return api.listCoefontsPro(secrets.apiKey, secrets.apiSecret);
            })
            .then(function (fetched) {
                var voices = getVoices();
                var added = 0;
                fetched.forEach(function (v) {
                    if (upsertVoice(voices, v.coefont, v.name, "api")) added++;
                });
                saveVoices(voices);
                updateDropdownLabel();
                showStatus("ボイス一覧を音声セットに追加しました（新規 " + added +
                    "件 / 全" + voices.length + "件）");
            })
            .catch(function (e) {
                showError(e.message);
            })
            .then(function () {
                $loadVoices.disabled = false;
            });
    }

    // --- Rename row ---
    var renameTargetIdValue = null;

    function hideVoiceNameRow() {
        $voiceNameRow.hidden = true;
        renameTargetIdValue = null;
    }

    function openRenameRow(coefontId) {
        closeDropdown();
        var existing = findVoice(getVoices(), coefontId);
        if (!existing) return;
        renameTargetIdValue = coefontId;
        $voiceName.value = existing.name;
        $voiceNameRow.hidden = false;
        $voiceName.focus();
        $voiceName.select();
    }

    function onConfirmVoiceName() {
        var id = renameTargetIdValue;
        var name = $voiceName.value.trim();
        if (!id) return;
        if (!name) {
            showError("音声セットの名前を入力してください");
            return;
        }
        var voices = getVoices();
        upsertVoice(voices, id, name, "manual");
        saveVoices(voices);
        hideVoiceNameRow();
        updateDropdownLabel();
        showStatus("音声セット「" + name + "」を保存しました");
    }

    // --- Sequence info & track list ---
    function refreshSeqInfo() {
        host.getSequenceInfo()
            .then(function (info) {
                if (info.error) {
                    $seqInfo.textContent = info.error;
                    return;
                }
                $seqInfo.textContent =
                    "シーケンス: " + info.name +
                    " | 再生ヘッド: " + Number(info.playhead).toFixed(2) + "s";
                syncTrackOptions(info.audioTracks);
            })
            .catch(function () {
                $seqInfo.textContent = "シーケンス情報を取得できません";
            });
    }

    function syncTrackOptions(count) {
        if ($trackIndex.options.length === count) return;
        var selected = $trackIndex.value !== ""
            ? parseInt($trackIndex.value, 10)
            : parseInt($trackIndex.dataset.restore || "0", 10);
        while ($trackIndex.firstChild) {
            $trackIndex.removeChild($trackIndex.firstChild);
        }
        for (var i = 0; i < count; i++) {
            var opt = document.createElement("option");
            opt.value = String(i);
            opt.textContent = "A" + (i + 1);
            $trackIndex.appendChild(opt);
        }
        if (selected >= 0 && selected < count) {
            $trackIndex.value = String(selected);
        }
    }

    // --- Audio file destination ---
    // Prefer a "CoeFont Audio" folder next to the project file so media
    // survives OS temp cleanup; fall back to Documents for unsaved projects.
    function resolveAudioDir() {
        return host.getProjectDir()
            .then(function (result) {
                if (result && result.dir) {
                    return path.join(result.dir, "CoeFont Audio");
                }
                return path.join(os.homedir(), "Documents", "CoeMiere");
            })
            .catch(function () {
                return path.join(os.homedir(), "Documents", "CoeMiere");
            });
    }

    function buildFileName(text, ext) {
        var now = new Date();
        function pad(n) { return (n < 10 ? "0" : "") + n; }
        var stamp = now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) +
            "_" + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds());
        // Short readable slug from the text so clips are identifiable in the bin
        var slug = text.slice(0, 16)
            .replace(/[\\/:*?"<>|\s]+/g, "_")
            .replace(/_+$/, "");
        return "coefont_" + stamp + (slug ? "_" + slug : "") + ext;
    }

    // --- Main flow ---
    function generateAndPlace() {
        var coefontId = $coefontId.value.trim();
        var text = $text.value.trim();

        clearMessages();
        if (!hasCredentials) {
            $settingsSection.open = true;
            showError("先にAPI設定からAccess Key / Secretを保存してください");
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

        var params = {
            coefont: coefontId,
            text: text,
            speed: Math.min(10, Math.max(0.1, parseFloat($speed.value) || 1.0)),
            pitch: Math.min(3000, Math.max(-3000, parseInt($pitch.value, 10) || 0)),
            volume: Math.min(2, Math.max(0.2, parseFloat($volume.value) || 1.0)),
            format: $format.value,
        };

        setLoading(true);
        showStatus("CoeFont APIで音声を生成中...");
        persistSettings();

        var audioFile;
        credentials.loadSecrets()
            .then(function (secrets) {
                return api.text2speech(secrets.apiKey, secrets.apiSecret, params);
            })
            .then(function (audioBuffer) {
                return resolveAudioDir().then(function (dir) {
                    if (!fs.existsSync(dir)) {
                        fs.mkdirSync(dir, { recursive: true });
                    }
                    var ext = params.format === "mp3" ? ".mp3" : ".wav";
                    audioFile = path.join(dir, buildFileName(text, ext));
                    fs.writeFileSync(audioFile, audioBuffer);
                });
            })
            .then(function () {
                showStatus("音声生成完了。タイムラインに配置中...");
                return host.importAndPlaceAudio(
                    audioFile,
                    parseInt($trackIndex.value, 10) || 0,
                    $placeMode.value,
                    $movePlayhead.checked
                );
            })
            .then(function (result) {
                if (result.error) {
                    showError(result.error);
                } else {
                    // Record the voice + parameters in the usage history
                    var isNewVoice = recordUsage(coefontId, params);
                    showStatus("配置完了! A" + (result.track + 1) +
                        " @ " + Number(result.position).toFixed(2) + "s" +
                        (isNewVoice ? "（ボイスを履歴に追加。✎で名前を変更できます）" : ""));
                }
                refreshSeqInfo();
            })
            .catch(function (e) {
                showError(e.message);
            })
            .then(function () {
                setLoading(false);
            });
    }

    // --- Event listeners ---
    $saveCredentials.addEventListener("click", onSaveCredentials);
    $clearCredentials.addEventListener("click", onClearCredentials);
    $generate.addEventListener("click", generateAndPlace);
    $loadVoices.addEventListener("click", onLoadVoices);
    $voiceDropdownBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleDropdown();
    });
    $voiceDropdownList.addEventListener("click", function (e) {
        e.stopPropagation();
    });
    document.addEventListener("click", closeDropdown);
    document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") closeDropdown();
    });
    $coefontId.addEventListener("input", updateDropdownLabel);
    $confirmVoiceName.addEventListener("click", onConfirmVoiceName);
    $cancelVoiceName.addEventListener("click", hideVoiceNameRow);
    $voiceName.addEventListener("keydown", function (e) {
        if (e.key === "Enter") onConfirmVoiceName();
        if (e.key === "Escape") hideVoiceNameRow();
    });
    $text.addEventListener("input", updateCharCount);
    $apiPageLink.addEventListener("click", function (e) {
        e.preventDefault();
        host.openExtensionUrl(API_KEYS_URL);
    });

    // --- Init ---
    restoreSettings();
    initCredentials();
    updateCharCount();
    refreshSeqInfo();
    setInterval(refreshSeqInfo, 5000);
})();
