var dzgm = (function () {
    "use strict";

    var ADDIN_ID = "dzgmV1RoustamTest2026";
    var AUTO_SYNC_INTERVAL = 2 * 60 * 1000; // 2 minutes
    var api, state;
    var zones = [], groups = [], devices = [];
    var rules = [];
    var autoSyncTimer = null;
    var autoSyncCountdown = null;

    function showToast(msg, type) {
        var existing = document.getElementById("dzgmToast");
        if (existing) existing.remove();
        var toast = document.createElement("div");
        toast.id = "dzgmToast";
        toast.className = "dzgm-toast dzgm-toast-" + (type || "info");
        toast.textContent = msg;
        var container = document.getElementById("dynamicZoneGroupManager");
        container.insertBefore(toast, container.firstChild);
        setTimeout(function () { toast.classList.add("dzgm-toast-show"); }, 10);
        setTimeout(function () {
            toast.classList.remove("dzgm-toast-show");
            setTimeout(function () { toast.remove(); }, 300);
        }, 3500);
    }

    function simpleLog(msg, type) {
        type = type || "info";
        var el = document.getElementById("simpleLog");
        var entry = document.createElement("div");
        entry.className = "dzgm-simple-entry dzgm-simple-" + type;
        entry.innerHTML = msg;
        el.appendChild(entry);
        el.scrollTop = el.scrollHeight;
    }

    function clearSimpleLog() {
        document.getElementById("simpleLog").innerHTML = "";
    }

    function log(msg, level) {
        level = level || "info";
        var el = document.getElementById("activityLog");
        var now = new Date().toLocaleTimeString();
        var entry = document.createElement("div");
        entry.className = "dzgm-log-entry";
        entry.innerHTML = '<span class="dzgm-log-time">[' + now + ']</span> <span class="dzgm-log-' + level + '">' + msg + '</span>';
        el.appendChild(entry);
        el.scrollTop = el.scrollHeight;
    }

    function clearLog() {
        document.getElementById("activityLog").innerHTML = "";
    }

    function findName(list, id) {
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) return list[i].name;
        }
        return id;
    }

    function loadData(callback) {
        api.multiCall([
            ["Get", { typeName: "Zone" }],
            ["Get", { typeName: "Group" }],
            ["Get", { typeName: "Device" }]
        ], function (results) {
            zones = results[0] || [];
            groups = results[1] || [];
            devices = results[2] || [];
            zones.sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
            groups.sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
            devices.sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
            if (callback) callback();
        }, function (err) {
            log("Error loading data: " + err.message, "error");
        });
    }

    function loadConfig(callback) {
        try {
            var saved = localStorage.getItem("dzgm_config_" + ADDIN_ID);
            if (saved) {
                var data = JSON.parse(saved);
                rules = data.rules || [];
                log("Loaded " + rules.length + " rule(s) from saved config.", "info");
            } else {
                rules = [];
            }
        } catch (e) {
            log("Error loading config: " + e.message, "error");
            rules = [];
        }
        if (callback) callback();
    }

    function buildDropdown(list, selectedId, nameField) {
        nameField = nameField || "name";
        var html = '<option value="">-- Select --</option>';
        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            var name = item[nameField] || item.id;
            if (!name || name === "**Null**") continue;
            var sel = (item.id === selectedId) ? ' selected' : '';
            html += '<option value="' + item.id + '"' + sel + '>' + name + '</option>';
        }
        return html;
    }

    function renderRules() {
        var container = document.getElementById("rulesContainer");

        if (rules.length === 0) {
            container.innerHTML = '<div class="dzgm-empty"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#ccc" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><p>No routing rules configured yet.</p><p class="dzgm-empty-hint">Click <strong>"+ Add Rule"</strong> above to set up your first zone-to-group mapping.</p></div>';
            return;
        }

        var html = '';
        for (var i = 0; i < rules.length; i++) {
            var r = rules[i];
            var devName = r.deviceId ? findName(devices, r.deviceId) : 'Unselected';
            html += '<div class="dzgm-rule-card">';
            html += '<div class="dzgm-rule-card-header">';
            html += '<span class="dzgm-rule-card-title">Rule ' + (i + 1) + '</span>';
            html += '<button class="dzgm-btn dzgm-btn-danger" onclick="dzgm.removeRule(' + i + ')">Remove</button>';
            html += '</div>';
            html += '<div class="dzgm-rule-device"><div class="dzgm-field"><label>Device / Asset</label>';
            html += '<select onchange="dzgm.updateRule(' + i + ',\'deviceId\',this.value)">' + buildDropdown(devices, r.deviceId) + '</select></div></div>';
            html += '<div class="dzgm-rule-zones">';
            html += '<div class="dzgm-zone-card dzgm-zone-card-home">';
            html += '<div class="dzgm-zone-card-label"><span class="dzgm-zone-dot"></span> Home Base</div>';
            html += '<div class="dzgm-field"><label>Zone</label><select onchange="dzgm.updateRule(' + i + ',\'homeZoneId\',this.value)">' + buildDropdown(zones, r.homeZoneId) + '</select></div>';
            html += '<div class="dzgm-field"><label>Reporting Group</label><select onchange="dzgm.updateRule(' + i + ',\'homeGroupId\',this.value)">' + buildDropdown(groups, r.homeGroupId) + '</select></div>';
            html += '</div>';
            html += '<div class="dzgm-rule-arrow"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg><span>swaps</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></div>';
            html += '<div class="dzgm-zone-card dzgm-zone-card-away">';
            html += '<div class="dzgm-zone-card-label"><span class="dzgm-zone-dot"></span> Away Region</div>';
            html += '<div class="dzgm-field"><label>Zone</label><select onchange="dzgm.updateRule(' + i + ',\'awayZoneId\',this.value)">' + buildDropdown(zones, r.awayZoneId) + '</select></div>';
            html += '<div class="dzgm-field"><label>Reporting Group</label><select onchange="dzgm.updateRule(' + i + ',\'awayGroupId\',this.value)">' + buildDropdown(groups, r.awayGroupId) + '</select></div>';
            html += '</div>';
            html += '</div></div>';
        }
        container.innerHTML = html;
    }

    function renderStatus() {
        var container = document.getElementById("statusContainer");
        if (rules.length === 0) {
            container.innerHTML = '<div class="dzgm-empty">Configure rules above to see device status.</div>';
            return;
        }

        var html = '<table class="dzgm-status-table"><thead><tr>';
        html += '<th>Device</th><th>Current Group(s)</th><th>Home Zone</th><th>Away Zone</th><th>Status</th>';
        html += '</tr></thead><tbody>';

        for (var i = 0; i < rules.length; i++) {
            var r = rules[i];
            if (!r.deviceId) continue;
            var dev = null;
            for (var d = 0; d < devices.length; d++) {
                if (devices[d].id === r.deviceId) { dev = devices[d]; break; }
            }
            if (!dev) continue;

            var groupNames = [];
            if (dev.groups) {
                for (var g = 0; g < dev.groups.length; g++) {
                    groupNames.push(findName(groups, dev.groups[g].id));
                }
            }

            var isInHomeGroup = false, isInAwayGroup = false;
            if (dev.groups) {
                for (var g2 = 0; g2 < dev.groups.length; g2++) {
                    if (dev.groups[g2].id === r.homeGroupId) isInHomeGroup = true;
                    if (dev.groups[g2].id === r.awayGroupId) isInAwayGroup = true;
                }
            }

            var statusBadge;
            if (isInHomeGroup && !isInAwayGroup) {
                statusBadge = '<span class="dzgm-badge-home">Home</span>';
            } else if (isInAwayGroup && !isInHomeGroup) {
                statusBadge = '<span class="dzgm-badge-away">Away</span>';
            } else {
                statusBadge = '<span class="dzgm-badge-unknown">Unknown</span>';
            }

            html += '<tr>';
            html += '<td><strong>' + dev.name + '</strong></td>';
            html += '<td>' + groupNames.join(", ") + '</td>';
            html += '<td>' + findName(zones, r.homeZoneId) + '</td>';
            html += '<td>' + findName(zones, r.awayZoneId) + '</td>';
            html += '<td>' + statusBadge + '</td>';
            html += '</tr>';
        }

        html += '</tbody></table>';
        container.innerHTML = html;
    }

    return {
        initialize: function (freshApi, freshState, callback) {
            api = freshApi;
            state = freshState;
            callback();
        },

        focus: function (freshApi, freshState) {
            api = freshApi;
            state = freshState;
            loadData(function () {
                loadConfig(function () {
                    renderRules();
                    renderStatus();
                    log("Add-in loaded. " + devices.length + " devices, " + zones.length + " zones, " + groups.length + " groups available.", "info");
                    if (rules.length > 0) {
                        log(rules.length + " rule(s) loaded from saved configuration.", "info");
                    }
                });
            });
        },

        blur: function () {
            if (autoSyncTimer) {
                clearInterval(autoSyncTimer);
                autoSyncTimer = null;
            }
            if (autoSyncCountdown) {
                clearInterval(autoSyncCountdown);
                autoSyncCountdown = null;
            }
        },

        toggleAutoSync: function () {
            var btn = document.getElementById("btnAutoSync");
            if (autoSyncTimer) {
                clearInterval(autoSyncTimer);
                autoSyncTimer = null;
                if (autoSyncCountdown) {
                    clearInterval(autoSyncCountdown);
                    autoSyncCountdown = null;
                }
                btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Auto-Sync: Off';
                btn.classList.remove("dzgm-btn-autosync-on");
                btn.classList.add("dzgm-btn-outline");
                log("Auto-sync disabled.", "info");
                simpleLog("Auto-sync turned <strong>off</strong>.", "info");
            } else {
                log("Auto-sync enabled — syncing every 2 minutes.", "info");
                simpleLog("Auto-sync turned <strong>on</strong>. Will check automatically every 2 minutes.", "success");
                loadData(function () { dzgm.checkAndSync(); });
                var secondsLeft = AUTO_SYNC_INTERVAL / 1000;
                autoSyncCountdown = setInterval(function () {
                    secondsLeft--;
                    if (secondsLeft > 0) {
                        btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Next sync: ' + Math.floor(secondsLeft / 60) + ':' + ('0' + (secondsLeft % 60)).slice(-2);
                    }
                }, 1000);
                autoSyncTimer = setInterval(function () {
                    secondsLeft = AUTO_SYNC_INTERVAL / 1000;
                    loadData(function () { dzgm.checkAndSync(); });
                }, AUTO_SYNC_INTERVAL);
                btn.classList.remove("dzgm-btn-outline");
                btn.classList.add("dzgm-btn-autosync-on");
            }
        },

        setLogView: function (view) {
            var simple = document.getElementById("simpleLog");
            var advanced = document.getElementById("activityLog");
            var btnS = document.getElementById("btnSimpleView");
            var btnA = document.getElementById("btnAdvancedView");
            if (view === "advanced") {
                simple.style.display = "none";
                advanced.style.display = "block";
                btnS.classList.remove("dzgm-toggle-active");
                btnA.classList.add("dzgm-toggle-active");
            } else {
                simple.style.display = "block";
                advanced.style.display = "none";
                btnS.classList.add("dzgm-toggle-active");
                btnA.classList.remove("dzgm-toggle-active");
            }
        },

        addRule: function () {
            rules.push({
                deviceId: "",
                homeZoneId: "",
                homeGroupId: "",
                awayZoneId: "",
                awayGroupId: ""
            });
            renderRules();
        },

        removeRule: function (index) {
            rules.splice(index, 1);
            renderRules();
            renderStatus();
        },

        updateRule: function (index, field, value) {
            rules[index][field] = value;
            renderStatus();
        },

        saveConfig: function () {
            try {
                var data = {
                    rules: rules,
                    lastSaved: new Date().toISOString()
                };
                localStorage.setItem("dzgm_config_" + ADDIN_ID, JSON.stringify(data));
                showToast("Rules saved successfully!", "success");
                log("Configuration saved (" + rules.length + " rules).", "success");
            } catch (e) {
                showToast("Error saving rules. See log below.", "error");
                log("Error saving config: " + e.message, "error");
            }
        },

        refreshStatus: function () {
            loadData(function () {
                renderStatus();
                log("Status refreshed.", "info");
            });
        },

        checkAndSync: function () {
            if (rules.length === 0) {
                log("No rules configured. Nothing to sync.", "warn");
                simpleLog("You don't have any rules set up yet. Click <strong>+ Add Rule</strong> above to create one.", "warn");
                return;
            }

            var btn = document.getElementById("btnSync");
            btn.disabled = true;
            btn.innerHTML = '<span class="dzgm-spinner"></span> Syncing...';

            clearLog();
            clearSimpleLog();
            log("Starting Check & Sync for " + rules.length + " rule(s)...", "info");
            simpleLog("Checking " + rules.length + " rule(s)...", "info");

            var validRules = [];
            for (var i = 0; i < rules.length; i++) {
                var r = rules[i];
                if (r.deviceId && r.homeZoneId && r.homeGroupId && r.awayZoneId && r.awayGroupId) {
                    validRules.push(r);
                } else {
                    log("Rule " + (i + 1) + ": Incomplete — skipping.", "warn");
                    var missing = [];
                    if (!r.deviceId) missing.push("Device");
                    if (!r.homeZoneId) missing.push("Home Zone");
                    if (!r.homeGroupId) missing.push("Home Group");
                    if (!r.awayZoneId) missing.push("Away Zone");
                    if (!r.awayGroupId) missing.push("Away Group");
                    simpleLog("Rule " + (i + 1) + " is incomplete. Please set: <strong>" + missing.join(", ") + "</strong>.", "warn");
                }
            }

            if (validRules.length === 0) {
                log("No valid rules to process.", "warn");
                simpleLog("None of your rules are complete. Please fill in all the fields for at least one rule before syncing.", "warn");
                btn.disabled = false;
                btn.textContent = "Check & Sync Now";
                return;
            }

            var now = new Date();
            var lookback = new Date(now.getTime() - 24 * 60 * 60 * 1000);

            var calls = [];
            for (var j = 0; j < validRules.length; j++) {
                calls.push(["Get", {
                    typeName: "LogRecord",
                    search: {
                        deviceSearch: { id: validRules[j].deviceId },
                        fromDate: lookback.toISOString(),
                        toDate: now.toISOString()
                    },
                    resultsLimit: 1
                }]);
            }

            api.multiCall(calls, function (results) {
                var swapCount = 0;
                var pending = validRules.length;

                for (var k = 0; k < validRules.length; k++) {
                    (function (rule, logRecords) {
                        var devName = findName(devices, rule.deviceId);

                        if (!logRecords || logRecords.length === 0) {
                            log(devName + ": No recent GPS data — cannot determine zone. Skipping.", "warn");
                            simpleLog("<strong>" + devName + "</strong> — No GPS data found in the last 24 hours. Make sure the device is turned on and reporting.", "warn");
                            pending--;
                            if (pending === 0) finishSync(swapCount, btn);
                            return;
                        }

                        var lastPos = logRecords[logRecords.length - 1];
                        var lat = lastPos.latitude;
                        var lng = lastPos.longitude;

                        if (lat == null || lng == null || (lat === 0 && lng === 0)) {
                            log(devName + ": GPS position invalid (lat=" + lat + ", lng=" + lng + "). Skipping.", "warn");
                            simpleLog("<strong>" + devName + "</strong> — GPS position is not available yet. The device may not have reported a valid location.", "warn");
                            pending--;
                            if (pending === 0) finishSync(swapCount, btn);
                            return;
                        }

                        log(devName + ": Last position — lat " + lat.toFixed(4) + ", lng " + lng.toFixed(4), "info");

                        var homeZone = null, awayZone = null;
                        for (var z = 0; z < zones.length; z++) {
                            if (zones[z].id === rule.homeZoneId) homeZone = zones[z];
                            if (zones[z].id === rule.awayZoneId) awayZone = zones[z];
                        }

                        var inHome = homeZone ? isPointInZone(lat, lng, homeZone) : false;
                        var inAway = awayZone ? isPointInZone(lat, lng, awayZone) : false;

                        log(devName + ": In home zone (" + (homeZone ? homeZone.name : "?") + "): " + (inHome ? "YES" : "NO") + " | In away zone (" + (awayZone ? awayZone.name : "?") + "): " + (inAway ? "YES" : "NO"), "info");

                        var dev = null;
                        for (var d = 0; d < devices.length; d++) {
                            if (devices[d].id === rule.deviceId) { dev = devices[d]; break; }
                        }

                        if (!dev) {
                            pending--;
                            if (pending === 0) finishSync(swapCount, btn);
                            return;
                        }

                        var currentlyInHomeGroup = false, currentlyInAwayGroup = false;
                        if (dev.groups) {
                            for (var g = 0; g < dev.groups.length; g++) {
                                if (dev.groups[g].id === rule.homeGroupId) currentlyInHomeGroup = true;
                                if (dev.groups[g].id === rule.awayGroupId) currentlyInAwayGroup = true;
                            }
                        }

                        if (inAway && !currentlyInAwayGroup) {
                            log(devName + ": In AWAY zone but assigned to HOME group — SWAPPING to away group...", "warn");
                            simpleLog("<strong>" + devName + "</strong> is in the away zone. Switching group to <strong>" + findName(groups, rule.awayGroupId) + "</strong>...", "info");
                            swapGroup(dev, rule.homeGroupId, rule.awayGroupId, devName, function () {
                                swapCount++;
                                pending--;
                                if (pending === 0) finishSync(swapCount, btn);
                            });
                        } else if (inHome && !currentlyInHomeGroup) {
                            log(devName + ": In HOME zone but assigned to AWAY group — SWAPPING back to home group...", "warn");
                            simpleLog("<strong>" + devName + "</strong> is back in the home zone. Switching group back to <strong>" + findName(groups, rule.homeGroupId) + "</strong>...", "info");
                            swapGroup(dev, rule.awayGroupId, rule.homeGroupId, devName, function () {
                                swapCount++;
                                pending--;
                                if (pending === 0) finishSync(swapCount, btn);
                            });
                        } else {
                            var status = currentlyInHomeGroup ? "home" : (currentlyInAwayGroup ? "away" : "unknown");
                            log(devName + ": Already in correct group (" + status + "). No action needed.", "success");
                            if (status === "unknown") {
                                simpleLog("<strong>" + devName + "</strong> is not currently inside either zone. No changes made.", "info");
                            } else {
                                simpleLog("<strong>" + devName + "</strong> is already in the right group. No changes needed.", "success");
                            }
                            pending--;
                            if (pending === 0) finishSync(swapCount, btn);
                        }
                    })(validRules[k], results[k]);
                }
            }, function (err) {
                log("Error fetching position data: " + err.message, "error");
                simpleLog("Something went wrong while checking device positions. Please try again in a moment.", "error");
                btn.disabled = false;
                btn.textContent = "Check & Sync Now";
            });
        }
    };

    function isPointInZone(lat, lng, zone) {
        if (!zone.points || zone.points.length < 3) return false;
        var pts = zone.points;
        var inside = false;
        for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            var xi = pts[i].y, yi = pts[i].x;
            var xj = pts[j].y, yj = pts[j].x;
            var intersect = ((yi > lng) !== (yj > lng)) && (lat < (xj - xi) * (lng - yi) / (yj - yi) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    function swapGroup(device, removeGroupId, addGroupId, devName, callback) {
        api.call("Get", { typeName: "Device", search: { id: device.id } }, function (result) {
            var freshDevice = result[0];
            var newGroups = [];
            for (var i = 0; i < freshDevice.groups.length; i++) {
                if (freshDevice.groups[i].id !== removeGroupId) {
                    newGroups.push(freshDevice.groups[i]);
                }
            }
            var alreadyHas = false;
            for (var j = 0; j < newGroups.length; j++) {
                if (newGroups[j].id === addGroupId) { alreadyHas = true; break; }
            }
            if (!alreadyHas) {
                newGroups.push({ id: addGroupId });
            }
            freshDevice.groups = newGroups;

            api.call("Set", { typeName: "Device", entity: freshDevice }, function () {
                log(devName + ": Group swapped successfully. Removed " + findName(groups, removeGroupId) + ", added " + findName(groups, addGroupId) + ".", "success");
                simpleLog("<strong>" + devName + "</strong> — Group changed to <strong>" + findName(groups, addGroupId) + "</strong>.", "success");
                for (var d = 0; d < devices.length; d++) {
                    if (devices[d].id === device.id) {
                        devices[d].groups = newGroups;
                        break;
                    }
                }
                renderStatus();
                if (callback) callback();
            }, function (err) {
                log(devName + ": ERROR swapping group — " + err.message, "error");
                simpleLog("<strong>" + devName + "</strong> — Could not change the group. Please try again or contact support.", "error");
                if (callback) callback();
            });
        }, function (err) {
            log(devName + ": ERROR fetching fresh device — " + err.message, "error");
            simpleLog("<strong>" + devName + "</strong> — Could not retrieve device info. Please try again.", "error");
            if (callback) callback();
        });
    }

    function finishSync(swapCount, btn) {
        log("Sync complete. " + swapCount + " swap(s) performed.", swapCount > 0 ? "success" : "info");
        if (swapCount > 0) {
            simpleLog("Done! " + swapCount + " device(s) had their group updated.", "success");
        } else {
            simpleLog("All done! Everything looks good — no changes were needed.", "success");
        }
        btn.disabled = false;
        btn.textContent = "Check & Sync Now";
        renderStatus();
    }

})();

geotab.addin.dynamicZoneGroupManager = function (freshApi, freshState) {
    return {
        initialize: function (a, s, cb) { dzgm.initialize(a, s, cb); },
        focus: function (a, s) { dzgm.focus(a, s); },
        blur: function (a, s) { dzgm.blur(); }
    };
};
