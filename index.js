/* ===== NAI切换助手 · 更新中心模块 v3 =====
   功能：面板标题旁显示版本号 + i 按钮，点 i 弹出更新中心弹窗，
   弹窗内检查是否最新、显示更新内容、可选更新。不会自动检测。 */
(function() {
    "use strict";
    var LOCAL_VERSION = "1.8.3";
    var EXT_NAME = "/nai-preset-switcher"; // 扩展文件夹名，服务端会补全为 third-party/<name>
    var PANEL_ID = "nai-lib-panel-v2";
    var BAR_ID = "nai-update-bar";
    var MODAL_ID = "nai-update-modal";
    var MANIFEST_URLS = [
        "https://raw.githubusercontent.com/Lucia-tteok/nai-preset-switcher/main/manifest.json",
        "https://cdn.jsdelivr.net/gh/Lucia-tteok/nai-preset-switcher@main/manifest.json"
    ];

    function W() {
        try {
            return window.parent || window;
        } catch (e) {
            return window;
        }
    }

    function D() {
        try {
            if (window.parent && window.parent.document) return window.parent.document;
        } catch (e) {}
        return document;
    }

    function getOrigin() {
        try {
            if (W().location && W().location.origin) return W().location.origin;
        } catch (e) {}
        try {
            return location.origin;
        } catch (e) {}
        return "";
    }

    function getHeaders() {
        var w = W();
        try {
            if (typeof w.getRequestHeaders === "function") return w.getRequestHeaders();
        } catch (e) {}
        try {
            var ctx = w.SillyTavern && w.SillyTavern.getContext && w.SillyTavern.getContext();
            if (ctx && typeof ctx.getRequestHeaders === "function") return ctx.getRequestHeaders();
        } catch (e) {}
        return {
            "Content-Type": "application/json"
        };
    }

    function toast(type, msg, title) {
        var w = W();
        try {
            if (w.toastr && typeof w.toastr[type] === "function") {
                w.toastr[type](msg, title || "");
                return;
            }
        } catch (e) {}
        console.log("[NAI切换助手] " + (title ? title + ": " : "") + msg);
    }

    function apiBody() {
        return JSON.stringify({
            extensionName: EXT_NAME,
            global: false
        });
    }

    async function fetchRemoteManifest() {
        for (var i = 0; i < MANIFEST_URLS.length; i++) {
            try {
                var res = await fetch(MANIFEST_URLS[i] + "?_=" + Date.now(), {
                    cache: "no-store"
                });
                if (res && res.ok) return await res.json();
            } catch (e) {}
        }
        return null;
    }
    function compareVersion(a, b) {
        var pa = String(a || "").split(".").map(function(v) {
                return parseInt(v, 10) || 0
            }),
            pb = String(b || "").split(".").map(function(v) {
                return parseInt(v, 10) || 0
            }),
            len = Math.max(pa.length, pb.length);
        for (var i = 0; i < len; i++) {
            var da = pa[i] || 0,
                db = pb[i] || 0;
            if (da > db) return 1;
            if (da < db) return -1
        }
        return 0
    }
    function isRemoteNewer(remoteVersion) {
        return !!remoteVersion && compareVersion(remoteVersion, LOCAL_VERSION) > 0
    }
    async function checkUpdate() {
        var result = {
            isUpToDate: null,
            remoteVersion: "",
            changelog: ""
        };
        var origin = getOrigin();
        if (origin) {
            try {
                var res = await fetch(origin + "/api/extensions/version", {
                    method: "POST",
                    headers: getHeaders(),
                    body: apiBody(),
                    credentials: "include"
                });
                if (res && res.ok) {
                    var d = await res.json();
                    if (d && typeof d.isUpToDate !== "undefined") result.isUpToDate = d.isUpToDate;
                }
            } catch (e) {}
        }
        var mani = await fetchRemoteManifest();
        if (mani) {
            result.remoteVersion = mani.version || "";
            result.changelog = mani.changelog || "";
        }
        return result;
    }

    async function doUpdate(btn) {
        var origin = getOrigin();
        if (!origin) {
            toast("error", "无法获取酒馆地址，请用酒馆扩展面板手动更新。", "NAI切换助手");
            return;
        }
        if (btn) {
            btn.disabled = true;
            btn.textContent = "更新中…";
        }
        try {
            var res = await fetch(origin + "/api/extensions/update", {
                method: "POST",
                headers: getHeaders(),
                body: apiBody(),
                credentials: "include"
            });
            if (!res || !res.ok) {
                toast("error", "更新失败，请稍后重试或在酒馆扩展面板手动更新。", "NAI切换助手");
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = "立即更新";
                }
                return;
            }
            var d = {};
            try {
                d = await res.json();
            } catch (e) {}
            if (d && d.isUpToDate) {
                toast("info", "已经是最新版本。", "NAI切换助手");
                if (btn) {
                    btn.textContent = "已是最新";
                }
            } else {
                toast("success", "更新完成" + (d && d.shortCommitHash ? "（" + d.shortCommitHash + "）" : "") + "，请刷新页面生效。", "NAI切换助手");
                if (btn) {
                    btn.textContent = "✅ 完成，请刷新页面";
                }
            }
        } catch (e) {
            toast("error", "更新请求异常，请检查网络。", "NAI切换助手");
            if (btn) {
                btn.disabled = false;
                btn.textContent = "立即更新";
            }
        }
    }

    function el(tag, css, text) {
        var d = D().createElement(tag);
        if (css) d.style.cssText = css;
        if (text != null) d.textContent = text;
        return d;
    }
    function renderChangelog(container, text) {
        container.textContent = "";
        var source = String(text || "");
        var pattern = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
        var cursor = 0;
        var match;
        while ((match = pattern.exec(source))) {
            if (match.index > cursor) container.appendChild(D().createTextNode(source.slice(cursor, match.index)));
            var link = D().createElement("a");
            link.href = match[2].replace(/[。。，,）)]+$/, "");
            link.textContent = match[1] || link.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.style.color = "#72b7ff";
            link.style.textDecoration = "underline";
            container.appendChild(link);
            cursor = match.index + match[0].length;
        }
        var rest = source.slice(cursor).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, function(_, label, href) {
            return label + " (" + href + ")";
        });
        var urlPattern = /(https?:\/\/[^\s<>]+)/g;
        var urlCursor = 0;
        var urlMatch;
        while ((urlMatch = urlPattern.exec(rest))) {
            if (urlMatch.index > urlCursor) container.appendChild(D().createTextNode(rest.slice(urlCursor, urlMatch.index)));
            var urlLink = D().createElement("a");
            urlLink.href = urlMatch[1].replace(/[。。，,）)]+$/, "");
            urlLink.textContent = urlLink.href;
            urlLink.target = "_blank";
            urlLink.rel = "noopener noreferrer";
            urlLink.style.color = "#72b7ff";
            urlLink.style.textDecoration = "underline";
            container.appendChild(urlLink);
            urlCursor = urlMatch.index + urlMatch[1].length;
        }
        if (urlCursor < rest.length) container.appendChild(D().createTextNode(rest.slice(urlCursor)));
    }

    function closeModal() {

        var m = D().getElementById(MODAL_ID);
        if (m && m.parentNode) m.parentNode.removeChild(m);
    }

    /* === 点 i 后弹出的更新中心弹窗 === */
    async function openModal() {
        var doc = D();
        closeModal();

        // 遮罩
        var mask = el("div", "position:absolute;inset:0;z-index:999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;");
        mask.id = MODAL_ID;
        mask.addEventListener("click", function(ev) {
            if (ev.target === mask) {
                closeModal();
                var panel = doc.getElementById(PANEL_ID);
                    panel?._nlClosePresetSwitcherPanel?.();
            }
        });

        // 弹窗主体
        var box = el("div", "width:min(88vw,420px);max-height:78vh;overflow:auto;background:var(--SmartThemeBlurTintColor,#2b2b2b);color:var(--SmartThemeBodyColor,#eee);border:1px solid rgba(255,255,255,.15);border-radius:14px;padding:18px 20px;box-shadow:0 8px 30px rgba(0,0,0,.5);font-size:14px;line-height:1.6;");

        // 头部：标题 + 关闭
        var head = el("div", "display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;");
        head.appendChild(el("div", "font-weight:700;font-size:16px;", "NAI切换助手 · 更新中心"));
        var closeBtn = el("div", "cursor:pointer;font-size:20px;opacity:.6;padding:2px 8px;border-radius:6px;", "✕");
        closeBtn.addEventListener("mouseenter", function() {
            closeBtn.style.opacity = "1";
            closeBtn.style.background = "rgba(255,255,255,.1)";
        });
        closeBtn.addEventListener("mouseleave", function() {
            closeBtn.style.opacity = ".6";
            closeBtn.style.background = "none";
        });
        closeBtn.addEventListener("click", closeModal);
        head.appendChild(closeBtn);
        box.appendChild(head);

        // 当前版本
        box.appendChild(el("div", "margin-bottom:6px;font-size:13px;opacity:.6;", "作者：毫无疑问你就是我的天使"));
        box.appendChild(el("div", "margin-bottom:14px;font-size:13px;opacity:.8;", "当前版本：v" + LOCAL_VERSION));

        // 状态区
        var status = el("div", "padding:12px 14px;border-radius:10px;background:rgba(255,255,255,.06);margin-bottom:14px;", "正在检查更新…");
        box.appendChild(status);

        // 更新内容区（初始隐藏）
        var logWrap = el("div", "display:none;");
        var logTitle = el("div", "font-weight:600;margin-bottom:6px;font-size:13px;", "📢 更新日志");
        var logBox = el("div", "white-space:pre-wrap;padding:10px 12px;border-radius:8px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);font-size:13px;line-height:1.5;max-height:200px;overflow:auto;");
        logWrap.appendChild(logTitle);
        logWrap.appendChild(logBox);
        box.appendChild(logWrap);

        mask.appendChild(box);
        var panel = doc.getElementById(PANEL_ID);
        if (panel) panel.appendChild(mask);
        else doc.body.appendChild(mask);

        // 开始检查
        var info = await checkUpdate();

        // 显示更新日志
        if (info.changelog) {
            logWrap.style.display = "block";
            renderChangelog(logBox, info.changelog);
        }

        // 显示检查结果
        var hasNewVersion = isRemoteNewer(info.remoteVersion);
        if (hasNewVersion) {
            status.textContent = "";
            status.style.background = "rgba(255,209,102,.10)";
            var line = el("div", "margin-bottom:10px;color:#ffd166;font-size:14px;", "🔔 发现新版本" + (info.remoteVersion ? " v" + info.remoteVersion : ""));
            status.appendChild(line);
            var btn = el("button", "padding:8px 20px;border:none;border-radius:8px;background:#4a90d9;color:#fff;cursor:pointer;font-size:14px;font-weight:500;transition:.15s;");
            btn.textContent = "立即更新";
            btn.addEventListener("mouseenter", function() {
                btn.style.background = "#3a7fc8";
            });
            btn.addEventListener("mouseleave", function() {
                btn.style.background = "#4a90d9";
            });
            btn.addEventListener("click", function() {
                doUpdate(btn);
            });
            status.appendChild(btn);
        } else if (info.remoteVersion || info.isUpToDate === true) {
            hideUpdateHint();
            status.textContent = "✅ 当前已是最新版本";
            status.style.background = "rgba(80,200,120,.12)";
        } else if (info.isUpToDate === false) {
            status.textContent = "";
            status.style.background = "rgba(255,209,102,.10)";
            var line2 = el("div", "margin-bottom:10px;color:#ffd166;font-size:14px;", "🔔 可能有可用更新");
            status.appendChild(line2);
            var hint = el("div", "font-size:12px;opacity:.7;margin-bottom:10px;", "未能获取远程版本号，建议在酒馆扩展面板手动检查更新，或点击下方按钮尝试更新。");
            status.appendChild(hint);
            var btn2 = el("button", "padding:8px 20px;border:none;border-radius:8px;background:#4a90d9;color:#fff;cursor:pointer;font-size:14px;font-weight:500;");
            btn2.textContent = "尝试更新";
            btn2.addEventListener("click", function() {
                doUpdate(btn2);
            });
            status.appendChild(btn2);
        } else {
            status.textContent = "无法自动检查更新（可能不是通过 Git URL 安装）。如需更新请用酒馆扩展面板。";
            status.style.opacity = ".7";
        }
    }

    /* === 面板标题重命名 + 插入版本标签（点击弹出更新中心） === */
    var _updateHint = null; // 更新提示元素引用
    function hideUpdateHint() {
        if (!_updateHint) return;
        _updateHint.textContent = "";
        _updateHint.style.display = "none";
    }
    function ensureBar() {
        var doc = D();
        var panel = doc.getElementById(PANEL_ID);
        if (!panel || doc.getElementById(BAR_ID)) return;

        // 把面板标题改成"NAI切换助手"
        var nlTitle = panel.querySelector(".nl-title");
        if (nlTitle && nlTitle.textContent.indexOf("NAI切换助手") !== -1) {
            nlTitle.textContent = "NAI切换助手";
        }



        var nlHead = panel.querySelector(".nl-head");
        if (!nlHead || !nlTitle) return;

        // 找到日夜切换按钮 ◐ (.nl-theme)，把它移到标题后面
        var themeBtn = nlHead.querySelector(".nl-theme");

        // 创建容器：[标题] [◐] [v版本] [更新提示]
        var bar = el("span", "display:inline-flex;align-items:center;gap:3px;margin-left:2px;vertical-align:middle;");
        bar.id = BAR_ID;

        // 如果找到了日夜切换按钮，把它移到这个容器里（从原位置移走）
        if (themeBtn) {
            themeBtn.style.marginLeft = "0";
            themeBtn.style.marginRight = "0";
            bar.appendChild(themeBtn);
        }

        // 版本标签（点击弹出更新中心）
        var tag = el("span", "padding:2px 9px;border-radius:6px;background:rgba(120,140,160,.15);font-size:11px;font-weight:600;color:inherit;white-space:nowrap;cursor:pointer;");
        tag.textContent = "v" + LOCAL_VERSION;
        tag.title = "点击打开更新中心";
        tag.addEventListener("mouseenter", function() {
            tag.style.background = "rgba(120,140,160,.3)";
        });
        tag.addEventListener("mouseleave", function() {
            tag.style.background = "rgba(120,140,160,.15)";
        });
        tag.addEventListener("click", function(ev) {
            ev.stopPropagation();
            openModal();
        });

        bar.appendChild(tag);

        // 更新提示文字（初始隐藏，检测到新版本后显示）
        var hint = el("span", "font-size:11px;color:inherit;white-space:nowrap;display:none;");
        _updateHint = hint;
        bar.appendChild(hint);

        // 插到标题后面
        nlTitle.parentNode.insertBefore(bar, nlTitle.nextSibling);

        // 面板首次加载时静默检测一次是否有更新
        silentCheckUpdate();
    }

    // 静默检测更新（不弹窗，只更新提示文字）
    var _silentChecked = false;
    async function silentCheckUpdate() {
        if (_silentChecked) return;
        _silentChecked = true;
        try {
            var mani = await fetchRemoteManifest();
            if (mani && isRemoteNewer(mani.version) && _updateHint) {
                _updateHint.textContent = "（点击版本号更新）";
                _updateHint.style.display = "inline";
            } else {
                hideUpdateHint();
            }
        } catch (e) {}
    }

    setInterval(function() {
        try {
            if (!D().hidden) ensureBar();
        } catch (e) {}
    }, 1000);
})();
/* ===== 更新中心模块结束，以下为原有脚本 ===== */

!async function() {
    const e = "NAI切换助手",
        t = "nai-lib-style-v2",
        n = "nai-lib-menu-btn-v2",
        r = "nai-lib-panel-v2",
        a = "entries",
        i = "nai_lib_categories_v2",
        o = "nai_lib_deleted_chatu_v2",
        l = ["古风", "西幻", "现代", "科幻", "二次元", "写实", "未分类"],
        s = window.parent && window.parent.document || document;

    /* ===== NAI 持久化存储层 — extension_settings ===== */
    const NAI_SETTINGS_KEY = "nai_preset_switcher";
    var _naiSettingsReady = false;

    function _getNaiSettings() {
        try {
            var ctx = F();
            if (ctx) {
                var ext = ctx.extensionSettings || (window.parent && window.parent.extension_settings);
                if (ext) {
                    if (!ext[NAI_SETTINGS_KEY] || typeof ext[NAI_SETTINGS_KEY] !== "object") {
                        ext[NAI_SETTINGS_KEY] = {};
                    }
                    return ext[NAI_SETTINGS_KEY];
                }
            }
        } catch (e) {}
        return null;
    }

    function _saveNaiSettings() { X() }


    function nlOriginalStore(action,key,value) {
        return new Promise((resolve,reject)=>{
            const req=indexedDB.open("nai_switcher_originals",1);
            req.onupgradeneeded=()=>req.result.createObjectStore("files");
            req.onerror=()=>reject(req.error);
            req.onsuccess=()=>{
                const db=req.result;
                try {
                    const tx=db.transaction("files",action==="get"?"readonly":"readwrite");
                    const store=tx.objectStore("files");
                    const op=action==="put"?store.put(value,key):store[action](key);
                    tx.oncomplete=()=>resolve(op.result);
                    tx.onabort=()=>reject(tx.error);
                } catch(err){reject(err)}
                finally {db.close()}
            };
        });
    }
    async function nlDiscardOriginal(key){
        if(key) try {await nlOriginalStore("delete",key)}
        catch(err){E("旧原图清理失败，请检查浏览器存储权限","warning")}
    }
    async function nlSavePicture(entry,previous,file,keep){
        const old=previous && previous.originalKey;
        const next={...entry};
        if(file && keep){
            next.originalKey=S();
            try {await nlOriginalStore("put",next.originalKey,file)}
            catch(err){throw new Error("无法保存原图，请检查浏览器可用空间或取消保留原图")}
        } else if(file || !old) delete next.originalKey;
        else next.originalKey=old;
        try {await I.put(next)}
        catch(err){if(next.originalKey!==old)await nlDiscardOriginal(next.originalKey);throw err}
        if(old!==next.originalKey)await nlDiscardOriginal(old);
        return next;
    }
    function nlOriginalToggle(container,parsed){
        const settings=_getNaiSettings() || {};
        const label=s.createElement("label"),check=s.createElement("input");
        label.style.cssText="display:flex;align-items:center;gap:7px;font-size:13px;margin:10px 0;cursor:pointer";
        check.type="checkbox";
        check.checked=parsed ? parsed.keepOriginal ?? !!settings.keepOriginal : !!settings.keepOriginal;
        label.append(check,parsed?"这张图保留原图（仅此浏览器）":"默认保留原图（仅此浏览器，不随迁移包导出）");
        container.after(label);
        check.onchange=()=>{
            if(parsed)parsed.keepOriginal=check.checked;
            else {settings.keepOriginal=check.checked;_saveNaiSettings()}
        };
        return check;
    }
    function nlOriginalActions(image,entry){
        if(!entry.originalKey)return;
        const row=s.createElement("div");
        row.className="nl-btnrow";
        image.after(row);
        for(const action of ["查看原图","下载原图"]){
            const button=s.createElement("button");
            button.className="nl-btn ghost";
            button.type="button";
            button.textContent=action;
            row.append(button);
            button.onclick=async()=>{
                button.disabled=true;
                try {
                    const file=await nlOriginalStore("get",entry.originalKey);
                    if(!file)return E("此浏览器没有保存该原图，请双击预览图重新上传","warning");
                    if(action==="查看原图"){
                        nlPreviewOriginal(file,entry.name);
                    } else {
                        const url=URL.createObjectURL(file);
                        const a=s.createElement("a");
                        a.href=url;
                        const ext=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif" })[file.type] || "img";
                        a.download=file.name && /\.(png|jpe?g|webp|gif|avif|bmp|jfif)$/i.test(file.name)?file.name:(entry.name||"original")+"."+ext;
                        row.append(a);a.click();a.remove();
                        setTimeout(()=>URL.revokeObjectURL(url),10000);
                    }
                } catch(err){E("读取原图失败，请检查浏览器存储权限","error")}
                finally {button.disabled=false}
            };
        }
    }

    function nlPreviewOriginal(file,name) {
        const url=URL.createObjectURL(file);
        let preview;
        try {preview=nlShowImagePreview(url,name)}
        finally {
            if(!preview?.isConnected)URL.revokeObjectURL(url);
            else {
                const observer=new MutationObserver(()=>{
                    if(!preview.isConnected){observer.disconnect();URL.revokeObjectURL(url)}
                });
                observer.observe(preview.parentNode,{childList:true});
            }
        }
    }
    function nlShowImagePreview(e, t) {
        if (!e) return;
        var n = s.getElementById(r);
        if (!n) return;
        var a = n.querySelector(".nl-img-preview");
        a && a.remove();
        a = s.createElement("div"), a.className = "nl-img-preview", a.setAttribute("style", "position:absolute;inset:0;z-index:10004;display:flex;align-items:center;justify-content:center;background:rgba(20,24,30,.62);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);padding:18px;"), a.innerHTML = '<div style="max-width:min(92vw,520px);max-height:calc(var(--nl-app-h,100vh) * 0.82);display:flex;flex-direction:column;gap:10px;align-items:center;"><img src="' + k(e) + '" style="max-width:100%;max-height:calc(var(--nl-app-h,100vh) * 0.72);border-radius:14px;object-fit:contain;box-shadow:0 18px 60px rgba(0,0,0,.32);"><div style="color:#fff;font-size:13px;text-shadow:0 1px 4px rgba(0,0,0,.45);">' + k(t || "单击空白处关闭") + "</div></div>", a.addEventListener("click", function(e) {
            e.target === a && a.remove()
        }), n.querySelector(".nl-box").appendChild(a)
        return a;
    }

    async function nlChangePresetThumb(e, t, n) {
        if (!e) return;
        var r = s.createElement("input");
        r.type = "file", r.accept = "image/*", r.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;", r.addEventListener("change", async function(a) {
            var i = a.target.files && a.target.files[0];
            try {
                if (i) {
                    var o = await C(i);
                    if (!o) throw new Error("无法读取图片");
                    const keep=!!(_getNaiSettings() || {}).keepOriginal || await nlAsk({title:"更换预览图",message:"保留原图后可在此浏览器查看和下载。只存预览图会移除旧原图。",alternative:"只存预览图",action:"保留原图"});
                    if(keep===null)return r.remove();
                    await nlSavePicture({...e,thumb:o},e,i,keep), E("预览图已更新", "success"), n && n(o), t && t.remove && t.remove()
                }
            } catch (e) {
                E("图片处理失败", "error")
            }
            r.remove()
        }), s.body.appendChild(r), r.click()
    }

    /* ===== 智绘姬参数组系统 ===== */
    var NL_DEFAULT_PARAM_GROUP = "\u9ed8\u8ba4";
    var NAI_PARAM_FIELDS = [{
        id: "novelaimode",
        label: "\u6a21\u578b",
        type: "select",
        options: ["nai-diffusion-5-full", "nai-diffusion-5-curated", "nai-diffusion-3", "nai-diffusion-4-full", "nai-diffusion-4-curated-preview", "nai-diffusion-4-5-curated", "nai-diffusion-4-5-full"]
    }, {
        id: "UCP_novelai",
        label: "\u8d1f\u9762\u8d28\u91cf\u9884\u8bbe",
        type: "select",
        hostOptions: !0
    }, {
        id: "novelai_sampler",
        label: "\u91c7\u6837\u65b9\u6cd5",
        type: "select",
        options: [{ v: "k_euler", t: "Euler" }, { v: "ddim_v3", t: "DDIM" }, { v: "k_dpmpp_2s_ancestral", t: "DPM++ 2S Ancestral" }, { v: "k_dpmpp_2m", t: "DPM++ 2M" }, { v: "k_euler_ancestral", t: "Euler Ancestral" }, { v: "k_dpmpp_2m_sde", t: "DPM++ 2M SDE" }, { v: "k_dpmpp_sde", t: "DPM++ SDE" }]
    }, {
        id: "Schedule",
        label: "\u566a\u70b9\u8868",
        type: "select",
        options: ["native", "exponential", "polyexponential", "karras"]
    }, {
        id: "novelai_size",
        label: "\u9884\u8bbe\u5c3a\u5bf8",
        type: "select",
        options: ["512x512", "640x640", "512x768", "768x512", "1024x1024", "1216x832", "832x1216", { v: "custom", t: "\u81ea\u5b9a\u4e49" }]
    }, {
        id: "nai3Scale",
        label: "Prompt Guidance",
        type: "number"
    }, {
        id: "cfg_rescale",
        label: "Prompt Guidance Rescale",
        type: "number"
    }, {
        id: "novelai_width",
        label: "\u5bbd\u5ea6 (width)",
        type: "number"
    }, {
        id: "novelai_height",
        label: "\u9ad8\u5ea6 (height)",
        type: "number"
    }, {
        id: "novelai_steps",
        label: "\u751f\u6210\u6b65\u6570 (steps)",
        type: "number"
    }, {
        id: "novelai_seed",
        label: "\u79cd\u5b50 (seed)",
        type: "number"
    }, {
        id: "sm",
        label: "SMEA",
        type: "checkbox"
    }, {
        id: "dyn",
        label: "SMEA DYN",
        type: "checkbox"
    }, {
        id: "nai3Variety",
        label: "\u591a\u6837\u6027 (Variety)",
        type: "checkbox"
    }, {
        id: "nai3Deceisp",
        label: "\u51cf\u5c11\u4f2a\u5f71 (Decrisp)",
        type: "checkbox"
    }, {
        id: "novelai_straight_alpha",
        label: "\u900f\u660e\u56fe\u7247 (straight_alpha)",
        type: "checkbox"
    }, {
        id: "AI_use_coords",
        label: "AI \u9ed8\u8ba4\u89d2\u8272\u4f4d\u7f6e",
        type: "checkbox"
    }];

    var NL_NAI_PARAM_WRITING = !1;

    function nlNormalizeNaiSizeParams(params) {
        if (!params) return params;
        var m = String(params.novelai_size || "").match(/^(\d+)x(\d+)$/);
        return m && (params.novelai_width = m[1], params.novelai_height = m[2]), params
    }

    function nlResolveSizeValue(width, height) {
        const wVal = String(width ?? "").trim(), hVal = String(height ?? "").trim();
        if (!wVal || !hVal) return "custom";
        const candidate = wVal + "x" + hVal;
        const opts = NAI_PARAM_FIELDS.find(f => f.id === "novelai_size")?.options || [];
        return opts.some(o => String(o?.v ?? o) === candidate && String(o?.v ?? o) !== "custom") ? candidate : "custom";
    }

    const nlChecked = value => value === true || value === "true" || value === 1 || value === "1";
    function nlReadAllNaiParams() {
        var doc = window.parent && window.parent.document || s,
            model = nlCurrentModel(),
            out = model ? { novelaimode: model } : {};
        NAI_PARAM_FIELDS.forEach(function(f) {
            try {
                var el = doc.getElementById(f.id);
                if (f.id === "novelaimode") return;
                if (!el) {
                    const value = W()?.[f.id];
                    if (value != null) out[f.id] = f.type === "checkbox" ? nlChecked(value) : value;
                    return;
                }
                out[f.id] = "checkbox" === f.type ? !!el.checked : el.value;
            } catch (e) {}
        });
        const wVal = String(out.novelai_width ?? "").trim(), hVal = String(out.novelai_height ?? "").trim();
        if (!out.novelai_size || (wVal && hVal && out.novelai_size !== "custom" && out.novelai_size !== wVal + "x" + hVal)) {
            if (wVal || hVal) out.novelai_size = nlResolveSizeValue(wVal, hVal);
        }
        return nlNormalizeNaiSizeParams(out)
    }

    // The live model belongs to 智绘姬. Saved group and per-preset values are separate.
    function nlCurrentModel() {
        return W()?.novelaimode || s.getElementById("novelaimode")?.value || "";
    }

    function nlLiveParams(params) {
        const model = nlCurrentModel();
        return model ? { ...params, novelaimode: model } : params;
    }

    function nlShowCurrentModel() {
        const field = s.getElementById("nl-set-pf-novelaimode");
        const model = nlCurrentModel();
        if (!field || !model || field.value === model) return;
        if (!Array.from(field.options).some(o => o.value === model)) field.add(new Option(model, model));
        field.value = model;
    }

    function nlSyncModel(value, source) {
        const st = W(), model = String(value || "").trim();
        const host = s.getElementById("novelaimode");
        const listed = Array.from(host?.options || []).some(o => o.value === model);
        const supported = NAI_PARAM_FIELDS.find(f => f.id === "novelaimode").options;
        if (!model || (!listed && !supported.includes(model))) return false;
        const changed = st && st.novelaimode !== model;
        if (st) {
            st.novelaimode = model;
            if (changed && !listed) {
                const saved = st.novelai_model_configs?.[model];
                for (const field of NAI_PARAM_FIELDS) {
                    if (field.id !== "novelaimode" && field.id !== "novelai_seed" && saved?.[field.id] != null)
                        st[field.id] = saved[field.id];
                }
            }
        }
        if (listed && source !== host && (changed || host.value !== model)) {
            host.value = model;
            const NativeEvent = host.ownerDocument.defaultView.Event;
            for (const type of ["input", "change"]) host.dispatchEvent(new NativeEvent(type, { bubbles: true }));
        }
        nlShowCurrentModel();
        if (changed) X();
        return !!st || listed;
    }

    function nlWriteAllNaiParams(params) {
        if (!params) return !1;
        params = nlNormalizeNaiSizeParams({ ...params });
        const st = W();
        let dirty = false;
        var doc = window.parent && window.parent.document || s,
            jq = window.parent && (window.parent.jQuery || window.parent.$),
            wrote = !1;
        NL_NAI_PARAM_WRITING = !0;
        try {
            NAI_PARAM_FIELDS.forEach(function(f) {
                try {
                    if (!(f.id in params)) return;
                    var el = doc.getElementById(f.id);
                    if (f.id === "novelaimode") {
                        wrote = nlSyncModel(params[f.id]) || wrote;
                        return;
                    }
                    const raw = params[f.id];
                    if (raw == null || (raw === "" && f.id !== "novelai_seed" && f.id !== "UCP_novelai")) return;
                    if (!el) {
                        if (!st) return;
                        const value = f.type === "checkbox" ? nlChecked(raw)
                            : f.type === "number" && raw !== "" ? Number(raw) : raw;
                        if (typeof value === "number" && !Number.isFinite(value)) return;
                        st[f.id] = value;
                        if (f.id !== "novelai_seed" && st.novelaimode && st.novelai_model_configs) {
                            const config = st.novelai_model_configs[st.novelaimode] ??= {};
                            config[f.id] = value;
                        }
                        dirty = wrote = true;
                        return;
                    }
                    if (el.options && !Array.from(el.options).some(o => o.value === String(raw))) {
                        if (f.id === "novelai_size") {
                            if (Array.from(el.options).some(o => o.value === "custom")) {
                                el.value = "custom";
                                jq ? jq(el).val("custom").trigger("input").trigger("change") : (el.dispatchEvent(new Event("input", { bubbles: !0 })), el.dispatchEvent(new Event("change", { bubbles: !0 })));
                            } else {
                                el.selectedIndex = -1;
                                if (st) { st.novelai_size = "custom"; if(st.novelaimode && st.novelai_model_configs) (st.novelai_model_configs[st.novelaimode] ??= {}).novelai_size="custom"; dirty = true; }
                            }
                            wrote = !0;
                        }
                        return;
                    }
                    if ("checkbox" === f.type) {
                        el.checked = nlChecked(raw);
                        el.dispatchEvent(new el.ownerDocument.defaultView.Event("change", { bubbles: true }))
                    } else {
                        el.value = params[f.id];
                        jq ? jq(el).val(params[f.id]).trigger("input").trigger("change") : (el.dispatchEvent(new Event("input", { bubbles: !0 })), el.dispatchEvent(new Event("change", { bubbles: !0 })))
                    }
                    wrote = !0
                } catch (e) {}
            })
        } finally {
            NL_NAI_PARAM_WRITING = !1
        }
        if (dirty) X();
        return wrote
    }

    function nlGetParamGroups() {
        var st = _getNaiSettings();
        if (!st) return {};
        return st.paramGroups && "object" == typeof st.paramGroups || (st.paramGroups = {}), st.paramGroups
    }

    function nlEnsureDefaultParamGroup() {
        var st = _getNaiSettings();
        if (!st) return;
        var groups = nlGetParamGroups();
        Object.keys(groups).length || (groups[NL_DEFAULT_PARAM_GROUP] = {
            params: nlReadAllNaiParams(),
            createdAt: Date.now(),
            updatedAt: Date.now()
        }, st.defaultParamGroup = NL_DEFAULT_PARAM_GROUP, _saveNaiSettings())
    }

    function nlSaveParamGroup(name, params) {
        var st = _getNaiSettings();
        if (!st) return !1;
        var groups = nlGetParamGroups(),
            existing = groups[name];
        return groups[name] = {
            params: nlNormalizeNaiSizeParams(params || existing && existing.params || {}),
            createdAt: existing && existing.createdAt || Date.now(),
            updatedAt: Date.now()
        }, _saveNaiSettings(), !0
    }

    function nlCreateParamGroup(name, params) {
        if (!(name = (name || "").trim())) return !1;
        var groups = nlGetParamGroups();
        return !Object.prototype.hasOwnProperty.call(groups, name) && nlSaveParamGroup(name, params || nlReadAllNaiParams())
    }

    function nlRebindParamGroup(st, oldName, newName) {
        if (st.activeParamGroup === oldName) st.activeParamGroup = newName;
        if (st.defaultParamGroup === oldName) st.defaultParamGroup = newName;
        for (const entry of Object.values(st.entries || {})) {
            if (entry?.naiParamGroup === oldName) entry.naiParamGroup = newName;
        }
        _saveNaiSettings();
    }

    function nlDeleteParamGroup(name) {
        if (name === NL_DEFAULT_PARAM_GROUP) return !1;
        var st = _getNaiSettings();
        if (!st) return !1;
        var groups = nlGetParamGroups();
        if (!Object.hasOwn(groups,name)) return false;
        delete groups[name];
        nlEnsureDefaultParamGroup();
        nlRebindParamGroup(st,name,nlGetParamGroups()[NL_DEFAULT_PARAM_GROUP] ? NL_DEFAULT_PARAM_GROUP : nlGetActiveParamGroup());
        return true;
    }

    function nlRenameParamGroup(oldName, newName) {
        if (newName = (newName || "").trim(), oldName === NL_DEFAULT_PARAM_GROUP) return !1;
        if (!newName || newName === oldName) return !1;
        var st = _getNaiSettings();
        if (!st) return !1;
        var groups = nlGetParamGroups();
        if (!Object.hasOwn(groups,oldName) || groups[newName]) return false;
        groups[newName] = groups[oldName];
        delete groups[oldName];
        groups[newName].updatedAt = Date.now();
        nlRebindParamGroup(st,oldName,newName);
        return true;
    }

    function nlApplyParamGroup(name) {
        var groups = nlGetParamGroups(),
            g = groups[name];
        if (!g) return !1;
        var st = _getNaiSettings();
        if (st && st.activeParamGroup !== name) {
            st.activeParamGroup = name;
            _saveNaiSettings();
        }
        const written = nlWriteAllNaiParams(g.params);
        const selector = s.getElementById("nl-set-param-group");
        if (selector && selector.value !== name) {
            selector.value = name;
            nlRefreshVisibleParamInputs(name);
        }
        nlShowCurrentModel();
        return written;
    }

    function nlGetActiveParamGroup() {
        var st = _getNaiSettings(),
            groups = nlGetParamGroups();
        if (st && st.activeParamGroup && groups[st.activeParamGroup]) return st.activeParamGroup;
        if (groups[NL_DEFAULT_PARAM_GROUP]) return NL_DEFAULT_PARAM_GROUP;
        var keys = Object.keys(groups);
        return keys.length ? keys[0] : ""
    }

    function nlApplyPresetParams(n) {
        if (n?.naiParamsSelected) {
            nlEnsureDefaultParamGroup();
            const params = nlOwnParams(n);
            if (!params.novelaimode && n.naiModel) params.novelaimode = n.naiModel;
            return nlWriteAllNaiParams(params);
        }
        if (!n?.naiParamGroup && n?.naiModel) return nlApplyChatuNaiParams(n);
        var groupName = n && n.naiParamGroup ? n.naiParamGroup : NL_DEFAULT_PARAM_GROUP;
        return groupName && nlGetParamGroups()[groupName] ? nlApplyParamGroup(groupName) : nlApplyChatuNaiParams(n)
    }

    function nlGetParamFieldOptions(f, val) {
        var options = f.options || [];
        if (f.hostOptions || f.id === "novelaimode") try {
            var doc = window.parent && window.parent.document || s,
                host = doc.getElementById(f.id);
            host && host.options && host.options.length && (options = Array.from(host.options).map(function(o) {
                return { v: o.value, t: o.textContent || o.label || o.value }
            }))
        } catch (e) {}
        options = options.slice ? options.slice() : [];
        var hasValue = options.some(function(o) {
            return String(void 0 !== o.v ? o.v : o) === String(val)
        });
        return !hasValue && "" !== String(void 0 === val ? "" : val) && options.unshift({ v: val, t: val }), options
    }

    function nlRenderParamFieldInputs(idPrefix, params) {
        params = params || {};
        return NAI_PARAM_FIELDS.map(function(f) {
            var val = f.id in params ? params[f.id] : "";
            if (f.id === "novelaimode" && !val) val = nlCurrentModel();
            if (f.id === "novelai_size" && !val && (params.novelai_width || params.novelai_height)) val = "custom";
            if ("select" === f.type) {
                var optsHtml = nlGetParamFieldOptions(f, val).map(function(o) {
                    var ov = void 0 !== o.v ? o.v : o,
                    ot = f.id === "novelai_size" && ov === "custom" ? "自定义" : void 0 !== o.t ? o.t : o;
                    return '<option value="' + k(ov) + '"' + (String(val) === String(ov) ? " selected" : "") + ">" + k(ot) + "</option>"
                }).join("");
                return '<label style="font-size:12px;color:#566472;">' + k(f.label) + '<select class="nl-input" id="' + idPrefix + f.id + '" data-pf="' + k(f.id) + '" style="margin-top:4px;">' + optsHtml + "</select></label>"
            }
            if ("checkbox" === f.type) return '<label style="font-size:12px;color:#566472;display:flex;align-items:center;gap:6px;"><input type="checkbox" id="' + idPrefix + f.id + '" data-pf="' + k(f.id) + '"' + (nlChecked(val) ? " checked" : "") + "> " + k(f.label) + "</label>";
            return '<label style="font-size:12px;color:#566472;' + ("novelai_seed" === f.id ? "grid-column:1/-1;width:calc((100% - 10px)/2);" : "") + '">' + k(f.label) + '<input type="number" class="nl-input" id="' + idPrefix + f.id + '" data-pf="' + k(f.id) + '" value="' + k(void 0 === val ? "" : val) + '" style="margin-top:4px;"></label>'
        }).join("")
    }

    function nlReadParamFieldInputs(container, idPrefix) {
        var out = {};
        NAI_PARAM_FIELDS.forEach(function(f) {
            var el = container.querySelector("#" + idPrefix + f.id);
            el && (out[f.id] = "checkbox" === f.type ? !!el.checked : el.value)
        });
        return nlNormalizeNaiSizeParams(out)
    }

    function nlSyncParamSizeInputs(container, idPrefix) {
        if (!container) return;
        var sizeEl = container.querySelector("#" + idPrefix + "novelai_size"),
            widthEl = container.querySelector("#" + idPrefix + "novelai_width"),
            heightEl = container.querySelector("#" + idPrefix + "novelai_height"),
            m = sizeEl && String(sizeEl.value || "").match(/^(\d+)x(\d+)$/);
        m && (widthEl && (widthEl.value = m[1]), heightEl && (heightEl.value = m[2]))
    }

    function nlFillParamFieldInputs(container, idPrefix, params) {
        params = params || {};
        NAI_PARAM_FIELDS.forEach(function(f) {
            var el = container && container.querySelector("#" + idPrefix + f.id);
            el && f.id in params && ("checkbox" === f.type ? el.checked = nlChecked(params[f.id]) : el.value = params[f.id])
        })
    }

    function nlRefreshVisibleParamInputs(groupName) {
        var panel = s.getElementById(r);
        if (!panel) return;
        var groups = nlGetParamGroups(), params = groupName && groups[groupName] && groups[groupName].params || nlReadAllNaiParams(), setFields = panel.querySelector("#nl-set-param-fields"), setSel = panel.querySelector("#nl-set-param-group"), detailFields = panel.querySelector("#nl-dparam-fields"), detailSel = panel.querySelector("#nl-dparam-group");
        setFields && setSel && (!groupName || setSel.value === groupName) && nlFillParamFieldInputs(setFields, "nl-set-pf-", nlLiveParams(params));
        detailFields && detailSel && detailSel.value !== "__preset__" && (!groupName || detailSel.value === groupName) && nlFillParamFieldInputs(detailFields, "nl-dparam-pf-", params)
    }

    // Delegate once so rebuilding the 智绘姬 settings dialog never drops the binding.
    function nlOnNativeParam(ev) {
        const el = ev.target;
        if (NL_NAI_PARAM_WRITING || !el.id || !NAI_PARAM_FIELDS.some(f => f.id === el.id)) return;
        const current = nlCurrentPresetName().trim();
        const entry = current && Object.values(_getNaiSettings()?.entries || {}).find(x => x.name?.trim() === current);
        if (entry && (entry.naiParamsSelected || (!entry.naiParamGroup && entry.naiModel))) {
            if (el.id === "novelaimode") nlSyncModel(el.value, el);
            return;
        }
        const group = nlGetActiveParamGroup() || NL_DEFAULT_PARAM_GROUP;
        const old = nlGetParamGroups()[group]?.params || {};
        if (el.id === "novelaimode") {
            if (!nlSyncModel(el.value, el)) return;
            if (old.novelaimode !== el.value) nlSaveParamGroup(group, { ...old, novelaimode: el.value });
        } else {
            const params = { ...old, [el.id]: el.type === "checkbox" ? el.checked : el.value };
            if (el.id === "novelai_width" || el.id === "novelai_height") params.novelai_size = nlResolveSizeValue(params.novelai_width, params.novelai_height);
            nlSaveParamGroup(group, params);
        }
        nlRefreshVisibleParamInputs(group);
    }
    s.addEventListener("input", nlOnNativeParam, true);
    s.addEventListener("change", nlOnNativeParam, true);
    window.parent?.jQuery?.(s).on("change.nlNaiModel", "#novelaimode", ev => {
        if (!ev.originalEvent) nlOnNativeParam(ev);
    });

    function nlGetFloatingEnabled() {
        var e = _getNaiSettings();
        return !!(e && e.floatingBallEnabled)
    }

    function nlSetFloatingEnabled(e) {
        var t = _getNaiSettings();
        t && (t.floatingBallEnabled = !!e, _saveNaiSettings()), nlRefreshFloatingBall()
    }

    function nlCurrentPresetName() {
        try {
            var e = W();
            return e && (e.yusheid_novelai || "") || ""
        } catch (e) {
            return ""
        }
    }

    function nlSetFloatingBallPanelOpen(e) {
        var t = s.getElementById("nl-floating-ball-v2");
        t && (t.style.display = e ? "none" : "flex")
    }

    var nlViewportHoldHeight = 0,
        nlViewportHoldUntil = 0;

    function nlSyncViewportVars() {
        try {
            var de = s.documentElement;
            if (!de) return;
            var view = de.ownerDocument && de.ownerDocument.defaultView || window;
            var vv = view.visualViewport;
            var h = (vv && vv.height) || view.innerHeight || de.clientHeight || 0;
            var w = (vv && vv.width) || view.innerWidth || de.clientWidth || 0;
            if (nlViewportHoldHeight && Date.now() < nlViewportHoldUntil && h < nlViewportHoldHeight) h = nlViewportHoldHeight;
            else if (Date.now() >= nlViewportHoldUntil) nlViewportHoldHeight = nlViewportHoldUntil = 0;
            if (h > 0) de.style.setProperty("--nl-app-h", h + "px");
            if (w > 0) de.style.setProperty("--nl-app-w", w + "px");
        } catch (_) {}
    }

    function nlReleaseViewportAfterPrompt(e) {
        nlViewportHoldHeight = nlViewportHoldUntil = 0;
        try {
            var d = e && e.ownerDocument || s,
                root = d.documentElement,
                panel = d.getElementById(r),
                box = panel && panel.querySelector(".nl-box");
            if (root) {
                var view = root.ownerDocument && root.ownerDocument.defaultView || window;
                root.style.setProperty("--nl-app-h", (view.innerHeight || root.clientHeight || 0) + "px");
            }
            if (box) {
                box.style.transform = "translateZ(0)";
                requestAnimationFrame(function() {
                    box.style.transform = "";
                    nlSyncViewportVars()
                })
            } else nlSyncViewportVars()
        } catch (_) {
            nlSyncViewportVars()
        }
    }

    // A separate top-layer dialog also works over the transfer modal and chat.
    function nlAsk({title,message="",action="确定",danger=false,field="",value="",alternative="",notice=false}){
        const panel=s.getElementById(r);
        const dark=panel?panel.classList.contains("nl-dark"):_getNaiSettings()?.theme==="dark";
        const dialog=s.createElement("dialog");
        dialog.className="nl-question"+(dark?" nl-night":"");
        dialog.setAttribute("aria-labelledby","nl-question-title");
        dialog.innerHTML=`<style>
dialog.nl-question{--ink:#344458;--sub:#63758a;--line:#d5deea;--paper:#fcfdff;--soft:#edf2f8;--accent:#405672;--active:#fff;--warn:#b34751;position:fixed;inset:0;margin:auto;box-sizing:border-box;padding:0;width:min(368px,92vw);height:fit-content;max-height:86dvh;overflow:auto;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:20px;text-align:left;text-shadow:none;box-shadow:0 18px 64px #10233733;line-height:1.55;font-size:14px}
dialog.nl-question.nl-night{--ink:#edf3fc;--sub:#b5c4d8;--line:#425269;--paper:#222c39;--soft:#303e51;--accent:#c0d4ee;--active:#1d3147;--warn:#ef9ca4;color-scheme:dark}
dialog.nl-question::backdrop{background:#14233955;backdrop-filter:blur(3px)}
dialog.nl-question form{margin:0;padding:22px;display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
dialog.nl-question header{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:600;line-height:1.4}
dialog.nl-question .nl-symbol{display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:var(--soft);color:var(--accent)}
dialog.nl-question .nl-desc{font-size:14px;color:var(--sub);overflow-wrap:anywhere;white-space:pre-line}
dialog.nl-question .nl-error{color:var(--warn);font-size:13px;margin-top:-6px}
dialog.nl-question :is(.nl-desc,.nl-error):empty{display:none}
dialog.nl-question input{box-sizing:border-box;min-width:0;width:100%;margin:0;padding:11px 12px;border-radius:11px;font:inherit;font-size:16px;color:var(--ink);background:var(--paper);border:1px solid var(--line);text-shadow:none;box-shadow:none}
dialog.nl-question input::placeholder{color:var(--sub);opacity:.78}
dialog.nl-question input:focus{border-color:var(--accent);outline:3px solid var(--soft)}
dialog.nl-question footer{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:9px;margin-top:4px}
dialog.nl-question button{box-sizing:border-box;min-height:41px;min-width:0;width:100%;padding:8px 5px;margin:0;cursor:pointer;border-radius:11px;box-shadow:none;text-shadow:none;font:inherit;font-weight:500;color:var(--ink);background:transparent;border:1px solid var(--line)}
dialog.nl-question button[type=submit]{background:var(--accent);color:var(--active);border-color:transparent}
dialog.nl-question button.nl-danger{background:var(--warn)}
dialog.nl-question button:hover{filter:brightness(.94)}
dialog.nl-question button:active{transform:translateY(1px)}
</style><form novalidate><header><span class="nl-symbol" aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path/></svg></span><span id="nl-question-title"></span></header><div class="nl-desc" id="nl-question-hint"></div><div class="nl-error" role="alert"></div><footer></footer></form>`;
        const form=dialog.querySelector("form"),footer=form.querySelector("footer"),error=form.querySelector(".nl-error");
        form.querySelector("path").setAttribute("d",field==="url"?"M10 13a5 5 0 0 0 7 .5l4-4a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7-.5l-4 4a5 5 0 0 0 7 7l2-2":field?"M4 16L16 4q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4":"M12 3a9 9 0 1 0 .1 0 M12 8v5 M12 16v.2");
        form.querySelector("#nl-question-title").textContent=title;
        form.querySelector(".nl-desc").textContent=message;
        if(message)dialog.setAttribute("aria-describedby","nl-question-hint");
        let input;
        if(field){
            input=s.createElement("input");
            input.type=field==="url"?"url":"text";
            input.autocomplete="off";input.spellcheck=false;
            input.placeholder=field==="url"?"https://…/image.png":field;
            input.setAttribute("aria-label",title);
            input.value=value;
            input.oninput=()=>error.textContent="";
            error.before(input);
        }
        return new Promise(resolve=>{
            function end(result){
                if(!dialog.isConnected)return;
                dialog.close();
                dialog.remove();
                if(input)nlReleaseViewportAfterPrompt(panel);
                resolve(result);
            }
            function button(text,handler){
                const b=s.createElement("button");
                b.type=handler?"button":"submit";b.textContent=text;
                if(handler)b.onclick=handler;
                footer.append(b);return b;
            }
            const cancel=notice?null:button("取消",()=>end(null));
            if(alternative)button(alternative,()=>end(false));
            const ok=button(action);
            if(danger)ok.className="nl-danger";
            form.onsubmit=ev=>{
                ev.preventDefault();
                if(!input)return end(true);
                const text=input.value.trim();
                if(!text)error.textContent=field==="url"?"请粘贴图片直链":"请输入名称";
                else if(field==="url"){
                    let url;
                    try{url=new URL(text)}catch{}
                    if(!url||!/^https?:$/.test(url.protocol))error.textContent="请输入完整的 HTTP 或 HTTPS 图片链接";
                    else if(url.username||url.password)error.textContent="链接不能包含账号密码";
                }
                if(error.textContent)return input.focus();
                end(text);
            };
            dialog.oncancel=ev=>{ev.preventDefault();end(null)};
            dialog.onclick=ev=>{if(ev.target===dialog)end(null)};
            dialog.onkeydown=ev=>{
                ev.stopPropagation();
                if(ev.key==="Escape"&&!ev.isComposing){ev.preventDefault();end(null)}
            };
            s.body.append(dialog);
            (input||cancel||ok).autofocus=true;
            dialog.showModal();
            if(input)input.select();
        });
    }
    function nlName(title,value=""){
        return nlAsk({title,field:"请输入名称",value,action:value?"保存":"创建"});
    }
    function nlDelete(message){
        return nlAsk({title:"确认删除",message,action:"删除",danger:true});
    }
    async function nlOpenVibeRenameDialog(panel,current,done){
        if(!panel||!current)return;
        const name=await nlName("重命名 Vibe 组",current);
        if(name&&name!==current)await done(name);
    }

    function nlBindViewportSync() {
        nlSyncViewportVars();
        if (window.__naiLibViewportSyncBound) return;
        window.__naiLibViewportSyncBound = true;
        var run = function() {
            nlSyncViewportVars();
            try { requestAnimationFrame(nlSyncViewportVars); } catch (_) {}
        };
        try { window.addEventListener("resize", run, { passive: true }); } catch (_) { window.addEventListener("resize", run); }
        try { window.addEventListener("orientationchange", run); } catch (_) {}
        try {
            if (window.visualViewport) {
                window.visualViewport.addEventListener("resize", run);
                window.visualViewport.addEventListener("scroll", run);
            }
        } catch (_) {}
    }

    function nlOpenPresetSwitcherPanel() {
        var e = N();
        e && (nlBindViewportSync(), e.style.display = "flex", nlSetFloatingBallPanelOpen(!0), M("lib"))
    }

    function nlPositionFloatingBall(e, t, n) {
        var r = 46, a = Math.max(8, (window.innerWidth || s.documentElement.clientWidth || 360) - r - 8), i = Math.max(8, (window.innerHeight || s.documentElement.clientHeight || 640) - r - 8);
        t = Math.min(Math.max(8, t), a), n = Math.min(Math.max(8, n), i), e.style.left = t + "px", e.style.top = n + "px", e.style.right = "auto", e.style.bottom = "auto"
    }

    function nlBindFloatingDrag(e) {
        if (e._nlDragBound) return;
        e._nlDragBound = !0;
        var t = 0, n = 0, r = 0, a = 0, i = !1;
        function o(o) {
            var l = o.touches && o.touches[0] || o;
            t = l.clientX, n = l.clientY, r = e.offsetLeft || 0, a = e.offsetTop || 0, i = !1, e._nlMoved = !1
        }
        function l(o) {
            if (!t && !n) return;
            var l = o.touches && o.touches[0] || o, c = l.clientX - t, d = l.clientY - n;
            (Math.abs(c) > 4 || Math.abs(d) > 4) && (i = !0, e._nlMoved = !0), i && (nlPositionFloatingBall(e, r + c, a + d), o.cancelable && o.preventDefault())
        }
        function c() {
            if (!t && !n) return;
            if (i) {
                var r = _getNaiSettings();
                r && (r.floatingBallPos = {
                    left: e.offsetLeft || 0,
                    top: e.offsetTop || 0
                }, _saveNaiSettings())
            }
            t = n = 0, setTimeout(function() {
                e._nlMoved = !1
            }, 80)
        }
        e.addEventListener("mousedown", o), window.addEventListener("mousemove", l), window.addEventListener("mouseup", c), e.addEventListener("touchstart", o, {
            passive: !1
        }), e.addEventListener("touchmove", l, {
            passive: !1
        }), e.addEventListener("touchend", c); e.addEventListener("touchcancel",c);
        e._nlDragCleanup = function() {
            window.removeEventListener("mousemove", l);
            window.removeEventListener("mouseup", c);
            e.removeEventListener("touchmove", l);
            e.removeEventListener("touchend", c); e.removeEventListener("touchcancel",c);
        };
    }

    async function nlRefreshFloatingBall() {
        var e = s.getElementById("nl-floating-ball-v2");
        if (!nlGetFloatingEnabled()) {
            if (e) { e._nlDragCleanup && e._nlDragCleanup(); e.remove(); }
            return;
        }
        if (!e) {
            e = s.createElement("div"), e.id = "nl-floating-ball-v2", e.setAttribute("style", "position:fixed;width:46px;height:46px;border-radius:50%;z-index:99999;overflow:hidden;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.92);border:1px solid rgba(124,108,255,.55);box-shadow:0 8px 22px rgba(40,55,70,.26);cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);"), s.body.appendChild(e);
            var t = _getNaiSettings(), n = t && t.floatingBallPos;
            n && "number" == typeof n.left && "number" == typeof n.top ? nlPositionFloatingBall(e, n.left, n.top) : nlPositionFloatingBall(e, (window.innerWidth || 360) - 64, (window.innerHeight || 640) - 138);
            nlBindFloatingDrag(e); nlScenes.bindBall(e);
        }
        var settings = _getNaiSettings() || {}, customImage = settings.floatingBallImage || "", r = nlCurrentPresetName(), a = null;
        try {
            if (!customImage) a = (await I.all()).find(item => (item.name || "").trim() === (r || "").trim()) || null
        } catch (e) {}
        if (s.getElementById("nai-lib-panel-v2")?.style.display==="flex") e.style.display="none";
        e.title = r ? "打开 NAI切换助手：" + r : "打开 NAI切换助手";
        var ballImage = customImage || a && a.thumb || "";
        e.innerHTML = ballImage ? '<img src="' + k(ballImage) + '" style="width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;">' : '<div style="font-size:16px;color:#8a97a4;line-height:1;pointer-events:none;font-weight:700;">NAI</div>'
    }

    function _getChatu8Settings() {
        try {
            var ctx = window.parent && window.parent.SillyTavern && window.parent.SillyTavern.getContext && window.parent.SillyTavern.getContext();
            var ext = ctx && ctx.extensionSettings || (window.parent && window.parent.extension_settings);
            return ext && ext["st-chatu8"] || null
        } catch (e) {
            return null
        }
    }

    function _getChatu8ServerStorage() {
        var st = _getChatu8Settings();
        return st ? (st.configImageStorage && "object" == typeof st.configImageStorage || (st.configImageStorage = {}), st.configImageStorage) : null
    }

    function _shouldUseChatu8ServerStorage() {
        var st = _getChatu8Settings();
        return !!st
    }

    function _getStHeaders() {
        var w = window.parent || window;
        try {
            if ("function" == typeof w.getRequestHeaders) return w.getRequestHeaders()
        } catch (e) {}
        try {
            var ctx = w.SillyTavern && w.SillyTavern.getContext && w.SillyTavern.getContext();
            if (ctx && "function" == typeof ctx.getRequestHeaders) return ctx.getRequestHeaders()
        } catch (e) {}
        var h = { "Content-Type": "application/json" };
        try { w.token && (h.Authorization = "Bearer " + w.token) } catch (e) {}
        return h
    }

    function _utf8ToBase64(e) {
        try { return btoa(unescape(encodeURIComponent(e))) }
        catch (t) { return btoa(e) }
    }

    function _stripDataUrl(e) {
        return "string" == typeof e && e.indexOf(",") > -1 ? e.split(",").pop() : e
    }

    async function _uploadChatu8Config(e, t, n, r) {
        var body = { image: t, format: n || "png", ch_name: "chatu8_config" };
        r && (body.filename = r);
        var res = await fetch("/api/images/upload", {
            method: "POST",
            headers: _getStHeaders(),
            body: JSON.stringify(body),
            credentials: "include"
        });
        if (!res || !res.ok) throw new Error("upload failed: " + (res && res.status));
        var json = await res.json();
        if (!json || !json.path) throw new Error("upload missing path");
        const url = new URL(json.path,window.location.href);
        if (url.origin !== window.location.origin) throw Error("Vibe 存储地址异常");
        const saved=await fetch(url,{mode:"same-origin",cache:"no-store",redirect:"error"});
        if(!saved.ok)throw Error("Vibe 文件无法回读");
        const bytes=new Uint8Array(await saved.arrayBuffer()),expected=atob(t);
        if(bytes.length!==expected.length||bytes.some((v,i)=>v!==expected.charCodeAt(i)))throw Error("Vibe 数据校验失败");
        return json.path
    }

    function _getImageFormat(e) {
        var t = "string" == typeof e && e.match(/^data:image\/([^;,]+)/i);
        return t ? ("jpeg" === t[1].toLowerCase() ? "jpg" : t[1].toLowerCase()) : "png"
    }

    // Normalize only recognizable transfers. A strength or a thumbnail cannot replace an encoding.
    function nlVibeText(raw,id,stripImage=false){
        try{
            if(typeof raw==="string"&&raw.startsWith("data:"))raw=new TextDecoder().decode(Uint8Array.from(atob(raw.split(",")[1]),x=>x.charCodeAt(0)));
            const v=typeof raw==="string"?JSON.parse(raw):structuredClone(raw);
            if(v?.version!==1||!v.encodings||Array.isArray(v.encodings)||v.identifier!=null&&v.identifier!=="novelai-vibe-transfer")return "";
            let usable=false;
            for(const [key,set] of Object.entries(v.encodings)){
                if(!set||typeof set!=="object")return "";
                for(const [name,item] of Object.entries(set)){
                    const data=item?.encoding?.data??item?.encoding;
                    if(typeof data==="string"&&data.trim())usable=true;
                    else delete set[name];
                }
                if(!Object.keys(set).length)delete v.encodings[key];
            }
            if(!usable)return "";
            if(stripImage)delete v.image;
            if(v.image&&typeof v.image!=="string")return "";
            v.identifier="novelai-vibe-transfer";
            if(!v.id||typeof v.id!=="string")v.id=id;
            return JSON.stringify(v);
        }catch{return ""}
    }
    function nlVibeIds(groups){
        const ids=new Set();
        for(const g of Object.values(groups||{}))for(const slot of g.vibes||[]){
            const id=slot.vibeDataId||slot.vibe_data_id;
            if(id)ids.add(id);
        }
        return ids;
    }
    function nlTimeout(ms){
        if(typeof AbortSignal.timeout==="function")return AbortSignal.timeout(ms);
        const controller=new AbortController();
        setTimeout(()=>controller.abort(),ms);
        return controller.signal;
    }
    async function nlReadVibePath(path){
        const url=new URL(path,window.location.href);
        if(url.origin!==window.location.origin)throw Error("无效的酒馆文件路径");
        const response=await fetch(url,{cache:"no-store",mode:"same-origin",redirect:"error",signal:nlTimeout(20000)});
        if(!response.ok)throw Error("无法读取 Vibe 文件");
        return response.text();
    }
    async function _mirrorVibeImage(e, t, n, { staged } = {}) {
        var r = staged || _getChatu8ServerStorage();
        if (!r || !e || !t) return !1;
        if(r[e]?.path){
            try{if(n==="text"&&await nlReadVibePath(r[e].path)===t)return true}catch{}
            if(n==="image")try{
                const url=new URL(r[e].path,window.location.href);
                if(url.origin===window.location.origin){
                    const response=await fetch(url,{cache:"no-store",mode:"same-origin",redirect:"error",signal:nlTimeout(20000)});
                    if(response.ok && _stripDataUrl(await nlBlobDataUrl(await response.blob()))===_stripDataUrl(t))return true;
                }
            }catch{}
        }
        try {
            var a = "text" === n, i = a ? _utf8ToBase64(t) : _stripDataUrl(t), o = a ? "png" : _getImageFormat(t), l = (a ? "vibe_" : "vibe_preview_") + (r[e]?.path ? S() : e);
            r[e] = { path: await _uploadChatu8Config(e, i, o, l), date: Date.now() };
            if(a){r[e].type="text";if(nlVibeText(t,e)===t)r[e].checkedVibe=true}
            if (!staged) _saveNaiSettings();
            return !0
        } catch (a) {
            return !1
        }
    }

    async function _restoreVibeImage(e) {
        try {
            var t = _getChatu8ServerStorage(), n = t && t[e];
            if (!n) return null;
            if (n.data) return await A(e, n.data, !0), n;
            if (n.path) {
                var r = await fetch(n.path);
                if (!r || !r.ok) return n;
                if ("text" === n.type) {
                    var a = await r.text();
                    try { a.indexOf("data:") === 0 && (a = decodeURIComponent(escape(atob(a.split(",").pop())))) } catch (e) {}
                    await A(e, a, !0);
                    return Object.assign({}, n, { id: e, data: a, type: "text" })
                } else {
                    var i = await r.blob(), o = await new Promise(function(e) { var t = new FileReader; t.onloadend = function() { e(t.result) }, t.onerror = function() { e("") }, t.readAsDataURL(i) });
                    if (o) { await A(e, o, !0); return Object.assign({}, n, { id: e, data: o }) }
                }
            }
            return n
        } catch (e) {
            return null
        }
    }

    function _collectReferencedVibeImageIds() {
        var ids = {}, st = _getChatu8Settings();
        try {
            var presets = st && st.vibePresets || {};
            Object.keys(presets).forEach(function(k) {
                var v = presets[k];
                v && v.vibeDataId && (ids[v.vibeDataId] = !0);
                v && v.imageId && (ids[v.imageId] = !0)
            });
            var groups = st && st.vibeGroups || {};
            Object.keys(groups).forEach(function(k) {
                var g = groups[k];
                g && g.imageId && (ids[g.imageId] = !0);
                g && Array.isArray(g.vibes) && g.vibes.forEach(function(v) {
                    v && v.vibeDataId && (ids[v.vibeDataId] = !0)
                })
            })
        } catch (e) {}
        return ids
    }

    let nlRecovery;
    async function nlRecoverLocalVibes(server){
        const st=W(),ids=nlVibeIds(st?.vibeGroups);
        for(const v of Object.values(st?.vibePresets||{}))if(v.vibeDataId)ids.add(v.vibeDataId);
        let restored=0;
        for(const id of ids){
            const registered=server[id];
            if(registered?.path){
                // Only inspect files created by the switcher before format verification.
                if(registered.checkedVibe||!registered.path.endsWith("/vibe_"+id+".png"))continue;
                let raw;
                try{raw=await nlReadVibePath(registered.path)}catch{continue}
                const valid=nlVibeText(raw,id);
                if(!valid||registered!==server[id])continue;
                if(valid===raw)registered.checkedVibe=true;
                else if(await _mirrorVibeImage(id,valid,"text"))restored++;
                continue;
            }
            const local=await D(id).catch(()=>null);
            const text=nlVibeText(local?.data,id,true);
            if(text&&!server[id]?.path&&await _mirrorVibeImage(id,text,"text"))restored++;
        }
        if(restored)E("已恢复或修复 "+restored+" 个 Vibe 到酒馆","success");
    }
    let mirrorJob;
    function _syncVibeImageMirror() {
        return mirrorJob ||= nlMirrorVibes().finally(()=>{mirrorJob=null});
    }
    async function nlMirrorVibes() {
        try {
            var server = _getChatu8ServerStorage();
            if (!server) return;
            for (var sid of Object.keys(server)) {
                var saved = server[sid];
                if (saved && saved.data) {
                    A(sid, saved.data, !0).catch(function() {});
                    if(await _mirrorVibeImage(sid, saved.data, saved.type || (0 === String(saved.data).indexOf("data:image/") ? "image" : "text")))delete server[sid].data;
                }
            }
            var ns = _getNaiSettings();
            if (ns && ns.vibeImages && "object" == typeof ns.vibeImages) {
                Object.keys(ns.vibeImages).forEach(function(id) {
                    var saved = ns.vibeImages[id];
                    saved && saved.data && !server[id] && (server[id] = saved)
                });
                delete ns.vibeImages;
                for (var mid of Object.keys(server)) {
                    var merged = server[mid];
                    if (merged && merged.data) {
                        if(await _mirrorVibeImage(mid, merged.data, merged.type || (0 === String(merged.data).indexOf("data:image/") ? "image" : "text")))delete server[mid].data;
                    }
                }
            }
            if (ns && !ns.__vibeImagesMirrored) {
                var refs = _collectReferencedVibeImageIds();
                var oldVibeImages = await new Promise(function(resolve,reject) {
                    var req = indexedDB.open("chatu8_config_images", 2);
                    req.onupgradeneeded = function(ev) {
                        var db = ev.target.result;
                        if (!db.objectStoreNames.contains("config_images")) db.createObjectStore("config_images", { keyPath: "id" });
                    };
                    req.onsuccess = function(ev) {
                        try {
                            var db = ev.target.result;
                            var tx = db.transaction("config_images", "readonly");
                            var all = tx.objectStore("config_images").getAll(); db.close();
                            all.onsuccess = function() { resolve(all.result || []); };
                            all.onerror = function() { reject(all.error); };
                        } catch (e) { reject(e); }
                    };
                    req.onerror = function() { reject(req.error); };
                });
                for (var oldImg of oldVibeImages) {
                    if(!oldImg?.id||!oldImg.data||!refs[oldImg.id]||server[oldImg.id]?.path)continue;
                    const type=oldImg.type||(String(oldImg.data).startsWith("data:image/")?"image":"text");
                    const data=type==="text"?nlVibeText(oldImg.data,oldImg.id,true):oldImg.data;
                    if(data)await _mirrorVibeImage(oldImg.id,data,type);
                }
                ns.__vibeImagesMirrored = true;
            }
            if(ns&&W())await (nlRecovery ||= nlRecoverLocalVibes(server));
            _saveNaiSettings()
        } catch (e) {}
    }

    /* --- 从 localStorage / IndexedDB 一次性迁移旧数据 --- */
    let nlMigration;
    function nlEnsureMigration() {
        if (_naiSettingsReady || !_getNaiSettings() || !window.indexedDB) return;
        return nlMigration ||= _migrateOldData().finally(()=>{nlMigration=null});
    }
    async function _migrateOldData() {
        if (_naiSettingsReady) return;
        var ns = _getNaiSettings();
        if (!ns) return;
        /* 标记已完成迁移 */
        if (ns.__migrated) { _naiSettingsReady = true; await _syncVibeImageMirror(); await _repairMissingVibeThumbnails(); return; }

        /* 1) 迁移分类 */
        try {
            var cats = JSON.parse(localStorage.getItem("nai_lib_categories_v2"));
            if (Array.isArray(cats) && cats.length && !ns.categories?.length) ns.categories = cats;
        } catch (e) {}

        /* 2) 迁移已删除列表 */
        try {
            var del = JSON.parse(localStorage.getItem("nai_lib_deleted_chatu_v2"));
            if (Array.isArray(del)) ns.deleted = [...new Set([...(ns.deleted||[]),...del])];
        } catch (e) {}

        /* 3) 迁移主题 */
        try {
            var theme = localStorage.getItem("nai_lib_theme_v2");
            if (theme && !ns.theme) ns.theme = theme;
        } catch (e) {}

        /* 4) 迁移 IndexedDB entries */
        try {
            var oldEntries = await new Promise(function(resolve, reject) {
                var req = indexedDB.open("NAI_Prompt_Library_DB", 1);
                req.onupgradeneeded = function(ev) {
                    var db = ev.target.result;
                    if (!db.objectStoreNames.contains("entries")) db.createObjectStore("entries", { keyPath: "id" });
                };
                req.onsuccess = function(ev) {
                    try {
                        var db = ev.target.result;
                        var tx = db.transaction("entries", "readonly");
                        var all = tx.objectStore("entries").getAll();
                        all.onsuccess = function() { resolve(all.result || []); };
                        all.onerror = function() { reject(all.error); };
                    } catch (e) { reject(e); } finally { db?.close(); }
                };
                req.onerror = function() { reject(req.error); };
            });
            if (oldEntries.length) {
                ns.entries ||= {};
                const known = new Set([...Object.values(ns.entries).map(e=>e.name?.trim()),...(ns.deleted||[])]);
                oldEntries.forEach(function(entry) {
                    if (entry?.id && !(entry.id in ns.entries) && !known.has(entry.name?.trim())) { ns.entries[entry.id] = entry; known.add(entry.name?.trim()); }
                });
            }
        } catch (err) { console.warn("[NAI] 旧收藏读取失败，下次启动重试",err); return; }

        await _syncVibeImageMirror();
        await _repairMissingVibeThumbnails();

        ns.__migrated = true;
        _naiSettingsReady = true;
        _saveNaiSettings();

        /* 清除旧 localStorage（可选，不阻塞） */
        try { localStorage.removeItem("nai_lib_categories_v2"); } catch (e) {}
        try { localStorage.removeItem("nai_lib_deleted_chatu_v2"); } catch (e) {}
        try { localStorage.removeItem("nai_lib_theme_v2"); } catch (e) {}
    }
    /* ===== 持久化存储层结束 ===== */

    let c = null,
        d = [],
        p = "__all__",
        u = "",
        v = "grid",
        b = !1,
        g = new Set;

    // Keep the original strength while an artist-specific override is active.
    function nlApplyStrengths(group, overrides = {}) {
        for (const slot of group?.vibes || []) {
            if (slot._nlOverride != null && Number.isFinite(slot._nlBase)) slot.strength = slot._nlBase;
            delete slot._nlBase;
            delete slot._nlOverride;
            const strength = overrides?.[slot.vibeDataId];
            if (Number.isFinite(strength)) {
                slot._nlBase = slot.strength ?? .6;
                slot._nlOverride = slot.strength = strength;
            }
        }
    }
    function applyPresetVibeBinding(e) {
        var t = W(),
            n = re() || {};
        if (!t) return;
        var r = !!(e?.vibeEnabled && e.vibeGroup && n[e.vibeGroup]?.vibes?.length),
            a = r ? e.vibeGroup : "";
        if(e?.vibeEnabled&&!r)E("绑定的 Vibe 组不存在或为空，本次不使用 Vibe","warning");
        for (const group of Object.values(n)) nlApplyStrengths(group);
        t.enableVibeGroupTransfer = r && a ? "true" : "false";
        if (a) {
            nlApplyStrengths(n[a], e.vibeStrengths);

            ie(a);
        } else {
            X();
            oeRecordNativeStrengthSnapshot(t.vibeGroupId);
        }
        try {
            var o = window.parent && window.parent.document || s,
                l = window.parent && (window.parent.jQuery || window.parent.$),
                c = o.getElementById("enableVibeGroupTransfer");
            c && (c.checked = r, l ? l(c).prop("checked", r).trigger("change") : c.dispatchEvent(new Event("change", {
                bubbles: !0
            })))
        } catch (e) {}
    }

    function nlNormalizePresetContent(e) {
        return (e || "").replace(/\r\n?/g, "\n").trim()
    }

    function nlFindDuplicatePresetContent(e, t, n) {
        if (!t) return null;
        var r = nlNormalizePresetContent(t.positive),
            a = nlNormalizePresetContent(t.negative);
        if (!r && !a) return null;
        for (var i = 0; i < (e || []).length; i++) {
            var o = e[i];
            if (!o || n && o.id === n) continue;
            if (nlNormalizePresetContent(o.positive) === r && nlNormalizePresetContent(o.negative) === a) return o
        }
        return null
    }

    async function oeGetActivePresetRecord() {
        try {
            var t = W(),
                n = t && (t.yusheid_novelai || "").trim();
            if (!n) return null;
            return (await I.all()).filter(function(e) {
                return (e.name || "").trim() === n
            })[0] || null
        } catch (e) {
            return null
        }
    }

    function oeSyncGroupToActivePreset(e) {
        (async function() {
            try {
                var t = await oeGetActivePresetRecord();
                t && (t.vibeGroup = e, t.vibeStrengths = {}, await I.put(t), oeRefreshDetailVibeViews(e))
            } catch (e) {}
        })()
    }

    function oeToggleVibeFromLib(e) {
        oeSyncEnabled(e);
        (async function() {
            try {
                var t = await oeGetActivePresetRecord();
                t && (t.vibeEnabled = e, e && !t.vibeGroup && (t.vibeGroup = oe), await I.put(t));
                var n = s.getElementById(r),
                    a = n && n.querySelector("#nl-dvibe-enable");
                if (!t || a?.closest(".nl-detail")?._nlEntry?.id !== t.id) return;
                a && a.checked !== e && (a.checked = e, a.dispatchEvent(new Event("change", {
                    bubbles: !0
                })))
            } catch (e) {}
        })()
    }

    function nlLegacyChatuParams(entry) {
        if (!entry) return {};
        const params = {};
        const keys = {
            novelaimode: "naiModel", UCP_novelai: "naiNegativeQualityPreset",
            novelai_straight_alpha: "naiStraightAlpha", novelai_sampler: "naiSampler",
            novelai_steps: "naiSteps", nai3Scale: "naiPromptGuidance", cfg_rescale: "naiPromptGuidanceRescale"
        };
        for (const [id,key] of Object.entries(keys)) {
            if (entry[key] != null) params[id] = entry[key];
        }
        return params;
    }

    function nlApplyChatuNaiParams(entry) {
        return !!entry && nlWriteAllNaiParams(nlLegacyChatuParams(entry));
    }

    function nlOwnParams(entry) {
        return { ...nlLegacyChatuParams(entry), ...entry.naiParams };
    }

    function applyPresetEntry(n, options) {
        if (!W()) return void E("未检测到智绘姬（st-chatu8）", "error");
        const e = (n.name || "").trim();
        if (!e) return void E("该收藏没有名称", "warning");
        oePollNativeVibeStrengths();
        Y(e, n.positive || "", n.negative || "");
        nlApplyPresetParams(n);
        const t = function(e) {
            var t = W();
            if (!t) return !1;
            t.yusheid_novelai = e;
            var n = t.yushe && t.yushe[e] || {};
            X();
            try {
                var r = window.parent && window.parent.document || s,
                    a = window.parent && (window.parent.jQuery || window.parent.$),
                    i = r.getElementById("yusheid_novelai");
                return i && (i.value = e, a && a(i).val(e)), [{
                    id: "fixedPrompt_novelai",
                    val: n.fixedPrompt || ""
                }, {
                    id: "fixedPrompt_end_novelai",
                    val: n.fixedPrompt_end || ""
                }, {
                    id: "negativePrompt_novelai",
                    val: n.negativePrompt || ""
                }].forEach(function(e) {
                    var t = r.getElementById(e.id);
                    t && (t.value = e.val, a ? a(t).val(e.val).trigger("input").trigger("change") : (t.dispatchEvent(new Event("input", {
                        bubbles: !0
                    })), t.dispatchEvent(new Event("change", {
                        bubbles: !0
                    }))))
                }), !0
            } catch (e) {}
            return !1
        }(e);
        applyPresetVibeBinding(n), async function() {
            var silent = options && options.silent;
            silent || (t ? E("已设为当前预设「" + e + "」", "success") : E("已写入预设，请在智绘姬面板确认", "info")), nlRefreshFloatingBall(), silent || R(!1)
        }()
    }

    function autoClassify(pos, neg) {
        var text = ((pos || "") + " " + (neg || "")).toLowerCase();

        function hasKeyword(w) {
            var escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            if (/^[a-z0-9]+$/.test(w)) {
                return new RegExp("(^|[^a-z0-9])" + escaped + "($|[^a-z0-9])").test(text)
            }
            return text.indexOf(w) !== -1
        }

        var gufengArtists = [
            "kang_yiqian", "yao_san_ge_ling", "shang fa", "nixiaozi",
            "richu_de_xiao_taiyang", "gou_haihaihaihai", "zengzhi zhixu", "ibuki satsuki"
        ];
        var RR = {
            "古风": ["hanfu", "qipao", "ancient china", "guzhuang", "tang dynasty", "han dynasty", "song dynasty", "ming dynasty", "chinese clothes", "chinese dress", "chinese robe", "chinese style", "traditional chinese", "wuxia", "xianxia", "taoist", "jade hairpin", "hairpin", "folding fan", "bamboo forest", "lotus", "ink painting", "oriental"].concat(gufengArtists),
            "西幻": ["fantasy", "elf", "knight", "armor", "medieval", "magic", "dragon", "wizard", "dwarf"],
            "现代": ["modern", "city", "street", "casual", "urban", "jacket", "jeans", "office", "school uniform"],
            "科幻": ["sci-fi", "scifi", "cyberpunk", "mecha", "spaceship", "futuristic", "neon", "android", "robot"],
            "二次元": ["anime", "anime style", "cel shading", "moe", "chibi", "illustration"],
            "写实": ["realistic", "photorealistic", "photo", "dslr", "raw photo", "8k", "realism"]
        };
        var strongGufeng = ["hanfu", "ancient china", "guzhuang", "tang dynasty", "han dynasty", "song dynasty", "ming dynasty", "chinese clothes", "chinese dress", "chinese robe", "traditional chinese", "wuxia", "xianxia"].concat(gufengArtists).some(hasKeyword);
        var hits = [];
        for (var k in RR) {
            if (RR[k].some(hasKeyword)) hits.push(k)
        }
        if (strongGufeng && hits.indexOf("古风") >= 0) {
            var westernOnly = ["elf", "knight", "dragon", "wizard", "dwarf", "medieval"];
            var hasWesternOnly = westernOnly.some(hasKeyword);
            if (!hasWesternOnly) hits = hits.filter(function(k) {
                return k !== "西幻"
            })
        }
        return hits.length ? hits : ["未分类"]
    }

    function f() {
        var ns = _getNaiSettings();
        if (ns && Array.isArray(ns.categories) && ns.categories.length) return ns.categories;
        try {
            const e = JSON.parse(localStorage.getItem(i));
            if (Array.isArray(e) && e.length) return e
        } catch (e) {}
        return l.slice()
    }

    function m(e) {
        var ns = _getNaiSettings();
        if (ns) {
            ns.categories = e;
            _saveNaiSettings();
        }
        try {
            localStorage.setItem(i, JSON.stringify(e))
        } catch (e) {}
    }

    function x(e) {
        if (!(e = (e || "").trim())) return !1;
        const t = f();
        return !(t.indexOf(e) >= 0) && (t.push(e), m(t), !0)
    }

    function h(e) {
        var t = e.category;
        return Array.isArray(t) && t.length ? t : "string" == typeof t && t.trim() ? [t.trim()] : ["未分类"]
    }

    function y() {
        var ns = _getNaiSettings();
        if (ns && Array.isArray(ns.deleted)) return ns.deleted;
        try {
            const e = JSON.parse(localStorage.getItem(o));
            if (Array.isArray(e)) return e
        } catch (e) {}
        return []
    }

    function w(e) {
        if (!(e = (e || "").trim())) return;
        const t = y();
        if (t.indexOf(e) < 0) {
            t.push(e);
            var ns = _getNaiSettings();
            if (ns) {
                ns.deleted = t;
                _saveNaiSettings();
            }
            try {
                localStorage.setItem(o, JSON.stringify(t))
            } catch (e) {}
        }
    }

    function k(e) {
        if ("string" != typeof e) e = String(e ?? "");
        const t = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&#34;",
            "'": "&#39;"
        };
        return e.replace(/[&<>"']/g, e => t[e])
    }

    function E(t, n, autoHideMs) {
        try {
            if (window.toastr) {
                var toast = (toastr[n] || toastr.info)(t);
                if (autoHideMs > 0) setTimeout(function() {
                    try {
                        if (toast && toast.fadeOut) toast.fadeOut();
                        else if (toast && toast.remove) toast.remove()
                    } catch (e) {}
                }, autoHideMs);
                return toast
            }
        } catch (e) {}
        console.log("[" + e + "] " + t)
    }

    function S() {
        return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function(e) {
            const t = 16 * Math.random() | 0;
            return ("x" === e ? t : 3 & t | 8).toString(16)
        })
    }

    function L() {
        /* 保留旧 IndexedDB 打开函数仅供迁移使用，运行时不再依赖 */
        return new Promise((e, t) => {
            const n = indexedDB.open("NAI_Prompt_Library_DB", 1);
            n.onupgradeneeded = e => {
                const t = e.target.result;
                t.objectStoreNames.contains(a) || t.createObjectStore(a, {
                    keyPath: "id"
                })
            }, n.onsuccess = t => e(t.target.result), n.onerror = e => t(e.target.error)
        })
    }
    const I = {
            async put(e) {
                var ns = _getNaiSettings();
                if (ns) {
                    if (!ns.entries || typeof ns.entries !== "object") ns.entries = {};
                if (Array.isArray(ns.deleted) && ns.deleted.includes(e.name?.trim())) ns.deleted = ns.deleted.filter(name=>name!==e.name.trim());
                    ns.entries[e.id] = e;
                    _saveNaiSettings();
                } else {
                    const t = await L();
                    return new Promise((n, r) => {
                        const i = t.transaction(a, "readwrite"); t.close();
                        i.objectStore(a).put(e), i.oncomplete = () => n(), i.onerror = e => r(e.target.error)
                    })
                }
            },
            async all() {
                var ns = _getNaiSettings();
                if (ns && ns.entries && typeof ns.entries === "object") {
                    return Object.values(ns.entries);
                }
                const e = await L();
                return new Promise((t, n) => {
                    const r = e.transaction(a, "readonly").objectStore(a).getAll(); e.close();
                    r.onsuccess = () => t(r.result || []), r.onerror = e => n(e.target.error)
                })
            },
            async get(e) {
                var ns = _getNaiSettings();
                if (ns && ns.entries && ns.entries[e]) {
                    return ns.entries[e];
                }
            if (ns?.__migrated) return undefined;
                const t = await L();
                return new Promise((n, r) => {
                    const i = t.transaction(a, "readonly").objectStore(a).get(e); t.close();
                    i.onsuccess = () => n(i.result), i.onerror = e => r(e.target.error)
                })
            },
            async del(e) {
                const old = await I.get(e);
                var ns = _getNaiSettings();
                if (ns && ns.entries) {
                    delete ns.entries[e];
                for (const pool of ns.randomArtistPools || []) if(Array.isArray(pool.items)) pool.items = pool.items.filter(id=>id!==e);
                if (ns.randomArtistLastId === e) delete ns.randomArtistLastId;
                    _saveNaiSettings();
                } else {
                    const t = await L();
                    await new Promise((n, r) => {
                        const i = t.transaction(a, "readwrite"); t.close();
                        i.objectStore(a).delete(e), i.oncomplete = () => n(), i.onerror = e => r(e.target.error)
                    })
                }
                await nlDiscardOriginal(old && old.originalKey);
            }
        },
        j = "config_images";

    function q() {
        return new Promise((e, t) => {
            const n = indexedDB.open("chatu8_config_images", 2);
            n.onupgradeneeded = e => {
                const t = e.target.result;
                t.objectStoreNames.contains(j) || t.createObjectStore(j, {
                    keyPath: "id"
                })
            }, n.onsuccess = t => e(t.target.result), n.onerror = e => t(e.target.error)
        })
    }

    function _() {
        return "cfgimg_" + S()
    }
    // Publish references only once all uploads and the local transaction succeed.
    async function nlCommitVibes(rows) {
        if (!rows.length) return;
        const live = _getChatu8ServerStorage();
        if (!live) throw Error("无法连接智绘姬的 Vibe 存储");
        const staged = Object.create(null), previous = new Map();
        for (const {id,data,type} of rows) {
            if (previous.has(id)) throw Error("迁移包中有重复的 Vibe 编号");
            previous.set(id,live[id]);
            staged[id]=live[id];
            if (!await _mirrorVibeImage(id,data,type,{ staged })) throw Error("Vibe 上传或校验失败，请检查酒馆存储后重试");
        }
        const db = await q();
        try {
            if (live!==_getChatu8ServerStorage() || rows.some(({id})=>live[id]!==previous.get(id)))
                throw Error("Vibe 存储已更改，请重试");
            await new Promise((resolve,reject)=>{
                const tx=db.transaction(j,"readwrite");
                tx.oncomplete=resolve;
                tx.onabort=()=>reject(tx.error || Error("Vibe 本地保存失败"));
                try {
                    const store=tx.objectStore(j);
                    for(const row of rows)store.put({...row,date:Date.now()});
                } catch(err) {tx.abort();reject(err)}
            });
            Object.assign(live,staged);
            _saveNaiSettings();
        } finally {db.close?.()}
    }

    async function A(e, t, n, r) {
        const a = await q();
        return new Promise((i, o) => {
            const l = a.transaction(j, "readwrite"); a.close?.();
            l.objectStore(j).put({
                id: e,
                data: t,
                type: r || (String(t).startsWith("data:image/") ? "image" : "text"),
                date: Date.now()
            });
            l.oncomplete = async () => {
                if(n || !_shouldUseChatu8ServerStorage())return i(false);
                try {i(await _mirrorVibeImage(e,t,r))}
                catch(err){o(err)}
            };
            l.onabort = () => o(l.error || Error("Vibe 本地存储失败"))
        })
    }
    async function D(e) {
        const t = await q(),
            n = await new Promise((n, r) => {
                const a = t.transaction(j, "readonly").objectStore(j).get(e); t.close();
                a.onsuccess = () => n(a.result), a.onerror = e => r(e.target.error)
            });
        return n || await _restoreVibeImage(e)
    }

    function nlExportTextImage(text) {
        var canvas = s.createElement("canvas"),
            ctx = canvas.getContext("2d"),
            value = String(text || "未命名").trim() || "未命名";
        if (!ctx || !canvas.toDataURL) throw new Error("当前环境不支持生成占位图片");
        var maxWidth = 960,
            lines = [],
            current = "";
        canvas.width = 1200, canvas.height = 800;
        ctx.fillStyle = "#ffffff", ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#000000", ctx.textAlign = "center", ctx.textBaseline = "middle";
        ctx.font = '600 56px sans-serif';
        value.split(/\r?\n/).forEach(function(paragraph) {
            Array.from(paragraph || " ").forEach(function(ch) {
                var next = current + ch;
                if (current && ctx.measureText(next).width > maxWidth) lines.push(current), current = ch;
                else current = next
            });
            current && (lines.push(current), current = "")
        });
        lines.length || lines.push("未命名");
        if (lines.length > 5) lines = lines.slice(0, 5), lines[4] = lines[4].replace(/.{1,3}$/, "…");
        var lineHeight = 76,
            startY = canvas.height / 2 - (lines.length - 1) * lineHeight / 2;
        lines.forEach(function(line, index) { ctx.fillText(line, canvas.width / 2, startY + index * lineHeight, maxWidth) });
        return canvas.toDataURL("image/png")
    }

    function nlExportImageExtension(dataUrl) {
        var match = String(dataUrl || "").match(/^data:image\/([a-zA-Z0-9.+-]+)[;,]/),
            type = match && match[1] ? match[1].toLowerCase() : "image";
        return type === "jpeg" ? "jpg" : type === "svg+xml" ? "svg" : type.replace(/[^a-z0-9]/g, "") || "image"
    }
    var nlPendingExportFile = null;

    function nlZipCrc32(bytes) {
        var crc = -1;
        for (var i = 0; i < bytes.length; i++) {
            crc ^= bytes[i];
            for (var bit = 0; bit < 8; bit++) crc = crc >>> 1 ^ (crc & 1 ? 3988292384 : 0)
        }
        return (crc ^ -1) >>> 0
    }

    function nlZipUint16(value) {
        return new Uint8Array([value & 255, value >>> 8 & 255])
    }

    function nlZipUint32(value) {
        return new Uint8Array([value & 255, value >>> 8 & 255, value >>> 16 & 255, value >>> 24 & 255])
    }

    async function nlCreateSingleFileZip(filename, text) {
        var encoder = new TextEncoder,
            nameBytes = encoder.encode(filename),
            source = encoder.encode(text),
            compressed = source,
            method = 0;
        if ("CompressionStream" in window) try {
            var stream = new Blob([source]).stream().pipeThrough(new CompressionStream("deflate-raw"));
            compressed = new Uint8Array(await new Response(stream).arrayBuffer());
            method = 8
        } catch (e) {}
        var now = new Date,
            dosTime = (now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() / 2) & 65535,
            dosDate = (Math.max(1980, now.getFullYear()) - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate()) & 65535,
            crc = nlZipCrc32(source),
            localHeader = new Blob([
                nlZipUint32(67324752), nlZipUint16(20), nlZipUint16(2048), nlZipUint16(method),
                nlZipUint16(dosTime), nlZipUint16(dosDate), nlZipUint32(crc),
                nlZipUint32(compressed.length), nlZipUint32(source.length),
                nlZipUint16(nameBytes.length), nlZipUint16(0), nameBytes
            ]),
            centralHeader = new Blob([
                nlZipUint32(33639248), nlZipUint16(20), nlZipUint16(20), nlZipUint16(2048),
                nlZipUint16(method), nlZipUint16(dosTime), nlZipUint16(dosDate), nlZipUint32(crc),
                nlZipUint32(compressed.length), nlZipUint32(source.length),
                nlZipUint16(nameBytes.length), nlZipUint16(0), nlZipUint16(0), nlZipUint16(0),
                nlZipUint16(0), nlZipUint32(0), nlZipUint32(0), nameBytes
            ]),
            centralOffset = localHeader.size + compressed.length,
            end = new Blob([
                nlZipUint32(101010256), nlZipUint16(0), nlZipUint16(0), nlZipUint16(1),
                nlZipUint16(1), nlZipUint32(centralHeader.size), nlZipUint32(centralOffset), nlZipUint16(0)
            ]);
        return new Blob([localHeader, compressed, centralHeader, end], { type: "application/zip" })
    }

    async function nlDownloadExportFile(name, content, mimeType, preferSystemSave) {
        var blob = content instanceof Blob ? content : new Blob([content], { type: mimeType || "application/octet-stream" }),
            file = null;
        nlPendingExportFile = { name: name, blob: blob, mimeType: blob.type, expires: Date.now() + 120000 };
        try { file = new File([blob], name, { type: blob.type }) } catch (e) {}
        if (preferSystemSave) {
            try {
                if (window.showSaveFilePicker) {
                    var handle = await window.showSaveFilePicker({
                        suggestedName: name,
                        types: [{ description: "ZIP 压缩包", accept: { "application/zip": [".zip"] } }]
                    }), writable = await handle.createWritable();
                    await writable.write(blob);
                    await writable.close();
                    nlPendingExportFile = null;
                    return "saved"
                }
            } catch (e) {
                if (e && "AbortError" === e.name) throw new Error("已取消保存")
            }
            try {
                if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                    await navigator.share({ files: [file], title: "NAI 画廊导出", text: "请选择保存到文件或发送到其他应用" });
                    nlPendingExportFile = null;
                    return "shared"
                }
            } catch (e) {
                if (e && "AbortError" === e.name) throw new Error("已取消保存或分享")
            }
        }
        var url = URL.createObjectURL(blob),
            a = s.createElement("a");
        a.href = url;
        a.download = name;
        a.rel = "noopener";
        a.style.display = "none";
        s.body.appendChild(a);
        a.click();
        setTimeout(function() { a.remove(); URL.revokeObjectURL(url) }, 10000);
        return "download"
    }

    async function nlRunGalleryExport(btn) {
        if (btn && btn.disabled) return;
        if (nlPendingExportFile && nlPendingExportFile.expires > Date.now()) {
            var pending = nlPendingExportFile;
            if (btn) {
                btn.disabled = !0;
                btn.textContent = "正在打开保存..."
            }
            try {
                var mode = await nlDownloadExportFile(pending.name, pending.blob, pending.mimeType, !0);
                E(("shared" === mode ? "已打开系统保存/分享面板" : "saved" === mode ? "文件已保存" : "已再次请求浏览器下载") + "：" + pending.name, "success", 5000)
            } catch (err) {
                E("保存失败：" + (err && err.message || err), "error", 5000)
            } finally {
                if (btn) {
                    btn.disabled = !1;
                    btn.textContent = nlPendingExportFile ? "再次点击保存" : "一键导出"
                }
            }
            return
        }
        nlPendingExportFile = null;
        var oldText = btn && btn.textContent,
            result = null;
        if (btn) {
            btn.disabled = !0;
            btn.textContent = "正在导出...";
            btn.setAttribute("aria-busy", "true")
        }
        E("正在整理收藏、图片和 Vibe 数据，通常需要 5–30 秒，请稍候", "info");
        await new Promise(function(resolve) { setTimeout(resolve, 50) });
        try {
            result = await nlExportGalleryPackage();
            return result
        } catch (err) {
            E("导出失败：" + (err && err.message || err), "error", 5000);
            throw err
        } finally {
            if (btn) {
                btn.disabled = !1;
                btn.textContent = result && "download" === result.saveMode && nlPendingExportFile ? "再次点击保存" : oldText || "一键导出";
                btn.title = nlPendingExportFile ? "如果没有自动下载，请再次点击打开系统保存" : "一键导出";
                btn.removeAttribute("aria-busy")
            }
        }
    }

    function nlBlobDataUrl(blob){
        return new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onload=()=>resolve(reader.result);
            reader.onerror=()=>reject(reader.error);
            reader.readAsDataURL(blob);
        });
    }
    // Only read images referenced by the switcher and saved in the account.
    async function nlAccountVibeImages(pkg){
        const refs=new Set(pkg.vibes.map(v=>v.image_id));
        for(const g of pkg.vibe_groups){refs.add(g.image_id);refs.add(g.cover_image_id)}
        const storage=_getChatu8ServerStorage()||{},images=[];
        for(const id of refs){
            if(!id||!Object.hasOwn(storage,id))continue;
            const saved=storage[id];
            if(!saved||saved.type==="text")continue;
            let data=saved.data;
            if(!data&&saved.path){
                const url=new URL(saved.path,document.baseURI);
                if(url.origin!==location.origin||!/^https?:$/.test(url.protocol))continue;
                const res=await fetch(url,{mode:"same-origin",redirect:"error"});
                if(!res.ok)throw Error("无法读取酒馆中的 Vibe 图片，请检查文件后重试");
                data=await nlBlobDataUrl(await res.blob());
            }
            if(data&&/^data:image\//i.test(data))images.push({id,data});
        }
        return images;
    }
    // Older test packages may contain original files. New exports never read browser originals.
    function nlRestoreFile(item){
        const type=/^image\/(png|jpe?g|gif|webp|avif|bmp|jfif)$/i.test(item.type)?item.type:"application/octet-stream";
        const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(item.base64):Uint8Array.from(atob(item.base64),c=>c.charCodeAt(0));
        if(!bytes.length)throw Error("迁移包内的原图为空");
        return new File([bytes],item.name||"original",{type,lastModified:item.modified||Date.now()});
    }
    async function nlExportGalleryPackage(cloud=false) {
        await nlEnsureMigration();
        const savedEntries=_getNaiSettings()?.entries;
        var entries = savedEntries && typeof savedEntries==="object" ? Object.values(savedEntries) :
                (await I.all()).map(({thumb,originalFile,...entry})=>entry),
            st = W() || {},
            vibePresets = st.vibePresets || {},
            vibeGroups = st.vibeGroups || {},
            vibeMap = Object.create(null),
            missingVibeIds = Object.create(null);
        const sources=Object.entries(vibePresets).filter(([,v])=>v?.vibeDataId);
        const named=new Set(sources.map(([,v])=>v.vibeDataId));
        for(const id of nlVibeIds(vibeGroups))if(!named.has(id))sources.push(["",{vibeDataId:id}]);
        for (const [name,vp] of sources) {
            const id=vp.vibeDataId,saved=st.configImageStorage?.[id];
            let text=nlVibeText(saved?.data,id);
            if(!text&&saved?.path)try{text=nlVibeText(await nlReadVibePath(saved.path),id)}catch{}
            if(!text)text=nlVibeText((await D(id).catch(()=>null))?.data,id,true);
            if(!text)missingVibeIds[id]=true;
            vibeMap[id] = {
                id: vp.vibeDataId,
                name: name,
                referenceOnly: !named.has(id),
                model: vp.model || "",
                strength: "number" == typeof vp.strength ? vp.strength : .6,
                thumbnail: vp.thumbnail || "",
                imageId: vp.imageId || null,
                data: text,
                type: "text"
            }
        }
        var gallery = entries.map(function(ent) {
            var refs = [];
            if (ent.vibeEnabled && ent.vibeGroup && vibeGroups[ent.vibeGroup] && Array.isArray(vibeGroups[ent.vibeGroup].vibes)) {
                refs = vibeGroups[ent.vibeGroup].vibes.map(function(slot) {
                    var slotId = slot.vibeDataId || slot.vibe_data_id || "",
                        v = vibeMap[slotId];
                    if (!v && slotId) missingVibeIds[slotId] = true;
                    return v ? { id: v.id, vibe_data_id: v.id, name: v.name, strength: "number" == typeof (ent.vibeStrengths || {})[v.id] ? ent.vibeStrengths[v.id] : slot.strength, data: v.data, type: v.type, thumbnail: v.thumbnail } : null
                }).filter(Boolean)
            }
            var collectionId = String(ent.id || S()),
                promptId = "prompt_" + collectionId,
                imageId = "image_" + collectionId,
                vibeGroupId = ent.vibeEnabled && ent.vibeGroup ? "vibe_group_" + ent.vibeGroup : "",
                image = ent.thumb || nlExportTextImage(ent.name || "未命名");
            return {
                id: collectionId,
                collection_id: collectionId,
                image_id: imageId,
                prompt_id: promptId,
                title: ent.name || "未命名",
                category: ["本地导入"],
                positive_prompt: ent.positive || "",
                negative_prompt: ent.negative || "",
                params: ent.naiParams || {},
                image: image,
                image_data_url: image,
                image_type: ent.thumb ? "data_url" : "generated_png_data_url",
                image_mime: (image.match(/^data:(image\/[a-zA-Z0-9.+-]+)/) || [null, "image/" + nlExportImageExtension(image)])[1],
                image_filename: collectionId + "." + nlExportImageExtension(image),
                image_generated: !ent.thumb,
                vibe_refs: refs,
                vibe_group: ent.vibeEnabled ? ent.vibeGroup || "" : "",
                vibe_group_id: vibeGroupId
            }
        });
        var standalone = entries.filter(function(ent) { return !ent.thumb }).map(function(ent) { return ent.id }),
            pkg = {
                format: "nai-preset-switcher-gallery-export",
                version: 1,
                exportedAt: new Date().toISOString(),
                source: "nai-preset-switcher",
                category: "本地导入",
                collections: gallery.map(function(x) {
                    return { id: x.collection_id, title: x.title, image_id: x.image_id, prompt_id: x.prompt_id, image_filename: x.image_filename, vibe_group_id: x.vibe_group_id }
                }),
                gallery: gallery,
                images: gallery.map(function(x) { return { id: x.image_id, collection_id: x.collection_id, prompt_id: x.prompt_id, filename: x.image_filename, mime: x.image_mime, data_url: x.image_data_url, generated: !!x.image_generated } }),
                prompts: gallery.map(function(x) { return { id: x.prompt_id, collection_id: x.collection_id, title: x.title, category: ["本地导入"], positive_prompt: x.positive_prompt, negative_prompt: x.negative_prompt, params: x.params, vibe_refs: x.vibe_refs, vibe_group_id: x.vibe_group_id } }),
                vibes: Object.keys(vibeMap).map(function(id) {
                    var v = vibeMap[id];
                    return { id: v.id, name: v.name, referenceOnly:v.referenceOnly, model: v.model, strength: v.strength, image_id: v.imageId, thumbnail: v.thumbnail, data: v.data, type: v.type, missing: !v.data }
                }),
                vibe_groups: Object.keys(vibeGroups).map(function(name) {
                    var group = vibeGroups[name] || {};
                    return {
                        id: "vibe_group_" + name,
                        image_id: group.imageId || null,
                        cover_image_id: group.coverImageId || null,
                        name: name,
                        vibes: (Array.isArray(group.vibes) ? group.vibes : []).map(function(slot) {
                            return {
                                vibe_data_id: slot.vibeDataId || slot.vibe_data_id || "",
                                strength: "number" == typeof slot.strength ? (slot._nlBase ?? slot.strength) : null
                            }
                        }).filter(function(slot) { return !!slot.vibe_data_id })
                    }
                }),
                generated_placeholder_ids: standalone,
                missing_vibe_ids: Object.keys(missingVibeIds),
                switcher_entries: entries.map(({originalKey,originalFile,...entry})=>entry),
                switcher_settings: (function() {
                    var ns = _getNaiSettings() || {};
                    return {
                        categories: f(),
                        paramGroups: ns.paramGroups || {},
                        randomArtistEnabled: !!ns.randomArtistEnabled,
                        randomArtistPoolId: ns.randomArtistPoolId || "all",
                        randomArtistPools: ns.randomArtistPools || [],
                        randomVibeEnabled: !!ns.randomVibeEnabled,
                        randomVibePoolId: ns.randomVibePoolId || "all",
                        randomVibePools: ns.randomVibePools || [],
                        floatingBallImage: ns.floatingBallImage || ""
                    }
                })(),
                import_notes: ["images.data_url 为离线导入图片内容", "image_id、prompt_id、collection_id 和 vibe_data_id 用于保持引用关系"]
            };
        const extras={trail:await nlScenes.trail.backupRows(),vibe_images:await nlAccountVibeImages(pkg)};
        if (cloud) {
            if(pkg.missing_vibe_ids.length&&!await nlAsk({title:"部分 Vibe 无法读取",message:"有 "+pkg.missing_vibe_ids.length+" 个 Vibe 缺少有效数据，接收端会跳过无法恢复的分组。可改用原浏览器重新导出。",action:"继续导出"}))return null;
            // The switcher imports these collections directly. Omit duplicate gallery representations.
            const {format,version,exportedAt,switcher_entries,switcher_settings,vibes,vibe_groups}=pkg;
            if (!extras.trail.length&&!switcher_settings.floatingBallImage&&!switcher_entries.length&&!vibes.length&&!vibe_groups.length&&!Object.keys(switcher_settings.paramGroups).length) throw Error("没有可上传的内容");
            return nlCreateSingleFileZip("nai-transfer.json",JSON.stringify({format,version,exportedAt,switcher_entries,switcher_settings,vibes,vibe_groups,...extras}));
        }
        Object.assign(pkg,extras);
        var baseName = "nai-gallery-local-import-" + Date.now(),
            jsonFilename = baseName + ".json",
            filename = baseName + ".zip",
            zipBlob = await nlCreateSingleFileZip(jsonFilename, JSON.stringify(pkg)),
            saveMode = await nlDownloadExportFile(filename, zipBlob, "application/zip"),
            saveText = "shared" === saveMode ? "已打开系统保存/分享面板" : "saved" === saveMode ? "文件已保存" : "已请求浏览器下载";
        E(saveText + "：" + filename + "；解压后包含 1 个 JSON 文件；包含 " + gallery.length + " 个收藏、" + Object.keys(vibeMap).length + " 个 Vibe" + (Object.keys(missingVibeIds).length ? "；有 " + Object.keys(missingVibeIds).length + " 个 Vibe 数据缺失" : ""), Object.keys(missingVibeIds).length ? "warning" : "success", 5000);
        return { filename: filename, count: gallery.length, vibeCount: Object.keys(vibeMap).length, saveMode: saveMode }
    }

    // Only ciphertext, a lookup digest and a temporary lease leave this browser.
    const NL_RELAY = "https://nai-transfer.lucia-tteok.workers.dev";
    // Keep only the most recent ticket in memory, never in synced settings.
    let nlLastTicket=null, nlTransferBusy=false;
    const NL_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    const nlHex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
    const nlRandom = n => crypto.getRandomValues(new Uint8Array(n));
    async function nlTicket(input) {
        const code = input == null ? Array.from(nlRandom(26),b=>NL_ALPHABET[b&31]).join("")
            : input.toUpperCase().replace(/[\s-]/g,"").replace(/O/g,"0").replace(/[IL]/g,"1");
        if(code.length!==26 || [...code].some(c=>!NL_ALPHABET.includes(c)))throw Error("请输入完整的 26 位取件码");
        const digest = async purpose => crypto.subtle.digest("SHA-256",new TextEncoder().encode("nai-v1/"+purpose+"/"+code));
        const id = nlHex(new Uint8Array(await digest("lookup")));
        const key = await crypto.subtle.importKey("raw",await digest("key"),"AES-GCM",false,["encrypt","decrypt"]);
        return {code,id,key,lease:nlHex(nlRandom(16))};
    }
    async function nlRelayRequest(op,ticket,body) {
        const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),180000);
        try {
            const res=await fetch(NL_RELAY+"/"+op,{method:"POST",body,credentials:"omit",referrerPolicy:"no-referrer",
                redirect:"error",cache:"no-store",signal:controller.signal,
                headers:{"Content-Type":"application/octet-stream","X-Transfer":ticket.id,"X-Lease":ticket.lease}});
            if(!res.ok)throw Error(({404:"取件码有误，或文件已取走、过期或删除",409:"另一台设备正在取件，请稍后重试",
                413:"文件超过 50 MB，请用本地导出",429:"该 IP 今天已上传 3 次，北京时间零点重置",507:"中转空间已满，请稍后重试"})[res.status]||"中转服务暂不可用");
            return op==="get" ? new Uint8Array(await res.arrayBuffer()) : Number(res.headers.get("X-Expires"));
        }catch(err){
            if(err instanceof TypeError || err.name==="AbortError")throw Error("未能连接中转服务，请检查网络后重试");
            throw err;
        }finally{clearTimeout(timeout)}
    }
    function nlMountTransfer(panel) {
        const actions=panel.querySelector("#nl-transfer-actions");
        if(!actions)return;
        const fileInput=panel.querySelector("#nl-package-file");
        const chooser=s.createElement("div");
        chooser.id="nl-transfer-choices";
        chooser.style.cssText="grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;display:none";
        chooser.innerHTML='<button type="button" class="nl-btn ghost" data-local></button><button type="button" class="nl-btn ghost" data-cloud></button>';
        const local=chooser.querySelector("[data-local]"),cloud=chooser.querySelector("[data-cloud]");
        const triggers=[...actions.querySelectorAll("button")];
        const box=s.createElement("div");
        box.style.cssText="font-size:13px;line-height:1.65";
        box.hidden=true;
        box.innerHTML='<div data-tip></div><input class="nl-input" style="margin:8px 0;font-size:16px;width:100%;box-sizing:border-box" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="粘贴取件码" aria-label="取件码" maxlength="56"><div class="nl-btnrow"><button type="button" class="nl-btn" data-main></button><button type="button" class="nl-btn ghost" data-extra></button><button type="button" class="nl-btn ghost" data-close>收起</button></div><div role="status" style="overflow-wrap:anywhere"></div>';
        const dialog=s.createElement("dialog");
        dialog.id="nl-transfer-dialog";
        dialog.setAttribute("aria-labelledby","nl-transfer-heading");
        dialog.innerHTML=`<style>
            #nl-transfer-dialog{position:fixed;inset:0;margin:auto;width:min(360px,91vw);height:fit-content;max-height:85dvh;overflow:auto;box-sizing:border-box;padding:0;border:1px solid #8393aa40;border-radius:20px;background:#fcfdff;color:#344458;box-shadow:0 16px 60px #10233730;text-shadow:none}
            #nl-transfer-dialog::backdrop{background:#14233955;backdrop-filter:blur(3px)}
            .nl-dark #nl-transfer-dialog{background:#222c39;color:#edf3fc}
            #nl-transfer-dialog [hidden],#nl-transfer-dialog:not([open]){display:none!important}
            #nl-transfer-dialog button{min-height:42px;min-width:0;cursor:pointer}
            #nl-transfer-dialog [data-dismiss]{display:block;width:100%;border:0;box-shadow:none;background:transparent;color:inherit;font-size:14px;margin-top:10px}
            #nl-transfer-dialog .nl-btnrow{flex-wrap:wrap;gap:8px}
            #nl-transfer-dialog [role=status]:not(:empty){margin-top:10px}
        </style><div style="padding:22px 20px 10px">
          <div id="nl-transfer-heading" style="font-size:17px;font-weight:600;text-align:center;margin-bottom:18px"></div>
          <button type="button" data-dismiss>取消</button>
        </div>`;
        const heading=dialog.querySelector("#nl-transfer-heading"),dismiss=dialog.querySelector("[data-dismiss]");
        dismiss.before(chooser,box);
        actions.parentElement.append(dialog);
        const field=box.querySelector("input"),tip=box.querySelector("[data-tip]"),status=box.querySelector('[role="status"]');
        const main=box.querySelector("[data-main]"),extra=box.querySelector("[data-extra]");
        let last=null,mode="";
        function show(next){
            if(nlLastTicket?.expires<=Date.now())nlLastTicket=null;
            last=nlLastTicket;
            if(next==="code"&&!last)next="send";
            mode=next;box.hidden=false;status.textContent="";
            heading.textContent=({receive:"输入取件码",send:"云端导出",code:"取件码",done:"云端中转"})[next];
            box.querySelector("[data-close]").hidden=next==="done";
            dismiss.textContent=next==="done"||next==="code"?"关闭":"取消";
            field.hidden=next==="send"||next==="done";
            field.readOnly=next==="code";field.value=next==="code"?last.code:"";
            extra.hidden=next!=="code"&&!(last&&next==="send");
            extra.textContent=next==="code"?"提前销毁":"查看上次取件码";
            main.hidden=next==="done";
            main.textContent=next==="send"?"确认上传":next==="code"?"复制取件码":"取件并导入";
            tip.textContent=next==="send"?"迁移包包含酒馆保存的图片和足迹（含聊天段落），不含仅保存在浏览器的图片。上传前会在本地加密。每个 IP 每天 3 次，单包 50 MB，最多保留 72 小时。"
                :next==="code"?"请复制并妥善保存，离开页面后无法找回。有效至 "+new Date(last.expires).toLocaleString()
                :next==="receive"?"仅使用可信来源的取件码。确认导入后自动删除云端文件，取消可重试。":"";
            if(next==="receive")field.focus();
        }
        let current=null;
        function choose(trigger){
            current=trigger;
            nlPendingExportFile=null;
            local.removeAttribute("title");
            box.hidden=true;
            chooser.style.display=trigger?"grid":"none";
            for(const b of triggers)b.setAttribute("aria-expanded",String(b===trigger));
            if(!trigger){
                field.value="";
                if(dialog.open)dialog.close();
                return;
            }
            const importing=trigger.id==="nl-package-import";
            heading.textContent=importing?"选择导入方式":"选择导出方式";
            dismiss.textContent="取消";
            local.textContent=importing?"本地导入":"本地导出";
            cloud.textContent=importing?"云端导入":"云端导出";
            cloud.dataset.cloud=importing?"receive":"send";
            if(!dialog.open)dialog.showModal();
            local.focus();
        }
        const close=()=>{if(!nlTransferBusy&&!local.disabled)choose(null)};
        dismiss.onclick=close;
        dialog.oncancel=ev=>{ev.preventDefault();close()};
        dialog.onclick=ev=>{if(ev.target===dialog)close()};
        dialog.onkeydown=ev=>{
            if(ev.key==="Escape"){ev.preventDefault();ev.stopPropagation();close()}
            if(ev.key==="Enter"&&ev.target===field&&!ev.isComposing){ev.preventDefault();main.click()}
        };
        for(const b of triggers){
            b.type="button";
            b.setAttribute("aria-haspopup","dialog");
            b.setAttribute("aria-controls",dialog.id);
            b.setAttribute("aria-expanded","false");
            b.onclick=()=>{
                if(nlTransferBusy)return E("正在处理中，请稍候","info");
                choose(current===b?null:b);
            };
        }
        local.onclick=async()=>{
            if(cloud.dataset.cloud==="receive"){
                choose(null);
                fileInput.click();
                return;
            }
            for(const b of [...triggers,cloud,dismiss])b.disabled=true;
            try{await nlRunGalleryExport(local)}
            catch{} // nlRunGalleryExport displays the error.
            finally{
                for(const b of [...triggers,cloud,dismiss])b.disabled=false;
                if(nlPendingExportFile)dismiss.textContent="完成";
                else choose(null);
            }
        };
        cloud.onclick=()=>{
            chooser.style.display="none";
            show(cloud.dataset.cloud);
        };
        const back=box.querySelector("[data-close]");
        back.textContent="返回";
        back.onclick=()=>choose(current);
        async function run(fn){
            if(nlTransferBusy)return;
            if(!window.crypto?.subtle){status.textContent="云端中转需要 HTTPS 或 localhost，请使用安全地址打开酒馆";return}
            nlTransferBusy=true;
            const buttons=[...triggers,dismiss,...box.querySelectorAll("button")];
            buttons.forEach(b=>b.disabled=true);
            try{await fn()}catch(err){status.textContent=err.message||"操作失败，请重试"}
            finally{nlTransferBusy=false;buttons.forEach(b=>b.disabled=false)}
        }
        extra.onclick=()=>run(async()=>{
            if(mode==="send")return show("code");
            if(!await nlDelete("立即删除这个云端迁移包？"))return;
            await nlRelayRequest("delete",await nlTicket(last.code));
            nlLastTicket=null;show("done");status.textContent="云端文件已删除";
        });
        main.onclick=()=>{
            if(mode==="code"){field.select();V(field.value);return}
            run(async()=>{
                if(mode==="send"){
                    status.textContent="正在打包并加密…";
                    const blob=await nlExportGalleryPackage(true);
                    if(!blob){status.textContent="已取消上传";return}
                    if(blob.size+28>50000000)throw Error("迁移包超过 50 MB，请用本地导出");
                    const t=await nlTicket(),iv=nlRandom(12);
                    const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},t.key,await blob.arrayBuffer());
                    status.textContent="正在上传…";
                    const expires=await nlRelayRequest("put",t,new Blob([iv,encrypted]));
                    nlLastTicket={code:t.code,expires};show("code");
                    if(!box.isConnected)E("上传成功，回到「上传云端」可查看上次取件码","success");
                    return;
                }
                const t=await nlTicket(field.value);
                status.textContent="正在取件并校验…";
                let imported=false,received=false,partial="";
                try{
                    const packet=await nlRelayRequest("get",t);
                    received=true;
                    const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:packet.slice(0,12)},t.key,packet.subarray(12))
                        .catch(()=>{throw Error("文件校验失败，请重试")});
                    const result=await nlImportGalleryPackage(new File([data],"nai-transfer.zip"));
                    if(!result){status.textContent="已取消，文件仍保留在云端";return}
                    partial=result.warning||"";
                    imported=true;
                }finally{
                    if(received&&!imported)await nlRelayRequest("release",t).catch(()=>{});
                }
                show("done");status.textContent="已导入，正在清理云端文件…";
                try{
                    await nlRelayRequest("ack",t);
                    if(nlLastTicket?.code===t.code)nlLastTicket=null;
                    status.textContent=partial?"已导入可用内容，云端文件已删除。"+partial:"导入成功，云端文件已删除";
                }catch{status.textContent="已导入，未能确认云端删除，请在上传端提前销毁或等待过期"}
                dialog.addEventListener("close",()=>{B();nlRefreshFloatingBall()},{once:true});R(false);
            });
        };
    }

    async function nlReadGalleryImportFile(file) {
        var bytes = new Uint8Array(await file.arrayBuffer()), text = "";
        if (/\.json$/i.test(file.name || "") || 123 === bytes[0]) text = new TextDecoder("utf-8").decode(bytes);
        else {
            if (!(80 === bytes[0] && 75 === bytes[1] && 3 === bytes[2] && 4 === bytes[3])) throw new Error("请选择本插件导出的 ZIP 或 JSON 文件");
            var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), method = view.getUint16(8, !0), packedSize = view.getUint32(18, !0), nameLength = view.getUint16(26, !0), extraLength = view.getUint16(28, !0), start = 30 + nameLength + extraLength, packed = bytes.slice(start, start + packedSize), raw = packed;
            if (8 === method) {
                if (!("DecompressionStream" in window)) throw new Error("当前浏览器不支持解压，请先解压 ZIP 后选择其中的 JSON");
                raw = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer())
            } else if (0 !== method) throw new Error("不支持此 ZIP 压缩方式，请选择本插件直接导出的文件");
            text = new TextDecoder("utf-8").decode(raw)
        }
        var pkg = JSON.parse(text);
        if (!pkg || "nai-preset-switcher-gallery-export" !== pkg.format) throw new Error("文件不是 NAI切换助手导出包");
        return pkg
    }

    function nlValidateTransfer(pkg, entries) {
        const checkKey = key => {
            if (typeof key !== "string" || !key.trim() || key.trim() in Object.prototype || /[\x00-\x1f]/.test(key)) throw Error("迁移包名称或编号无效");
        };
        const image = src => {
            if (src == null || src === "") return;
            if (typeof src !== "string" || !/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,[a-z0-9+/\s]+=*$/i.test(src)) throw Error("迁移包中含不受支持的图片，请使用内嵌图片");
        };
        const settings = pkg.switcher_settings || {};
        image(settings.floatingBallImage);
        for (const name of Object.keys(settings.paramGroups || {})) checkKey(name);
        for (const pools of [settings.randomArtistPools,settings.randomVibePools]) {
            if (pools == null) continue;
            if (!Array.isArray(pools)) throw Error("随机分组格式错误");
            for (const pool of pools) {
                if(!pool || typeof pool!=="object") throw Error("随机分组格式错误");
                if (pool.id != null) checkKey(pool.id);
                if (!Array.isArray(pool.items)) throw Error("随机分组内容错误");
                pool.items.forEach(checkKey);
            }
        }
        for (const entry of entries) {
            if(entry.id != null) checkKey(entry.id);
            checkKey(entry.name);
            image(entry.thumb);
            if(entry.vibeGroup) checkKey(entry.vibeGroup);
            entry.vibeEnabled = nlChecked(entry.vibeEnabled) && !!entry.vibeGroup;
        }
        for (const v of pkg.vibes || []) {checkKey(v.id);if(v.name)checkKey(v.name);image(v.thumbnail)}
        for (const group of pkg.vibe_groups || []) {
            checkKey(group.name);
            for(const slot of group.vibes || [])checkKey(slot.vibeDataId||slot.vibe_data_id);
        }
        for (const item of pkg.vibe_images || []) {checkKey(item.id);image(item.data)}
        for (const item of pkg.trail || []) image(item.thumb);
    }

    async function nlImportGalleryPackage(file) {
        await nlEnsureMigration();
        var pkg = await nlReadGalleryImportFile(file), oldEntries = await I.all(), byName = Object.create(null), byId = Object.create(null);
        const isRecord = x => x !== null && typeof x === "object" && !Array.isArray(x);
        const rows = (items,key) => {
            if (!Array.isArray(items) || !items.every(isRecord)) throw Error("迁移包中的 "+key+" 列表格式错误");
            return items;
        };
        for(const key of ["switcher_entries","gallery","vibes","vibe_groups","vibe_images","trail","originals"]) {
            if(pkg[key]!=null)rows(pkg[key],key);
        }
        if (pkg.switcher_settings!=null && !isRecord(pkg.switcher_settings)) throw Error("迁移包中的设置格式错误");
        let skipped=0;
        const keep = value => {
            if(value!=null && typeof value!=="string")throw Error("迁移包中的名称或编号格式错误");
            if(value?.trim())return true;
            skipped++;return false;
        };
        const skipGroups = new Set();
        for (const group of pkg.vibe_groups || []) {
            const hadSlots = group.vibes?.length;
            group.vibes=rows(group.vibes??[],"Vibe 组成员").filter(slot=>keep(slot.vibeDataId||slot.vibe_data_id));
            if (hadSlots && !group.vibes.length) skipGroups.add(group.name);
        }
        oldEntries.forEach(function(ent) { byName[(ent.name || "").trim()] = ent; byId[ent.id] = ent });
        var sourceEntries = Array.isArray(pkg.switcher_entries) && pkg.switcher_entries.length ? pkg.switcher_entries : (pkg.gallery || []).map(function(item) {
            return {
                id: item.collection_id || item.id || S(), name: item.title || "未命名",
                category: Array.isArray(item.category) && item.category.length ? item.category : ["本地导入"],
                positive: item.positive_prompt || "", negative: item.negative_prompt || "",
                naiParams: item.params || {}, thumb: item.image_generated ? "" : item.image_data_url || item.image || "",
                vibeEnabled: !!item.vibe_group, vibeGroup: item.vibe_group || "", source: "迁移导入", createdAt: Date.now()
            }
        });
        sourceEntries = sourceEntries.filter(entry=>keep(entry.name));
        nlValidateTransfer(pkg,sourceEntries);
        const currentSt = W() || {};
        const ready=new Map(),missing=new Set();
        const conflicts=sourceEntries.filter(ent=>byName[ent.name.trim()]).length;
        for(const v of pkg.vibes||[]){
            if(!v?.id||typeof v.id!=="string"||v.id in Object.prototype)throw Error("Vibe 编号无效");
            const text=nlVibeText(v.data,v.id);
            if(text)ready.set(v.id,text);
            else missing.add(v.id);
        }
        for(const id of nlVibeIds(pkg.vibe_groups))if(!ready.has(id))missing.add(id);
        for(const id of missing){
            const saved=currentSt.configImageStorage?.[id];
            let text=nlVibeText(saved?.data,id);
            if(!text&&saved?.path)try{text=nlVibeText(await nlReadVibePath(saved.path),id)}catch{}
            if(!text)text=nlVibeText((await D(id).catch(()=>null))?.data,id,true);
            if(text){ready.set(id,text);missing.delete(id)}
        }
        for(const g of pkg.vibe_groups||[])if((g.vibes||[]).some(slot=>!ready.has(slot.vibeDataId||slot.vibe_data_id)))skipGroups.add(g.name);
        const validGroups=new Set((pkg.vibe_groups||[]).map(g=>g.name));
        for(const e of sourceEntries)if(e.vibeEnabled&&(!e.vibeGroup||!validGroups.has(e.vibeGroup)&&!currentSt.vibeGroups?.[e.vibeGroup]))skipGroups.add(e.vibeGroup);
        const skippedNames=[...skipGroups].filter(Boolean).slice(0,4).join("、");
        const warning=(skipped?"\n已忽略 "+skipped+" 条空名称或空编号记录。":"")+(missing.size||skipGroups.size?"\n将跳过 "+missing.size+" 个无效 Vibe 和 "+skipGroups.size+" 个无法恢复的分组。相关收藏保留原有绑定，新收藏不启用这些组。"+(skippedNames?"\n涉及分组："+skippedNames+(skipGroups.size>4?" 等":""):""):"");
        const vibeNameOf = v => (v.name && v.name.trim()) || ("导入 Vibe " + v.id.slice(0, 8));
        const validVibes=(pkg.vibes||[]).filter(v=>ready.has(v.id)&&!v.referenceOnly);
        const keptGroups=(pkg.vibe_groups||[]).filter(g=>!skipGroups.has(g.name)&&(g.vibes?.length||!currentSt.vibeGroups?.[g.name]?.vibes?.length));
        const vibeCount=validVibes.length,groupCount=keptGroups.length;
        const vibeConflicts=validVibes.filter(v=>Object.hasOwn(currentSt.vibePresets||{},vibeNameOf(v))).length;
        const groupConflicts=keptGroups.filter(g=>Object.hasOwn(currentSt.vibeGroups||{},g.name)).length;
        const usedData=new Set([...validVibes.map(v=>v.id),...nlVibeIds(keptGroups)]);
        const usedImages=new Set([...validVibes.map(v=>v.image_id),...keptGroups.flatMap(g=>[g.image_id,g.cover_image_id])]);
        if(skipped&&!sourceEntries.length&&!groupCount&&!vibeCount&&!pkg.trail?.length)throw Error("迁移包没有可导入的有效内容");
        if(!sourceEntries.length&&!vibeCount&&!groupCount&&!pkg.trail?.length&&warning&&!pkg.switcher_settings)throw Error("没有可恢复的 Vibe 数据，请检查原始文件");
        const originals=new Map(),trail=pkg.trail??[];
        if(!Array.isArray(trail)||!trail.every(nlScenes.trail.validBackup))throw Error("足迹格式不正确");
        const ids=new Set(sourceEntries.map(e=>e.id));
        for(const item of pkg.originals??[]){
            if(!ids.has(item.id)||originals.has(item.id)||typeof item.base64!=="string")throw Error("原图数据不正确");
            originals.set(item.id,item);
        }
        const images=pkg.vibe_images??[];
        const refs=new Set((pkg.vibes||[]).map(v=>v.image_id));
        for(const g of pkg.vibe_groups||[]){refs.add(g.image_id);refs.add(g.cover_image_id)}
        if(!Array.isArray(images)||images.some(x=>!x?.id||typeof x.id!=="string"||!refs.has(x.id)||x.id in Object.prototype||typeof x.data!=="string"||!/^data:image\//i.test(x.data)))throw Error("Vibe 图片格式不正确");
        const uploads=new Map();
        for(const item of images)if(usedImages.has(item.id)){
            if(uploads.has(item.id)&&uploads.get(item.id)!==item.data)throw Error("同一 Vibe 图片编号有不同内容");
            uploads.set(item.id,item.data);
        }
        const extraInfo=(originals.size?"、"+originals.size+" 张原图":"")+(trail.length?"、"+trail.length+" 条足迹数据（合并到当前账号并同步）":"");
        const incoming=pkg.switcher_settings||{}, local=_getNaiSettings()||{};
        const replace=[];
        if(Object.keys(incoming.paramGroups||{}).some(name=>local.paramGroups?.[name])) replace.push("同名参数组");
        for(const type of ["randomArtist","randomVibe"]) {
            if(Object.keys(incoming).some(k=>k.startsWith(type)) && (local[type+"Enabled"]||local[type+"Pools"]?.length)) replace.push(type==="randomArtist"?"随机画师设置":"随机 Vibe 设置");
        }
        if("floatingBallImage" in incoming && local.floatingBallImage && local.floatingBallImage!==incoming.floatingBallImage) replace.push("悬浮球图片");
        if(sourceEntries.some(e=>{const old=byName[e.name.trim()];return old?.originalKey&&(old.thumb!==e.thumb||originals.has(e.id))})) replace.push("同名收藏的旧原图");
        const overwrite=replace.length?"\n以下内容将被替换或清空："+replace.join("、")+"。":"";
        if (!await nlAsk({title:"确认导入",action:"导入",message:"将导入 " + sourceEntries.length + " 个画师串、" + vibeCount + " 个 Vibe、" + groupCount + " 个 Vibe 组"+extraInfo+"。" + (conflicts || vibeConflicts || groupConflicts ? "\n同名内容将覆盖：画师串 " + conflicts + "、Vibe " + vibeConflicts + "、Vibe 组 " + groupConflicts + "。" : "") + overwrite + warning + "\n是否继续？"})) return null;
        var st = W();
        if (!st && (usedData.size || vibeCount || groupCount)) throw new Error("未检测到智绘姬，无法恢复 Vibe 数据");
        if (st) {
            st.vibePresets || (st.vibePresets = {}), st.vibeGroups || (st.vibeGroups = {});
            await nlCommitVibes([
                ...Array.from(uploads,([id,data])=>({id,data,type:"image"})),
                ...Array.from(ready).filter(([id])=>usedData.has(id)).map(([id,data])=>({id,data,type:"text"}))
            ]);
            for (const vibe of validVibes) {
                var vibeName = vibeNameOf(vibe);
                st.vibePresets[vibeName] = { vibeDataId: vibe.id, model: vibe.model || "", strength: "number" == typeof vibe.strength ? vibe.strength : .6, thumbnail: vibe.thumbnail || "", imageId: vibe.image_id || null }
            }
            keptGroups.forEach(function(group) {
                if (!group.vibes?.length && st.vibeGroups[group.name]?.vibes?.length) return;
                st.vibeGroups[group.name] = { vibes: (group.vibes || []).map(function(slot) { return { vibeDataId: slot.vibe_data_id || slot.vibeDataId || "", strength: "number" == typeof slot.strength ? slot.strength : .6 } }).filter(function(slot) { return !!slot.vibeDataId }), imageId: group.image_id||null, coverImageId: group.cover_image_id||null, createdAt: Date.now(), updatedAt: Date.now() }
            });
            X()
        }
        var importedEntryIdMap = Object.create(null);
        for (var ent of sourceEntries) {
            if (!ent || !(ent.name || "").trim()) continue;
            var originalEntryId = ent.id, existing = byName[(ent.name || "").trim()], restored = Object.assign({}, ent);
            restored.id = existing ? existing.id : restored.id && !byId[restored.id] ? restored.id : S();
            originalEntryId && (importedEntryIdMap[originalEntryId] = restored.id);
            restored.source = restored.source || "迁移导入";
            restored.createdAt = restored.createdAt || Date.now();
            delete restored.originalKey;
            if(restored.vibeEnabled&&skipGroups.has(restored.vibeGroup)){
                restored.vibeEnabled=!!existing?.vibeEnabled;
                restored.vibeGroup=existing?.vibeGroup||"";
                restored.vibeStrengths=existing?.vibeStrengths||{};
            }
            const original=originals.get(originalEntryId);
            if(original){
                restored=await nlSavePicture(restored,existing,nlRestoreFile(original),true);
            }else{
                if(existing && existing.thumb===restored.thumb && existing.originalKey) restored.originalKey=existing.originalKey;
                await I.put(restored);
                if(existing && existing.originalKey && !restored.originalKey) await nlDiscardOriginal(existing.originalKey);
            }
            byName[restored.name.trim()] = restored;
            byId[restored.id] = restored;
            st && Y(restored.name, restored.positive || "", restored.negative || "")
        }
        var settings = pkg.switcher_settings || {}, ns = _getNaiSettings();
        if (ns) {
            if (Array.isArray(settings.categories)) m(Array.from(new Set(f().concat(settings.categories))));
            if (settings.paramGroups && "object" == typeof settings.paramGroups) ns.paramGroups = Object.assign(Object.create(null), ns.paramGroups || {}, settings.paramGroups);
            ["randomArtistEnabled", "randomArtistPoolId", "randomArtistPools", "randomVibeEnabled", "randomVibePoolId", "randomVibePools", "floatingBallImage"].forEach(function(key) { if (void 0 !== settings[key]) ns[key] = settings[key] });
            Array.isArray(settings.randomArtistPools) && ns.randomArtistPools.forEach(function(pool){ pool.items = (pool.items || []).map(function(id){ return importedEntryIdMap[id] || id }) });
            _saveNaiSettings()
        }
        if (st) {
            const activeName = nlCurrentPresetName().trim();
            const activeEntry = activeName && byName[activeName];
            const artistImported = activeEntry && sourceEntries.some(entry=>entry.name.trim()===activeName);
            const bindingImported = activeEntry?.vibeEnabled && keptGroups.some(g=>g.name===activeEntry.vibeGroup);
            if (artistImported || bindingImported) applyPresetVibeBinding(activeEntry);
            else if (keptGroups.some(g=>g.name===st.vibeGroupId)) oeRecordNativeStrengthSnapshot(st.vibeGroupId);
        }
        await _repairMissingVibeThumbnails();
        if(trail.length)await nlScenes.trail.restore(trail,importedEntryIdMap);
        E("导入完成：" + sourceEntries.length + " 个画师串、" + vibeCount + " 个 Vibe、" + groupCount + " 个 Vibe 组"+extraInfo+warning, warning?"warning":"success", 5000);
        return { entries: sourceEntries.length, vibes: vibeCount, groups: groupCount, warning }
    }
    async function z(e) {
        const t = await q();
        await new Promise((n, r) => {
            const a = t.transaction(j, "readwrite"); t.close();
            a.objectStore(j).delete(e), a.oncomplete = () => n(), a.onerror = e => r(e.target.error)
        })
        const storage=_getChatu8ServerStorage(); if(storage) delete storage[e];
    }

    function P(e) {
        try {
            return new TextDecoder("utf-8").decode(e)
        } catch (t) {
            let n = "";
            for (let t = 0; t < e.length; t++) n += String.fromCharCode(e[t]);
            return n
        }
    }

    function O(e) {
        const t = e.data;
        if ("tEXt" === e.type) {
            let e = t.indexOf(0);
            return e < 0 && (e = t.length), {
                key: P(t.subarray(0, e)),
                value: P(t.subarray(e + 1))
            }
        }
        if ("iTXt" === e.type) {
            let e = 0,
                n = t.indexOf(0, e);
            const r = P(t.subarray(e, n));
            e = n + 1;
            const a = t[e];
            e += 2;
            let i = t.indexOf(0, e);
            return e = i + 1, i = t.indexOf(0, e), e = i + 1, 1 === a ? {
                key: r,
                value: ""
            } : {
                key: r,
                value: P(t.subarray(e))
            }
        }
        return null
    }

    function nlParsedModelName(e) {
        var raw = String(e.model || e.model_name || e.modelName || e.source_model || e.source || "").trim(), low = raw.toLowerCase().replace(/[_. ]+/g, "-");
        if (!raw) return "";
        if (low.indexOf("nai-diffusion-") >= 0) {
            var exact = low.match(/nai-diffusion-(?:5-(?:full|curated)|4-5-(?:full|curated)|4-(?:full|curated-preview)|3)/);
            if (exact) return exact[0]
        }
        if (/v?4-?5.*curated/.test(low)) return "nai-diffusion-4-5-curated";
        if (/v?4-?5.*full/.test(low) || /diffusion-v?4-?5/.test(low)) return "nai-diffusion-4-5-full";
        if (/v?5.*curated/.test(low)) return "nai-diffusion-5-curated";
        if (/v?5.*full/.test(low) || /diffusion-v?5/.test(low)) return "nai-diffusion-5-full";
        if (/v?4.*curated/.test(low)) return "nai-diffusion-4-curated-preview";
        if (/v?4.*full/.test(low) || /diffusion-v?4/.test(low)) return "nai-diffusion-4-full";
        if (/v?3|diffusion-3/.test(low)) return "nai-diffusion-3";
        return raw
    }

    function nlParsedImageParams(e) {
        var out = {}, put = function(id, value) { null !== value && void 0 !== value && "" !== value && (out[id] = value) };
        put("novelaimode", nlParsedModelName(e));
        put("novelai_sampler", e.sampler);
        put("Schedule", e.noise_schedule || e.scheduler);
        put("novelai_width", e.width);
        put("novelai_height", e.height);
        e.width && e.height && put("novelai_size", e.width + "x" + e.height);
        put("novelai_steps", e.steps);
        put("novelai_seed", e.seed);
        put("nai3Scale", null != e.scale ? e.scale : e.cfg_scale);
        put("cfg_rescale", e.cfg_rescale);
        null != e.sm && put("sm", !!e.sm);
        null != (e.sm_dyn ?? e.dyn) && put("dyn", !!(e.sm_dyn ?? e.dyn));
        null != (e.skip_cfg_above_sigma ?? e.variety_boost) && put("nai3Variety", !!(e.skip_cfg_above_sigma ?? e.variety_boost));
        null != (e.dynamic_thresholding ?? e.decrisper) && put("nai3Deceisp", !!(e.dynamic_thresholding ?? e.decrisper));
        return out
    }

    function nlParsedImageVibes(e) {
        var cached = Array.isArray(e.reference_image_multiple_cached) ? e.reference_image_multiple_cached : [], raw = Array.isArray(e.reference_image_multiple) ? e.reference_image_multiple : [], strengths = Array.isArray(e.reference_strength_multiple) ? e.reference_strength_multiple : [], infos = Array.isArray(e.reference_information_extracted_multiple) ? e.reference_information_extracted_multiple : [];
        var source = cached.length ? cached : raw, count = Math.max(source.length, strengths.length, infos.length);
        return Array.from({ length: count }, function(_, index) {
            var item = source[index];
            var data = "string" == typeof item ? item : item && (item.data || item.encoding || item.image) || "";
            if (typeof data !== "string" || /^(?:data:image\/|iVBORw0KGgo|\/9j\/|R0lGOD|UklGR.{6}XRUJQ)/i.test(data.trim())) data = "";
            return { data: data, available: !!data, rawImage: !cached.length, strength: "number" == typeof strengths[index] ? strengths[index] : .6, information: "number" == typeof infos[index] ? infos[index] : item && item.params && "number" == typeof item.params.information_extracted ? item.params.information_extracted : 1 }
        })
    }

    function G(e, sourceName) {
        var meta = e.parameters && "object" == typeof e.parameters ? Object.assign({}, e, e.parameters) : Object.assign({}, e);
        sourceName && !meta.source && (meta.source = sourceName);
        let t = meta.prompt || "",
            n = meta.uc || meta.negative_prompt || "";
        var positiveCaption = meta.v4_prompt && meta.v4_prompt.caption, negativeCaption = meta.v4_negative_prompt && meta.v4_negative_prompt.caption;
        positiveCaption && "string" == typeof positiveCaption.base_caption && (t = positiveCaption.base_caption);
        negativeCaption && "string" == typeof negativeCaption.base_caption && (n = negativeCaption.base_caption);
        return {
            positive: t,
            negative: n,
            metadata: meta,
            parsedParams: nlParsedImageParams(meta),
            parsedVibes: nlParsedImageVibes(meta)
        }
    }
    // Keep previews sharp on high-density screens without syncing full-size images.
    async function nlEncodePreview(img) {
        const width=img.naturalWidth, height=img.naturalHeight;
        if (!width || !height) return "";
        const canvas=s.createElement("canvas");
        const ctx=canvas.getContext("2d");
        const encode=(type,quality)=>new Promise(resolve=>canvas.toBlob(resolve,type,quality));
        let blob;
        for (const [edge,quality] of [[960,.89],[848,.83],[720,.78]]) {
            const scale=Math.min(1,edge/Math.max(width,height));
            canvas.width=Math.max(1,Math.round(width*scale));
            canvas.height=Math.max(1,Math.round(height*scale));
            ctx.imageSmoothingEnabled=true;
            ctx.imageSmoothingQuality="high";
            ctx.drawImage(img,0,0,canvas.width,canvas.height);
            blob=await encode("image/webp",quality);
            if (!blob || blob.type!=="image/webp") blob=await encode("image/jpeg",quality);
            if (blob && blob.size<=128*1024) break;
        }
        if (!blob) throw new Error("无法生成预览图");
        return nlBlobDataUrl(blob);
    }
    async function C(e) {
        const t = URL.createObjectURL(e);
        try {
            const e = await new Promise((e, n) => {
                const r = new Image;
                r.onload = () => e(r), r.onerror = n, r.src = t
            });
            return await nlEncodePreview(e)
        } catch (e) {
            return ""
        } finally {
            URL.revokeObjectURL(t)
        }
    }
    async function T(e) {
        let t = null;
        const n = function(e) {
            const t = new DataView(e),
                n = new Uint8Array(e),
                r = [137, 80, 78, 71, 13, 10, 26, 10];
            for (let e = 0; e < 8; e++)
                if (n[e] !== r[e]) return null;
            let a = 8;
            const i = [];
            for (; a + 12 <= n.length;) {
                const e = t.getUint32(a),
                    r = P(n.subarray(a + 4, a + 8)),
                    o = a + 8,
                    l = n.subarray(o, o + e);
                if (e > n.length - o - 4) throw new Error("PNG 数据不完整");
                if (i.push({
                        type: r,
                        data: l
                    }), a = o + e + 4, "IEND" === r) break
            }
            return i
        }(await e.arrayBuffer());
        if (n && (t = function(e) {
                const t = {};
                for (const n of e)
                    if ("tEXt" === n.type || "iTXt" === n.type) {
                        const e = O(n);
                        e && e.key && (t[e.key] = e.value)
                    } if (t.Comment) try {
                    const e = G(JSON.parse(t.Comment), t.Source || t.Software || "");
                    if (e.positive || e.negative) return Object.assign({}, e, { source: "NovelAI" })
                } catch (e) {}
                if (t.parameters) {
                    const e = t.parameters,
                        n = e.indexOf("Negative prompt:");
                    if (n >= 0) {
                        const t = e.substring(0, n).trim();
                        let r = e.substring(n + 16);
                        const a = r.match(/\n(Steps:|Sampler:|CFG)/);
                        return {
                            positive: t,
                            negative: (a ? r.substring(0, a.index) : r).trim(),
                            source: "SD WebUI"
                        }
                    }
                    return {
                        positive: e.trim(),
                        negative: "",
                        source: "SD WebUI"
                    }
                }
                return t.Description ? {
                    positive: t.Description,
                    negative: "",
                    source: "NovelAI"
                } : null
            }(n)), !t || !t.positive && !t.negative) {
            const n = await async function(e) {
                const t = URL.createObjectURL(e);
                try {
                    const a = await new Promise((e, n) => {
                            const r = new Image;
                            r.onload = () => e(r), r.onerror = n, r.src = t
                        }),
                        i = a.naturalWidth,
                        o = a.naturalHeight;
                    if (!i || !o) return null;
                    const l = s.createElement("canvas");
                    l.width = i, l.height = o;
                    const c = l.getContext("2d");
                    c.drawImage(a, 0, 0);
                    const d = c.getImageData(0, 0, i, o).data,
                        p = i * o;
                    let u = 0;

                    function n() {
                        const e = u++,
                            t = Math.floor(e / o);
                        return 1 & d[4 * (e % o * i + t) + 3]
                    }

                    function r() {
                        let e = 0;
                        for (let t = 0; t < 8; t++) e = e << 1 | n();
                        return e
                    }
                    const v = "stealth_pnginfo",
                        b = "stealth_pngcomp",
                        g = Math.max(v.length, b.length);
                    let f = "";
                    for (; f.length < g && u < p;) f += String.fromCharCode(r());
                    let m = !1,
                        x = !1;
                    if (f === v ? (x = !0, m = !1) : f === b && (x = !0, m = !0), !x) return null;
                    let h = 0;
                    for (let E = 0; E < 32; E++) h = h << 1 | n();
                    if (h <= 0 || h > p - u) return null;
                    const y = Math.ceil(h / 8),
                        w = new Uint8Array(y);
                    let $, k = 0;
                    for (let S = 0; S < y; S++) {
                        let L = 0;
                        for (let I = 0; I < 8; I++) k < h ? (L = L << 1 | n(), k++) : L <<= 1;
                        w[S] = L
                    }
                    if (m) try {
                        const j = new DecompressionStream("gzip"),
                            q = await new Response(new Blob([w]).stream().pipeThrough(j)).arrayBuffer();
                        $ = new TextDecoder("utf-8").decode(q)
                    } catch (_) {
                        return null
                    } else $ = new TextDecoder("utf-8").decode(w);
                    try {
                        const A = JSON.parse($);
                        if (A.Comment) try {
                            const D = G(JSON.parse(A.Comment), A.Source || A.Software || "");
                            return Object.assign({}, D, { source: "NovelAI (隐写)" })
                        } catch (z) {}
                        if (A.prompt) {
                            const P = G(A);
                            return Object.assign({}, P, { source: "NovelAI (隐写)" })
                        }
                        if (A.Description) return {
                            positive: A.Description,
                            negative: "",
                            source: "隐写"
                        }
                    } catch (O) {
                        return {
                            positive: $,
                            negative: "",
                            source: "隐写"
                        }
                    }
                    return null
                } catch (C) {
                    return null
                } finally {
                    URL.revokeObjectURL(t)
                }
            }(e);
            n && (t = n)
        }
        const r = await C(e);
        return t ? (t.thumb = r, t) : {
            positive: "",
            negative: "",
            source: "未识别",
            thumb: r
        }
    }

    function nlRememberParsed(key,checked){
        const ns=_getNaiSettings();
        if(!ns)return;
        ns.parseSelection={...ns.parseSelection,[key]:checked};
        _saveNaiSettings();
    }
    function nlParsedOptionHtml(parsed) {
        if (!parsed) return "";
        var params = parsed.parsedParams || {}, vibes = parsed.parsedVibes || [], hasSize = "novelai_width" in params || "novelai_height" in params || "novelai_size" in params,
            keys = ["novelaimode","novelai_seed","novelai_steps","nai3Scale","__size__","novelai_sampler","nai3Variety","Schedule"].filter(function(key){ return "__size__" === key ? hasSize : key in params });
        if (!keys.length && !vibes.length) return "";
        const saved=_getNaiSettings()?.parseSelection;
        parsed.selectedParamKeys ??= keys.filter(key=>saved?.[key]!==false);
        parsed.selectedVibeIndexes ??= saved?.vibe===false ? [] : vibes.map((_,i)=>i);
        var paramHtml = keys.map(function(key) {
            var labels = { novelaimode:"模型", novelai_seed:"种子", novelai_steps:"步数", nai3Scale:"CFG 强度", __size__:"图像尺寸", novelai_sampler:"采样器", nai3Variety:"Variety+", Schedule:"噪声调度" }, value = "__size__" === key ? (params.novelai_width && params.novelai_height ? params.novelai_width+"x"+params.novelai_height : params.novelai_size) : params[key];
            return '<label style="display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid rgba(120,140,160,.24);border-radius:9px;font-size:12px;cursor:pointer;"><input type="checkbox" class="nl-parsed-param" data-param="'+k(key)+'"'+(parsed.selectedParamKeys.indexOf(key)>=0?' checked':'')+'> '+k(labels[key])+'：'+k(value)+'</label>'
        }).join("");
        var recoverableVibes = vibes.filter(function(vibe){ return vibe.available }).length, vibeHtml = vibes.length ? '<label title="'+(recoverableVibes===vibes.length?'可随画师串一起保存':'图片只保留了部分或全部 Vibe 参数，缺少的参考数据无法恢复')+'" style="display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid rgba(120,140,160,.24);border-radius:9px;font-size:12px;cursor:pointer;"><input type="checkbox" class="nl-parsed-vibe-master"'+(parsed.selectedVibeIndexes.length?' checked':'')+'> Vibe Transfer（'+vibes.length+' 个'+(recoverableVibes<vibes.length?'，可恢复 '+recoverableVibes+' 个':'')+'）</label>' : '';
        return '<div class="nl-field" id="nl-parsed-options" style="border:1px solid rgba(120,140,160,.25);border-radius:11px;padding:10px;background:rgba(255,255,255,.4);"><div style="font-size:13px;font-weight:600;color:#566472;margin-bottom:7px;">选择要保存的内容</div><div style="display:flex;flex-wrap:wrap;gap:6px;">'+vibeHtml+paramHtml+'</div></div>'
    }

    function nlParsedModelKey(model) {
        model = String(model || "");
        return model.indexOf("4-5-curated") >= 0 ? "v4-5curated" : model.indexOf("4-5-full") >= 0 ? "v4-5full" : model.indexOf("4-curated") >= 0 ? "v4curated" : model.indexOf("4-full") >= 0 ? "v4full" : model.indexOf("diffusion-3") >= 0 ? "v3" : "v4-5curated"
    }

    async function nlSaveParsedVibes(parsed, indexes, groupName) {
        var st = W(), vibes = parsed && parsed.parsedVibes || [];
        if (!st || !indexes.length) return "";
        st.vibePresets || (st.vibePresets = {}), st.vibeGroups || (st.vibeGroups = {});
        const base = groupName;
        for (let suffix=2; Object.hasOwn(st.vibeGroups,groupName) || indexes.some(i=>Object.hasOwn(st.vibePresets,groupName+" · Vibe "+(i+1))); suffix++) {
            groupName = base + " (" + suffix + ")";
        }
        var model = nlParsedModelName(parsed.metadata || {}), modelKey = nlParsedModelKey(model), slots = [], pending = Object.create(null);
        const uploads = [];
        for (var index of indexes) {
            var vibe = vibes[index];
            if (!vibe || !vibe.data) continue;
            var id = S(), name = groupName + " · Vibe " + (index + 1), encodingKey = S(), data = { identifier: "novelai-vibe-transfer", version: 1, id, encodings: {} };
            data.encodings[modelKey] = {};
            data.encodings[modelKey][encodingKey] = { encoding: vibe.data, params: { information_extracted: vibe.information } };
            const encoded=JSON.stringify(data);
            uploads.push({id,data:encoded,type:"text"});
            pending[name] = { vibeDataId: id, model: model, strength: vibe.strength, thumbnail: "", imageId: null };
            slots.push({ vibeDataId: id, strength: vibe.strength })
        }
        if (!slots.length) return "";
        await nlCommitVibes(uploads);
        Object.assign(st.vibePresets,pending);
        st.vibeGroups[groupName] = { vibes: slots, coverImageId: null, createdAt: Date.now(), updatedAt: Date.now() };
        X();
        return groupName
    }

    function N() {
        let n = s.getElementById(r);
        return n || (function() {
            if (s.getElementById(t)) return;
            const e = `\n#${r}{--nl-accent:#7c6cff;--nl-accent-rgb:124,108,255;}#${r}{position:fixed;top:0;left:0;width:100vw;height:var(--nl-app-h,100vh);z-index:100000;display:none;background:rgba(20,24,30,.28);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);}\n#${r} *{box-sizing:border-box;}#${r}{color-scheme:light;}#${r}.nl-dark{color-scheme:dark;}#${r} textarea,#${r} input:not([type=range]):not([type=checkbox]):not([type=file]),#${r} select{background:#fbfcfe !important;color:#1f2a33 !important;}#${r}.nl-dark textarea,#${r}.nl-dark input:not([type=range]):not([type=checkbox]):not([type=file]),#${r}.nl-dark select{background:#262b33 !important;color:#dde2e8 !important;border-color:rgba(255,255,255,.16) !important;}\n#${r} .nl-box{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:min(860px,94vw);--nl-box-h:min(calc(var(--nl-app-h,100vh) * 0.9),820px);height:var(--nl-box-h);background:rgba(255,255,255,.92);color:#1f2a33;border:1px solid rgba(255,255,255,.7);border-radius:22px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 60px rgba(40,55,70,.22);font-size:14px;}\n#${r} .nl-head{position:relative;z-index:10001;display:flex;align-items:center;gap:8px;padding:11px 16px;background:rgba(255,255,255,.45);border-bottom:1px solid rgba(120,140,160,.16);}\n#${r} .nl-head .nl-title{font-weight:600;font-size:13px;flex:0 0 auto;color:#2a3640;}
#${r} .nl-tabs{display:flex;gap:6px;margin-left:6px;}\n#${r} .nl-tab{padding:5px 12px;font-size:13px;border-radius:20px;cursor:pointer;background:rgba(255,255,255,.5);color:#566472;border:1px solid rgba(120,140,160,.18);transition:.18s;}\n#${r} .nl-tab:hover{background:rgba(255,255,255,.85);}\n#${r} .nl-tab.active{background:rgba(255,255,255,.95);color:#1f2a33;border-color:rgba(120,140,160,.3);box-shadow:0 2px 10px rgba(40,55,70,.12);}\n#${r} .nl-close{position:relative;z-index:10002;touch-action:manipulation;cursor:pointer;margin-left:auto;font-size:20px;line-height:1;padding:2px 9px;border-radius:10px;color:#7a8794;}\n#${r} .nl-close:hover{background:rgba(120,140,160,.16);color:#1f2a33;}\n#${r} .nl-body{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:16px;}\n#${r} .nl-drop{border:2px dashed rgba(120,140,160,.4);border-radius:14px;padding:22px;text-align:center;color:#6b7886;cursor:pointer;transition:.15s;background:rgba(255,255,255,.4);}\n#${r} .nl-drop:hover,#${r} .nl-drop.drag{border-color:#7a8794;color:#1f2a33;background:rgba(255,255,255,.7);}\n#${r} .nl-field{margin-top:14px;}\n#${r} .nl-label{font-size:12px;color:#7a8794;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;}\n#${r} .nl-ta{width:100%;min-height:72px;background:rgba(255,255,255,.7);border:1px solid rgba(120,140,160,.25);border-radius:10px;color:#1f2a33;padding:9px 11px;resize:vertical;font-family:inherit;line-height:1.5;}#${r} .nl-ta:focus{outline:none;border-color:#8fa3b5;background:rgba(255,255,255,.92);}#${r} .nl-vibe-empty{margin-top:8px;}#${r} .nl-vibe-empty .nl-btn{flex:none;width:100%;}#${r} .nl-vibe-body{display:flex;gap:12px;align-items:flex-start;margin-top:6px;}#${r} .nl-vibe-thumb{width:88px;height:88px;object-fit:cover;border-radius:10px;border:1px solid rgba(120,140,160,.3);flex:none;}#${r} .nl-vibe-ctrl{flex:1;display:flex;flex-direction:column;gap:9px;}#${r} .nl-vibe-row{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#7a8794;}#${r} .nl-vibe-row span{display:flex;justify-content:space-between;align-items:center;}#${r} .nl-vibe-row b{color:#3a4654;font-weight:600;}#${r} .nl-vibe-row select{width:100%;background:rgba(255,255,255,.7);border:1px solid rgba(120,140,160,.25);border-radius:8px;color:#1f2a33;padding:6px 8px;font-family:inherit;}#${r} .nl-vibe-row input[type=range]{width:100%;accent-color:#3a4654;}#${r} .nl-vibe-sec-title{font-size:13px;font-weight:600;color:#3a4654;margin-bottom:10px;}#${r} .nl-vibe-listwrap{max-height:330px;overflow-y:auto;padding-right:4px;}#${r} .nl-vibe-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px;}#${r} .nl-vibe-card{background:rgba(255,255,255,.55);border:1px solid rgba(120,140,160,.2);border-radius:10px;padding:6px;display:flex;flex-direction:column;gap:4px;}#${r} .nl-vibe-card-thumb{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:7px;border:1px solid rgba(120,140,160,.25);}#${r} .nl-vibe-card-thumb.empty{display:flex;align-items:center;justify-content:center;font-size:24px;background:rgba(120,140,160,.1);color:#9aa7b3;}#${r} .nl-vibe-card-name{font-size:11px;color:#3a4654;line-height:1.25;word-break:break-all;max-height:28px;overflow:hidden;}#${r} .nl-vibe-card-acts{display:grid;grid-template-columns:1fr 1fr;gap:5px;align-items:center;}#${r} .nl-vibe-add,#${r} .nl-vibe-del{cursor:pointer;font-size:11px;padding:2px 7px;border-radius:7px;transition:.15s;text-align:center;}#${r} .nl-vibe-add{background:rgba(58,70,84,.85);color:#fff;}#${r} .nl-vibe-add:hover{background:#3a4654;}#${r} .nl-vibe-del{color:#b06070;background:rgba(176,96,112,.12);}#${r} .nl-vibe-del:hover{background:rgba(176,96,112,.25);}#${r} #nl-vibe-newgroup,#${r} #nl-vibe-renamegroup,#${r} #nl-vibe-delgroup,#${r} #nl-vibe-savegroup{flex:none;padding:7px 10px;font-size:12px;box-shadow:none;white-space:nowrap;}#${r} .nl-vibe-toggle{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#7a8794;cursor:pointer;font-weight:400;}#${r} .nl-vibe-toggle input{accent-color:#3a4654;cursor:pointer;}#${r} .nl-dvibe-slots{display:flex;flex-direction:column;gap:8px;margin-top:8px;}#${r} .nl-dvibe-slots .nl-vibe-slot{display:flex;gap:9px;align-items:flex-start;background:rgba(255,255,255,.5);border:1px solid rgba(120,140,160,.2);border-radius:10px;padding:8px;}#${r} .nl-dvibe-slots .nl-vibe-slot-thumb{width:46px;height:46px;flex:none;object-fit:cover;border-radius:8px;border:1px solid rgba(120,140,160,.25);}#${r} .nl-dvibe-slots .nl-vibe-slot-thumb.empty{display:flex;align-items:center;justify-content:center;font-size:20px;background:rgba(120,140,160,.1);color:#9aa7b3;}#${r} .nl-dvibe-slots .nl-vibe-slot-body{flex:1;display:flex;flex-direction:column;gap:5px;min-width:0;}#${r} .nl-dvibe-slots .nl-vibe-slot-name{font-size:12px;color:#3a4654;word-break:break-all;}#${r} .nl-dvibe-slots .nl-vibe-row{display:flex;flex-direction:column;gap:3px;font-size:11px;color:#7a8794;}#${r} .nl-dvibe-slots .nl-vibe-row input[type=range]{width:100%;accent-color:#3a4654;}#${r} .nl-vibe-topbar{display:flex;gap:10px;align-items:center;margin-bottom:14px;}#${r} .nl-vibe-grouprow{display:flex;gap:8px;align-items:center;margin-bottom:10px;}@media(max-width:600px){#${r} .nl-vibe-listwrap{max-height:270px;}#${r} .nl-vibe-grid{grid-template-columns:repeat(4,1fr);gap:5px;}#${r} .nl-vibe-card{padding:4px;border-radius:8px;gap:3px;}#${r} .nl-vibe-card-thumb{border-radius:6px;}#${r} .nl-vibe-card-thumb.empty{font-size:18px;}#${r} .nl-vibe-card-name{font-size:10px;line-height:1.15;max-height:23px;}#${r} .nl-vibe-card-acts{gap:3px;}#${r} .nl-vibe-add,#${r} .nl-vibe-del{font-size:10px;padding:1px 4px;border-radius:6px;}#${r} .nl-vibe-grouprow{flex-wrap:wrap;gap:5px;}#${r} .nl-vibe-grouprow #nl-vibe-groupsel{flex:1 1 100% !important;padding:6px 8px !important;font-size:12px !important;}#${r} .nl-vibe-grouprow .nl-btn{flex:1 1 calc(25% - 4px);min-width:0 !important;font-size:11px !important;padding:5px 4px !important;min-height:28px !important;line-height:1.05 !important;}}#${r} .nl-vibe-grouprow #nl-vibe-groupsel{min-height:34px;padding:6px 10px !important;font-size:13px !important;border-radius:10px;}#${r} .nl-vibe-groupbtn{width:auto;min-height:30px !important;padding:6px 10px !important;font-size:12px !important;line-height:1.1 !important;border-radius:9px !important;white-space:nowrap;}#${r} .nl-vibe-groupcur .nl-vibe-groupbtn{min-height:30px !important;padding:6px 10px !important;}@media(max-width:600px){#${r} .nl-vibe-grouprow #nl-vibe-groupsel{min-height:34px !important;padding:6px 9px !important;font-size:12px !important;}#${r} .nl-vibe-grouprow .nl-vibe-groupbtn{flex:0 1 auto !important;min-width:0 !important;font-size:11px !important;padding:5px 8px !important;min-height:28px !important;border-radius:8px !important;}}#${r} .nl-vibe-groupcur{font-size:12px;color:#7a8794;margin-bottom:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;}#${r} .nl-vibe-slots{display:flex;flex-direction:column;gap:10px;}#${r} .nl-vibe-slot{display:flex;gap:10px;align-items:flex-start;background:rgba(255,255,255,.5);border:1px solid rgba(120,140,160,.2);border-radius:11px;padding:9px;}#${r} .nl-vibe-slot-thumb{width:64px;height:64px;object-fit:cover;border-radius:9px;border:1px solid rgba(120,140,160,.25);flex:none;}#${r} .nl-vibe-slot-thumb.empty{display:flex;align-items:center;justify-content:center;font-size:26px;background:rgba(120,140,160,.1);color:#9aa7b3;}#${r} .nl-vibe-slot-body{flex:1;display:flex;flex-direction:column;gap:6px;min-width:0;}#${r} .nl-vibe-slot-name{font-size:12px;color:#3a4654;font-weight:600;word-break:break-all;}#${r} .nl-vibe-slot-del{cursor:pointer;color:#b06070;font-size:13px;padding:2px 8px;border-radius:8px;align-self:flex-start;}#${r} .nl-vibe-slot-del:hover{background:rgba(176,96,112,.2);}#${r} .nl-input{width:100%;background:rgba(255,255,255,.7);border:1px solid rgba(120,140,160,.25);border-radius:10px;color:#1f2a33;padding:9px 11px;}\n#${r} .nl-input:focus{outline:none;border-color:#8fa3b5;}\n#${r} .nl-topbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;}\n#${r} .nl-chips{display:flex;flex-wrap:wrap;gap:6px;flex:1;}\n#${r} .nl-search-wrap{position:relative;flex:1;min-width:0;}\n#${r} .nl-search{width:100%;padding:7px 14px;border:1px solid rgba(120,140,160,.22);border-radius:20px;background:rgba(255,255,255,.6);color:#3a4654;font-size:13px;outline:none;transition:.15s;}\n#${r} .nl-search:focus{background:#fff;border-color:#3a4654;}\n@media(max-width:600px){#${r} .nl-search-wrap{min-width:120px;}}\n#${r} .nl-chips{display:flex;flex-wrap:wrap;gap:8px;}\n#${r} .nl-chip{padding:4px 10px;border-radius:16px;background:rgba(255,255,255,.6);border:1px solid rgba(120,140,160,.22);cursor:pointer;color:#566472;font-size:12px;transition:.15s;}\n#${r} .nl-chip:hover{background:rgba(255,255,255,.9);}\n#${r} .nl-chip.active{background:#3a4654;border-color:transparent;color:#fff;}\n#${r} .nl-chip.addnew{border-style:dashed;color:#8a97a4;}\n#${r} .nl-btnrow{display:flex;gap:10px;margin-top:16px;}\n#${r} .nl-btn{flex:1;padding:11px;border:none;border-radius:12px;background:#3a4654;color:#fff;font-size:14px;cursor:pointer;transition:.18s;box-shadow:0 3px 12px rgba(40,55,70,.2);}\n#${r} .nl-btn:hover{filter:brightness(1.12);}\n#${r} .nl-btn.ghost{background:rgba(255,255,255,.7);color:#3a4654;box-shadow:none;border:1px solid rgba(120,140,160,.3);}\n#${r} .nl-btn.danger{background:#d9576a;box-shadow:0 3px 12px rgba(217,87,106,.25);}#${r} .nl-detail .nl-btn{padding:9px 11px !important;font-size:13px !important;min-height:34px !important;line-height:1.15 !important;box-sizing:border-box !important;}\n#${r} .nl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;}\n#${r} .nl-card{background:rgba(255,255,255,.6);border:1px solid rgba(120,140,160,.2);border-radius:14px;overflow:hidden;cursor:pointer;transition:transform .15s,box-shadow .15s,border-color .15s;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;}\n#${r} .nl-card:hover{transform:translateY(-3px);border-color:#8fa3b5;box-shadow:0 8px 22px rgba(40,55,70,.16);}\n#${r} .nl-thumb{width:100%;aspect-ratio:1/1;object-fit:cover;background:rgba(120,140,160,.12);display:block;-webkit-user-drag:none;}\n#${r} .nl-thumb.empty{display:flex;align-items:center;justify-content:center;color:rgba(120,140,160,.5);font-size:30px;}\n#${r} .nl-cardinfo{padding:9px 11px;}\n#${r} .nl-cardname{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#2a3640;}\n#${r} .nl-cardcat{display:inline-block;margin-top:5px;font-size:11px;padding:2px 9px;border-radius:10px;background:rgba(120,140,160,.18);color:#566472;}\n#${r} .nl-grid.list-mode{grid-template-columns:1fr !important;gap:8px;}\n#${r} .nl-grid.list-mode .nl-card{display:flex;flex-direction:row;border-radius:10px;}\n#${r} .nl-grid.list-mode .nl-thumb{width:60px;height:60px;aspect-ratio:auto;border-radius:10px 0 0 10px;flex-shrink:0;}\n#${r} .nl-grid.list-mode .nl-thumb.empty{width:60px;height:60px;font-size:18px;}\n#${r} .nl-grid.list-mode .nl-cardinfo{display:flex;flex-direction:column;justify-content:center;padding:8px 12px;flex:1;min-width:0;}\n#${r} .nl-grid.list-mode .nl-cardname{font-size:14px;}\n#${r} .nl-card.is-current{border:2px solid #f0a020;box-shadow:0 0 8px rgba(240,160,32,.3);}\n#${r} .nl-card.is-current::after{content:'★ 使用中';position:absolute;top:6px;right:6px;background:rgba(240,160,32,.9);color:#fff;font-size:10px;padding:2px 7px;border-radius:8px;z-index:2;}\n#${r} .nl-card{position:relative;}\n#${r} .nl-viewtoggle{cursor:pointer;width:36px;height:36px;border-radius:8px;border:1px solid rgba(120,140,160,.22);background:rgba(255,255,255,.6);color:#7a8794;font-size:18px;transition:.15s;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}\n#${r} #nl-viewtoggle,#${r} #nl-randpick,#${r} #nl-multisel-btn{font-family:"Segoe UI Symbol","Noto Sans Symbols","Noto Sans Symbols2","Android Emoji","Noto Color Emoji",sans-serif!important;}#${r} #nl-randpick{font-size:24px;}#${r} #nl-multisel-btn{font-size:24px;}#${r} .nl-viewtoggle:hover{background:rgba(255,255,255,.9);}\n#${r} .nl-empty{text-align:center;color:#9aa7b4;padding:40px 0;}\n#${r} .nl-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;align-items:center;}\n#${r} .nl-tag{display:inline-block;font-size:10px;padding:1px 7px;border-radius:8px;background:rgba(120,140,160,.18);color:#566472;}\n#${r} .nl-tagdropdown{position:relative;cursor:pointer;min-height:36px;padding:8px 32px 8px 10px;border:1px solid rgba(120,140,160,.3);border-radius:10px;background:rgba(255,255,255,.8);display:flex;flex-wrap:wrap;gap:4px;align-items:center;transition:.2s;}\n#${r} .nl-tagdropdown:hover{border-color:rgba(var(--nl-accent-rgb),.4);}\n#${r} .nl-tagdropdown::after{content:'▼';position:absolute;right:10px;top:50%;transform:translateY(-50%);font-size:11px;color:#8a97a4;pointer-events:none;}\n#${r} .nl-tagdropdown .nl-placeholder{color:#8a97a4;font-size:13px;}\n#${r} .nl-tagpicker{position:fixed;inset:0;background:rgba(20,24,30,.45);z-index:9999;display:flex;align-items:center;justify-content:center;}\n#${r} .nl-tagpicker-box{background:#fff;border-radius:16px;padding:18px;width:min(340px,88vw);max-height:70vh;overflow:auto;box-shadow:0 12px 40px rgba(0,0,0,.25);}\n#${r} .nl-tagpicker-title{font-size:15px;font-weight:600;margin-bottom:12px;color:#2a3640;}\n#${r} .nl-tagpicker-item{display:flex;align-items:center;gap:10px;padding:10px 8px;border-bottom:1px solid rgba(120,140,160,.12);cursor:pointer;transition:.1s;}\n#${r} .nl-tagpicker-item:hover{background:rgba(var(--nl-accent-rgb),.06);}\n#${r} .nl-tagpicker-item .nl-tcheck{width:20px;height:20px;border-radius:6px;border:2px solid #c0c8d0;display:flex;align-items:center;justify-content:center;font-size:13px;color:transparent;transition:.15s;flex-shrink:0;}\n#${r} .nl-tagpicker-item.checked .nl-tcheck{border-color:var(--nl-accent);background:var(--nl-accent);color:#fff;}\n#${r} .nl-tagpicker-item .nl-tname{font-size:14px;color:#3a4654;}\n#${r} .nl-tagpicker-foot{display:flex;gap:10px;margin-top:14px;}\n#${r} .nl-tagpicker-foot .nl-btn{flex:1;}\n#${r} .nl-card.selected{outline:3px solid var(--nl-accent);outline-offset:-3px;opacity:.85;}\n#${r} .nl-card.selected::before{content:'✓';position:absolute;top:4px;left:4px;width:22px;height:22px;border-radius:50%;background:var(--nl-accent);color:#fff;font-size:13px;display:flex;align-items:center;justify-content:center;z-index:3;}\n#${r} .nl-multibar{display:flex;gap:8px;align-items:center;padding:10px 14px;background:rgba(var(--nl-accent-rgb),.08);border-radius:12px;margin-bottom:10px;}\n#${r} .nl-multibar .nl-btn{padding:8px 14px;font-size:13px;white-space:nowrap;}\n#${r} .nl-detail{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(20,24,30,.35);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:10003;}\n#${r} .nl-dbox{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:min(640px,92%);max-height:calc(var(--nl-box-h, var(--nl-app-h,100vh)) - 32px);overflow:auto;background:rgba(255,255,255,.78);backdrop-filter:blur(10px) saturate(150%);-webkit-backdrop-filter:blur(10px) saturate(150%);border:1px solid rgba(255,255,255,.7);border-radius:18px;padding:20px;box-shadow:0 18px 50px rgba(40,55,70,.25);}\n#${r} .nl-dimg{width:100%;max-height:280px;object-fit:contain;background:rgba(120,140,160,.12);border-radius:10px;}\n@media (max-width: 600px){
#${r} .nl-box{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:94vw;--nl-box-h:calc((var(--nl-app-h,100vh) - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)) * 0.88);height:var(--nl-box-h);max-width:none;max-height:none;border-radius:16px;font-size:14px;}#${r} .nl-head{padding:12px 14px;gap:8px;flex-wrap:wrap;}#${r} .nl-head .nl-title{font-size:13px;}#${r} .nl-tabs{margin-left:0;width:100%;order:3;gap:6px;}#${r} .nl-tab{flex:1;text-align:center;padding:8px 6px;font-size:12px;}#${r} .nl-close{font-size:24px;padding:4px 12px;margin-left:auto;}#${r} .nl-body{padding:12px;}#${r} .nl-field{margin-top:12px;}#${r} .nl-input,#${r} .nl-ta{font-size:15px;padding:9px 10px;}#${r} .nl-btnrow{gap:8px;margin-top:12px;}#${r} .nl-btn{padding:9px 11px;font-size:13px;min-height:34px;}#${r} .nl-chips{gap:7px;}#${r} .nl-chip{padding:5px 10px;font-size:12px;}#${r} .nl-drop{padding:18px;}#${r} .nl-grid{grid-template-columns:repeat(3,1fr);gap:9px;}#${r} .nl-cardinfo{padding:6px 8px;}#${r} .nl-cardname{font-size:12px;}#${r} .nl-cardcat{font-size:10px;padding:2px 7px;margin-top:4px;}#${r} .nl-grid.list-mode{gap:12px;}#${r} .nl-grid.list-mode .nl-thumb,#${r} .nl-grid.list-mode .nl-thumb.empty{width:92px;height:92px;font-size:24px;}#${r} .nl-grid.list-mode .nl-cardinfo{padding:10px 14px;}#${r} .nl-grid.list-mode .nl-cardname{font-size:15px;}#${r} .nl-grid.list-mode .nl-cardcat{font-size:11px;padding:2px 9px;margin-top:5px;}#${r} .nl-dbox{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:92vw;max-width:none;max-height:calc(var(--nl-box-h, var(--nl-app-h,100vh)) - 32px);border-radius:16px;padding:16px;}#${r} .nl-dimg{max-height:220px;}\n}\n#${r} .nl-theme{cursor:pointer;font-size:17px;line-height:1;padding:2px 8px;border-radius:10px;color:#7a8794;}#${r} .nl-theme:hover{background:rgba(120,140,160,.16);color:#1f2a33;}#${r}.nl-dark{background:rgba(8,10,14,.5);}#${r}.nl-dark .nl-box{background:rgba(26,30,38,.88);color:#dde2e8;border-color:rgba(255,255,255,.08);box-shadow:0 18px 60px rgba(0,0,0,.5);}#${r}.nl-dark .nl-head{background:rgba(255,255,255,.04);border-bottom-color:rgba(255,255,255,.08);}#${r}.nl-dark .nl-title{color:#dde2e8;}#${r}.nl-dark .nl-theme,#${r}.nl-dark .nl-close{color:#aab4bf;}#${r}.nl-dark .nl-theme:hover,#${r}.nl-dark .nl-close:hover{background:rgba(255,255,255,.1);color:#fff;}#${r}.nl-dark .nl-tab{background:rgba(255,255,255,.06);color:#aab4bf;border-color:rgba(255,255,255,.1);}#${r}.nl-dark .nl-tab:hover{background:rgba(255,255,255,.12);}#${r}.nl-dark .nl-tab.active{background:rgba(255,255,255,.16);color:#fff;border-color:rgba(255,255,255,.18);box-shadow:none;}#${r}.nl-dark .nl-drop{background:rgba(255,255,255,.03);border-color:rgba(255,255,255,.18);color:#aab4bf;}#${r}.nl-dark .nl-drop:hover,#${r}.nl-dark .nl-drop.drag{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.35);color:#fff;}#${r}.nl-dark .nl-label{color:#9aa7b4;}#${r}.nl-dark .nl-ta,#${r}.nl-dark .nl-input,#${r}.nl-dark .nl-search{background:rgba(255,255,255,.06);color:#dde2e8;border-color:rgba(255,255,255,.14);}#${r}.nl-dark .nl-ta:focus,#${r}.nl-dark .nl-input:focus{background:rgba(255,255,255,.1);border-color:#8fa3b5;}#${r}.nl-dark .nl-search:focus{background:rgba(255,255,255,.12);border-color:#8fa3b5;}#${r}.nl-dark .nl-chip{background:rgba(255,255,255,.06);color:#b6c0ca;border-color:rgba(255,255,255,.12);}#${r}.nl-dark .nl-chip:hover{background:rgba(255,255,255,.14);}#${r}.nl-dark .nl-chip.active{background:#5a6b80;color:#fff;border-color:transparent;}#${r}.nl-dark .nl-chip.addnew{color:#8a97a4;}#${r}.nl-dark .nl-viewtoggle,#${r}.nl-dark #nl-randpick,#${r}.nl-dark #nl-multisel-btn{background:rgba(255,255,255,.06);color:#aab4bf;border-color:rgba(255,255,255,.12);}#${r}.nl-dark .nl-viewtoggle:hover{background:rgba(255,255,255,.14);}#${r}.nl-dark .nl-card{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.08);}#${r}.nl-dark .nl-card:hover{border-color:#8fa3b5;box-shadow:0 8px 22px rgba(0,0,0,.4);}#${r}.nl-dark .nl-cardname{color:#dde2e8;}#${r}.nl-dark .nl-cardcat{background:rgba(255,255,255,.1);color:#b6c0ca;}#${r}.nl-dark .nl-thumb{background:rgba(255,255,255,.06);}#${r}.nl-dark .nl-thumb.empty{color:rgba(255,255,255,.35);}#${r}.nl-dark .nl-btn.ghost{background:rgba(255,255,255,.08);color:#dde2e8;border-color:rgba(255,255,255,.16);}#${r}.nl-dark .nl-empty{color:#8a97a4;}#${r}.nl-dark .nl-multibar{background:rgba(var(--nl-accent-rgb),.16);}#${r}.nl-dark .nl-rback{background:#2a3340 !important;border-color:rgba(120,150,190,.3) !important;}#${r}.nl-dark .nl-rback>span{color:#6d8bb0 !important;text-shadow:0 2px 10px rgba(0,0,0,.4) !important;}@media(max-width:600px){#${r} .nl-multibar{flex-wrap:wrap;}#${r} .nl-multibar .nl-btn{flex:1 1 auto;white-space:nowrap;}}#${r}.nl-dark .nl-tag{background:rgba(255,255,255,.1);color:#b6c0ca;}#${r}.nl-dark .nl-tagdropdown{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.14);}#${r}.nl-dark .nl-tagdropdown::after{color:#aab4bf;}#${r}.nl-dark .nl-placeholder{color:#8a97a4;}#${r}.nl-dark .nl-tagpicker-box{background:rgba(30,34,42,.97);color:#dde2e8;}#${r}.nl-dark .nl-tagpicker-title{color:#eef1f4;}#${r}.nl-dark .nl-tagpicker-item{border-bottom-color:rgba(255,255,255,.08);}#${r}.nl-dark .nl-tagpicker-item:hover{background:rgba(var(--nl-accent-rgb),.14);}#${r}.nl-dark .nl-tname{color:#dde2e8;}#${r}.nl-dark .nl-tcheck{border-color:#5a6470;}#${r}.nl-dark .nl-dbox{background:rgba(26,30,38,.93);color:#dde2e8;border-color:rgba(255,255,255,.08);}#${r}.nl-dark .nl-dimg{background:rgba(255,255,255,.06);}#${r}.nl-dark .nl-vibe-sec-title,#${r}.nl-dark .nl-vibe-slot-name,#${r}.nl-dark .nl-vibe-card-name,#${r}.nl-dark .nl-vibe-row b{color:#dde2e8;}#${r}.nl-dark .nl-vibe-row,#${r}.nl-dark .nl-vibe-groupcur,#${r}.nl-dark .nl-vibe-toggle{color:#9aa7b4;}#${r}.nl-dark .nl-vibe-card,#${r}.nl-dark .nl-vibe-slot{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.08);}#${r}.nl-dark .nl-vibe-thumb,#${r}.nl-dark .nl-vibe-card-thumb,#${r}.nl-dark .nl-vibe-slot-thumb{border-color:rgba(255,255,255,.14);}#${r}.nl-dark .nl-vibe-row select,#${r}.nl-dark #nl-vibe-groupsel,#${r}.nl-dark .nl-vibe-grouprow select{background:rgba(40,46,56,.95);color:#dde2e8;border-color:rgba(255,255,255,.14);}`,
                n = s.createElement("style");
            n.id = t, n.textContent = e + `#${r} .nl-tagpicker{z-index:10010} #${r} :is(.nl-card,.nl-dimg,#nl-dthumbimg){touch-action:manipulation} #${r}.nl-dark :is(.nl-tagpicker-box,.nl-tagdropdown){background:#28303b;color:#e0e7ef} #${r}.nl-dark :is(#nl-floating-settings,#nl-random-settings,#nl-settings-nai-params,#nl-parsed-options,.nl-dvibe-details,.nl-dparam-details,#nl-parse-tags){border-color:rgba(255,255,255,.14)!important;background:#272f3a!important;color:#dde6ef} #${r}.nl-dark :is(.nl-rfront,.nl-rempty){background:rgba(34,40,50,.95)!important;color:#dde6ef!important;border-color:rgba(255,255,255,.12)!important} #${r}.nl-dark :is(.nl-tname,.nl-tag,.nl-field label,.nl-field strong,#nl-floating-settings label,.nl-dvibe-details summary,.nl-dparam-details summary,#nl-selcount,#nl-floating-settings strong,#nl-random-settings>div:first-child,#nl-settings-nai-params>div:first-child,#nl-parsed-options>div:first-child,.nl-rfront>div:last-child){color:#d5deea!important}`, s.head.appendChild(n)
        }(), n = s.createElement("div"), n.id = r, n.innerHTML = `\n<div class="nl-box"><div class="nl-head"><span class="nl-title">${e}</span><div class="nl-tabs"><div class="nl-tab active" data-tab="lib">收藏库</div><div class="nl-tab" data-tab="vibe">Vibe 库</div><div class="nl-tab" data-tab="trail">足迹</div><div class="nl-tab" data-tab="parse">设置</div></div><span class="nl-theme" title="日夜切换">◐</span><span class="nl-close">&times;</span></div><div class="nl-body" data-view="lib"></div><div class="nl-body" data-view="trail" style="display:none;"></div><div class="nl-body" data-view="parse" style="display:none;"></div><div class="nl-body" data-view="vibe" style="display:none;"></div>\n</div>`, s.body.appendChild(n),
        n._nlClosePresetSwitcherPanel = async function(e) {
            try {
                e && (e.preventDefault(), e.stopPropagation());
                var ok = !nlIsVibeTabActive() || await nlConfirmVibePending();
                if (ok) {
                    s.getElementById("nai-update-modal")?.remove();
                    n.style.display = "none";
                    try { nlSetFloatingBallPanelOpen(!1); } catch (err) {}
                }
            } catch (err) {}
        }, n._nlCloseBtn = n.querySelector(".nl-close"), n._nlCloseBtn.addEventListener("click", n._nlClosePresetSwitcherPanel), (function() {
            try {
                var _ns = _getNaiSettings();
                var _thm = _ns && _ns.theme || null;
                if (!_thm) try { _thm = localStorage.getItem("nai_lib_theme_v2"); } catch(e){}
                if (_thm === "dark") n.classList.add("nl-dark")
            } catch (e) {}
            var _tb = n.querySelector(".nl-theme");
            _tb && _tb.addEventListener("click", function() {
                var dk = n.classList.toggle("nl-dark");
                var _ns2 = _getNaiSettings();
                if (_ns2) {
                    _ns2.theme = dk ? "dark" : "light";
                    _saveNaiSettings();
                }
                try {
                    localStorage.setItem("nai_lib_theme_v2", dk ? "dark" : "light")
                } catch (e) {}
            })
        })(), n.addEventListener("click", e => {
            e.target === n && n._nlClosePresetSwitcherPanel(e)


        }), n.querySelectorAll(".nl-tab").forEach(e => {
            e.addEventListener("click", () => M(e.getAttribute("data-tab")))
        }), n)
    }

    async function M(e) {
        const t = s.getElementById(r);
        if (!t) return;
        var n = t.querySelector(".nl-tab.active"),
            a = n && n.getAttribute("data-tab");
        if (a === e) { if ("lib" === e) R(); if(e==="trail")nlScenes.openTrail(); return; }
        if ("vibe" === a && !await nlConfirmVibePending()) return;
        t.querySelectorAll(".nl-tab").forEach(t => t.classList.toggle("active", t.getAttribute("data-tab") === e)), t.querySelectorAll(".nl-body").forEach(t => {
            t.style.display = t.getAttribute("data-view") === e ? "" : "none"
        }), "trail" === e ? nlScenes.openTrail() : "parse" === e ? B() : "vibe" === e ? le() : R()
    }

    function nlRandomPools(kind) {
        var ns = _getNaiSettings() || {}, key = "artist" === kind ? "randomArtistPools" : "randomVibePools";
        Array.isArray(ns[key]) || (ns[key] = []);
        if (!ns[key].length) {
            var oldItems = "artist" === kind ? ns.randomArtistIds : ns.randomVibeGroups;
            if(Array.isArray(oldItems)&&oldItems.length){
                ns[key].push({id:S(),name:"artist"===kind?"部分画师串1":"部分 Vibe 组1",items:oldItems.slice()});
                delete ns["artist"===kind?"randomArtistIds":"randomVibeGroups"];
            }
        }
        return ns[key]
    }

    async function nlOpenRandomPoolEditor(kind, pool, onDone) {
        var panel = s.getElementById(r), box = panel && panel.querySelector(".nl-box");
        if (!box) return;
        var isArtist = "artist" === kind, entries = isArtist ? await I.all() : [], groups = isArtist ? {} : re() || {}, vibes = isArtist ? [] : K(), selected = new Set(pool && pool.items || []), modal = s.createElement("div"), defaultName = (isArtist ? "部分画师串" : "部分 Vibe 组") + (nlRandomPools(kind).length + 1);
        function vibeThumb(name) {
            var group = groups[name] || {}, slot = (group.vibes || [])[0], found = slot && vibes.filter(function(v){ return v.vibeDataId === (slot.vibeDataId || slot.vibe_data_id) })[0];
            return found && found.thumb || ""
        }
        var items = isArtist ? entries.map(function(ent){ return { id: ent.id, name: ent.name || "未命名", thumb: ent.thumb || "", categories: h(ent) } }) : Object.keys(groups).map(function(name){ return { id: name, name: name, thumb: vibeThumb(name), count: (groups[name].vibes || []).length } });
        var categories = isArtist ? Array.from(new Set(items.reduce(function(all, item){ return all.concat(item.categories || []) }, []))) : [];
        var categoryFilters = isArtist && categories.length ? '<div id="nl-rpool-filters" style="display:flex;gap:6px;overflow-x:auto;padding:1px 0 8px;scrollbar-width:thin;"><button type="button" class="nl-rpool-filter" data-category="" style="flex:none;border:1px solid var(--nl-accent);background:var(--nl-accent);color:white;border-radius:999px;padding:4px 10px;font-size:12px;">全部</button>'+categories.map(function(category){ return '<button type="button" class="nl-rpool-filter" data-category="'+k(category)+'" style="flex:none;border:1px solid rgba(120,140,160,.3);background:transparent;color:inherit;border-radius:999px;padding:4px 10px;font-size:12px;">'+k(category)+'</button>' }).join("")+'</div>' : '';
        modal.className = "nl-detail";
        modal.innerHTML = '<div class="nl-dbox" style="width:min(94vw,620px);"><div style="font-size:16px;font-weight:700;margin-bottom:10px;">'+(isArtist?"选择画师串":"选择 Vibe 组")+'</div><input class="nl-input" id="nl-rpool-name" value="'+k(pool && pool.name || defaultName)+'" placeholder="分组名称"><div style="font-size:12px;color:#8a97a4;margin:8px 0;">点击卡片勾选，可随时回来增加或移除项目</div>'+categoryFilters+'<div id="nl-rpool-grid" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;max-height:52vh;overflow:auto;">'+(items.length?items.map(function(item){ var tags = item.categories || []; return '<label class="nl-rpool-card" data-id="'+k(item.id)+'" data-categories="'+k(JSON.stringify(tags))+'" style="position:relative;border:2px solid '+(selected.has(item.id)?"var(--nl-accent)":"rgba(120,140,160,.2)")+';border-radius:10px;padding:4px;cursor:pointer;overflow:hidden;min-width:0;"><input type="checkbox" style="position:absolute;right:6px;top:6px;z-index:2;"'+(selected.has(item.id)?" checked":"")+'><div style="height:72px;border-radius:7px;overflow:hidden;background:rgba(120,140,160,.1);display:flex;align-items:center;justify-content:center;">'+(item.thumb?'<img src="'+k(item.thumb)+'" style="width:100%;height:100%;object-fit:cover;">':'<span style="font-size:24px;">'+(isArtist?"🎨":"✨")+'</span>')+'</div><div style="font-size:11px;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+k(item.name)+(void 0!==item.count?'（'+item.count+'）':'')+'</div>'+(tags.length?'<div style="display:flex;gap:3px;margin-top:3px;overflow:hidden;">'+tags.slice(0,2).map(function(tag){ return '<span style="flex:none;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:rgba(120,140,160,.14);border-radius:999px;padding:1px 5px;font-size:9px;">'+k(tag)+'</span>' }).join("")+'</div>':'')+'</label>' }).join(""):'<div class="nl-empty" style="grid-column:1/-1;">暂无可选内容</div>')+'</div><div class="nl-btnrow" style="margin-top:12px;">'+(pool?'<button class="nl-btn danger" id="nl-rpool-delete">删除分组</button>':'')+'<button class="nl-btn ghost" id="nl-rpool-cancel">取消</button><button class="nl-btn" id="nl-rpool-save">保存分组</button></div></div>';
        box.appendChild(modal);
        modal.querySelectorAll(".nl-rpool-card").forEach(function(card){ card.addEventListener("change", function(){ var checked = card.querySelector("input").checked; card.style.borderColor = checked ? "var(--nl-accent)" : "rgba(120,140,160,.2)" }) });
        modal.querySelectorAll(".nl-rpool-filter").forEach(function(button){ button.addEventListener("click", function(){ var category = button.getAttribute("data-category"); modal.querySelectorAll(".nl-rpool-filter").forEach(function(item){ var active = item === button; item.style.background = active ? "var(--nl-accent)" : "transparent"; item.style.color = active ? "white" : "inherit"; item.style.borderColor = active ? "var(--nl-accent)" : "rgba(120,140,160,.3)" }); modal.querySelectorAll(".nl-rpool-card").forEach(function(card){ var cardCategories = JSON.parse(card.getAttribute("data-categories") || "[]"); card.style.display = !category || cardCategories.indexOf(category) >= 0 ? "" : "none" }) }) });
        modal.querySelector("#nl-rpool-cancel").addEventListener("click", function(){ modal.remove(); onDone && onDone("") });
        var del = modal.querySelector("#nl-rpool-delete");
        del && del.addEventListener("click", async function(){ if (!await nlDelete("删除分组「"+pool.name+"」？")) return; var pools = nlRandomPools(kind), idx = pools.indexOf(pool); idx >= 0 && pools.splice(idx, 1); var ns = _getNaiSettings(); ns[isArtist?"randomArtistPoolId":"randomVibePoolId"] = "all"; _saveNaiSettings(); modal.remove(); onDone && onDone("all") });
        modal.querySelector("#nl-rpool-save").addEventListener("click", function(){ var name = (modal.querySelector("#nl-rpool-name").value || "").trim(), ids = Array.from(modal.querySelectorAll(".nl-rpool-card input:checked")).map(function(input){ return input.closest(".nl-rpool-card").getAttribute("data-id") }); if (!name) return void E("请输入分组名称", "warning"); if (!ids.length) return void E("请至少勾选一项", "warning"); var pools = nlRandomPools(kind); if (pools.some(function(p){ return p !== pool && p.name === name })) return void E("已存在同名分组", "warning"); pool ? (pool.name = name, pool.items = ids) : (pool = { id: S(), name: name, items: ids }, pools.push(pool)); var ns = _getNaiSettings(); ns[isArtist?"randomArtistPoolId":"randomVibePoolId"] = pool.id; _saveNaiSettings(); modal.remove(); onDone && onDone(pool.id) })
    }

    async function nlRenderRandomSettings(container) {
        if (!container) return;
        var ns = _getNaiSettings() || {}, artistPools = nlRandomPools("artist"), vibePools = nlRandomPools("vibe"), artistId = ns.randomArtistPoolId || ("selected" === ns.randomArtistMode && artistPools[0] ? artistPools[0].id : "all"), vibeId = ns.randomVibePoolId || ("selected" === ns.randomVibeMode && vibePools[0] ? vibePools[0].id : "all");
        function options(pools, active, label) { return '<option value="all"'+("all"===active?" selected":"")+'>全部'+label+'</option>'+pools.map(function(pool){ return '<option value="'+k(pool.id)+'"'+(pool.id===active?" selected":"")+'>'+k(pool.name)+'</option>' }).join("")+'<option value="__new__">＋选择部分'+label+'</option>' }
        container.innerHTML = '<div style="font-size:13px;color:#566472;font-weight:600;margin-bottom:10px;">随机功能</div><div style="display:grid;gap:12px;"><div><label style="font-size:12px;display:flex;align-items:center;gap:6px;margin-bottom:6px;"><input type="checkbox" id="nl-random-artist-enabled"'+(ns.randomArtistEnabled?" checked":"")+'> 每次生图自动随机画师串</label><div style="display:flex;gap:6px;"><select class="nl-input" id="nl-random-artist-pool" style="flex:1;margin:0;">'+options(artistPools,artistId,"画师串")+'</select><button class="nl-btn ghost" id="nl-random-artist-edit" style="font-size:12px!important;padding:6px 9px!important;">编辑</button></div></div><div><label style="font-size:12px;display:flex;align-items:center;gap:6px;margin-bottom:6px;"><input type="checkbox" id="nl-random-vibe-enabled"'+(ns.randomVibeEnabled?" checked":"")+'> 每次生图自动随机 Vibe 组</label><div style="display:flex;gap:6px;"><select class="nl-input" id="nl-random-vibe-pool" style="flex:1;margin:0;">'+options(vibePools,vibeId," Vibe 组")+'</select><button class="nl-btn ghost" id="nl-random-vibe-edit" style="font-size:12px!important;padding:6px 9px!important;">编辑</button></div></div></div>';
        function save() { ns.randomArtistEnabled = container.querySelector("#nl-random-artist-enabled").checked; ns.randomVibeEnabled = container.querySelector("#nl-random-vibe-enabled").checked; ns.randomArtistPoolId = container.querySelector("#nl-random-artist-pool").value; ns.randomVibePoolId = container.querySelector("#nl-random-vibe-pool").value; _saveNaiSettings() }
        async function handle(kind) { var isArtist = "artist"===kind, select = container.querySelector(isArtist?"#nl-random-artist-pool":"#nl-random-vibe-pool"), pools = nlRandomPools(kind), pool = pools.filter(function(p){ return p.id === select.value })[0]; if ("__new__"===select.value) return void nlOpenRandomPoolEditor(kind, null, function(){ nlRenderRandomSettings(container) }); if (pool) nlOpenRandomPoolEditor(kind, pool, function(){ nlRenderRandomSettings(container) }); }
        container.onchange = function(ev){ if (ev.target && /-pool$/.test(ev.target.id) && "__new__"===ev.target.value) handle(ev.target.id.indexOf("artist")>=0?"artist":"vibe"); else save() };
        container.querySelector("#nl-random-artist-edit").onclick = function(){ artistId = container.querySelector("#nl-random-artist-pool").value; if ("all"===artistId) return void nlOpenRandomPoolEditor("artist", null, function(){ nlRenderRandomSettings(container) }); handle("artist") };
        container.querySelector("#nl-random-vibe-edit").onclick = function(){ vibeId = container.querySelector("#nl-random-vibe-pool").value; if ("all"===vibeId) return void nlOpenRandomPoolEditor("vibe", null, function(){ nlRenderRandomSettings(container) }); handle("vibe") };
    }

    function nlPickDifferent(pool, lastValue, valueOf) {
        if (!pool.length) return null;
        var choices = pool.length > 1 ? pool.filter(function(item){ return valueOf(item) !== lastValue }) : pool;
        if (!choices.length) choices = pool;
        return choices[Math.floor(Math.random() * choices.length)]
    }

    function nlRandomizeForGeneration() {
        var ns = _getNaiSettings() || {}, st = W(), pickedArtist = null, pickedVibe = "";
        if (!st) return;
        if (!ns.randomArtistEnabled && !ns.randomVibeEnabled) return;
        if (ns.randomArtistEnabled) {
            var entries = ns.entries && "object" == typeof ns.entries ? Object.values(ns.entries) : [], artistGroup = nlRandomPools("artist").find(pool => pool.id === ns.randomArtistPoolId);
            const allowed = artistGroup ? new Set(artistGroup.items) : ns.randomArtistPoolId && ns.randomArtistPoolId !== "all" ? new Set() : null;
            const artistPool = allowed ? entries.filter(ent => allowed.has(ent.id)) : entries;
            pickedArtist = nlPickDifferent(artistPool, nlCurrentPresetName() || ns.entries?.[ns.randomArtistLastId]?.name, ent => ent.name);
            if (pickedArtist) { st.randomYushe = "false"; ns.randomArtistLastId = pickedArtist.id; applyPresetEntry(pickedArtist, { silent: !0 }) }
        }
        if (ns.randomVibeEnabled) {
            var groups = re() || {}, names = Object.keys(groups).filter(function(name){ return groups[name] && Array.isArray(groups[name].vibes) && groups[name].vibes.length > 0 });
            var vibeGroup = nlRandomPools("vibe").find(pool => pool.id === ns.randomVibePoolId);
            if (!vibeGroup && ns.randomVibePoolId && ns.randomVibePoolId !== "all") names = [];
            if (vibeGroup) { const allowed = new Set(vibeGroup.items); names = names.filter(name => allowed.has(name)); }
            pickedVibe = nlPickDifferent(names, ns.randomVibeLastGroup || "", function(name){ return name }) || "";
            if (pickedVibe) { st.randomVibeGroup = "false"; ns.randomVibeLastGroup = pickedVibe; oeSyncEnabled(!0); oeSetCurrentGroup(pickedVibe, !0) }
        }
        (pickedArtist || pickedVibe) && _saveNaiSettings()
    }

    function nlInstallPerGenerationRandomizer() {
        var ctx = F(), eventSource = ctx && ctx.eventSource;
        if (!eventSource || "function" != typeof eventSource.emit || eventSource.__naiSwitcherRandomWrapped) return !1;
        var originalEmit = eventSource.emit;
        eventSource.emit = function(eventName) {
            if ("generate-image-request" === eventName) try { nlRandomizeForGeneration() } catch (err) { console.log("[NAI] 生图前随机失败", err) }
            if(eventName==='generate-image-request'||eventName==='generate-image-response'){
                try{nlScenes.trail.event(eventName,arguments[1])}catch(err){console.warn('[NAI] 足迹统计失败',err)}
            }
            return originalEmit.apply(this, arguments)
        };
        eventSource.__naiSwitcherRandomWrapped = !0;
        return !0
    }

    function B() {
        const e = s.getElementById(r).querySelector('.nl-body[data-view="parse"]'),
            t = c;
        nlEnsureDefaultParamGroup();
        var currentParamGroup = nlGetActiveParamGroup(),
            currentParamGroups = nlGetParamGroups(),
            currentNaiParams = currentParamGroup && currentParamGroups[currentParamGroup] && currentParamGroups[currentParamGroup].params ? currentParamGroups[currentParamGroup].params : nlReadAllNaiParams(),
            currentParamKeys = Object.keys(currentParamGroups).sort(function(a,b){ return a===NL_DEFAULT_PARAM_GROUP?-1:b===NL_DEFAULT_PARAM_GROUP?1:a.localeCompare(b,"zh-CN"); }),
            currentParamOptions = currentParamKeys.map(function(g){ return '<option value="'+k(g)+'"'+(g===currentParamGroup?' selected':'')+'>'+k(g)+'</option>'; }).join(""),
            floatingImage = (_getNaiSettings() || {}).floatingBallImage || "";
        const currentName = !t && !floatingImage ? (nlCurrentPresetName() || "").trim() : "";
        const previewImage = floatingImage || (currentName && Object.values(_getNaiSettings()?.entries || {}).find(entry=>entry?.name?.trim()===currentName)?.thumb);
        e.innerHTML = `\n<div class="nl-drop" id="nl-drop" style="${t?"display:none;":""}">点击或拖入 NovelAI / SD 图片解析提示词</div>\n<input type="file" id="nl-file" accept="image/*" style="display:none;">\n<div class="nl-drop" id="nl-directimport" style="margin-top:10px;${t?"display:none;":""}">直接导入（手动填写）</div>\n<div class="nl-field" id="nl-floating-settings" style="margin-top:10px;border:1px solid rgba(120,140,160,.25);border-radius:10px;padding:10px;background:rgba(255,255,255,.5);${t?"display:none;":""}"><style>
#nl-floating-settings .nl-ball-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;line-height:1.5}
#nl-floating-settings label{display:flex!important;flex-direction:row!important;align-items:center;gap:7px;cursor:pointer;margin:0}
#nl-floating-settings label input{margin:0;flex:none}
#nl-floating-settings .nl-ball-tools{display:grid;grid-template-columns:36px repeat(2,minmax(0,1fr));align-items:center;gap:8px;margin-top:12px}
#nl-floating-settings .nl-ball-tools button{font-size:12px!important;min-width:0;padding:6px 4px!important;min-height:34px!important;white-space:normal}
#nl-floating-preview{width:36px;height:36px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:rgba(120,140,160,.12);font-size:10px}
#nl-floating-settings .nl-ball-row{flex-wrap:wrap}
#nl-floating-settings .nl-ball-switches{display:flex;align-items:center;gap:14px;margin-left:auto;white-space:nowrap}
</style><div class="nl-ball-row"><strong>悬浮球</strong><label><input type="checkbox" aria-label="开启悬浮球" id="nl-floating-toggle"${nlGetFloatingEnabled()?" checked":""}>开启</label></div>
<div class="nl-ball-tools"><div id="nl-floating-preview">${previewImage?`<img src="${k(previewImage)}" style="width:100%;height:100%;object-fit:cover;">`:'当前'}</div><button class="nl-btn ghost" id="nl-floating-image-pick">选择图片</button><button class="nl-btn ghost" id="nl-floating-image-reset"${floatingImage?'':' disabled'}>恢复预设图</button><input type="file" id="nl-floating-image-file" accept="image/*" style="display:none;"></div></div>\n<div class="nl-field" id="nl-settings-nai-params" style="margin-top:10px;border:1px solid rgba(120,140,160,.25);border-radius:10px;padding:10px;background:rgba(255,255,255,.5);${t?"display:none;":""}"><div style="font-size:13px;color:#566472;font-weight:600;margin-bottom:8px;">智绘姬参数</div><div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;"><select class="nl-input" id="nl-set-param-group" style="flex:1 1 auto;min-width:0;margin:0;">${currentParamOptions || '<option value="">（暂无参数组）</option>'}</select><button class="nl-btn ghost nl-set-param-btn" data-pa="new" style="flex:0 0 auto;font-size:11px!important;padding:4px 6px!important;min-height:26px!important;line-height:1.1!important;">新建</button><button class="nl-btn ghost nl-set-param-btn" data-pa="rename" style="flex:0 0 auto;font-size:11px!important;padding:4px 6px!important;min-height:26px!important;line-height:1.1!important;">重命名</button><button class="nl-btn ghost nl-set-param-btn" data-pa="del" style="flex:0 0 auto;font-size:11px!important;padding:4px 6px!important;min-height:26px!important;line-height:1.1!important;">删组</button></div><div id="nl-set-param-fields" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">${nlRenderParamFieldInputs("nl-set-pf-", nlLiveParams(currentNaiParams))}</div></div>\n<div id="nl-result" style="${t?"":"display:none;"}"><div class="nl-field"><div class="nl-label"><span>来源：${t?k(t.source||""):""}</span></div>${t&&t.thumb?`<img src="${k(t.thumb)}" class="nl-dimg" id="nl-parse-thumb" style="max-height:200px;margin-bottom:6px;cursor:pointer;" title="点击更换">`:'<div id="nl-parse-thumb" style="cursor:pointer;text-align:center;padding:16px;border:1px dashed rgba(120,140,160,.3);border-radius:10px;color:#8a97a4;font-size:13px;">点击上传预览图（可选）</div>'}<input type="file" id="nl-parse-thumbfile" accept="image/*" style="display:none;"></div><div class="nl-field"><div class="nl-label"><span>正面提示词</span><span class="nl-acts" style="display:inline-flex;align-items:center;gap:9px;"><span class="nl-copy" data-copy="pos" style="cursor:pointer;color:#7a8794;font-size:14px;line-height:1;" title="复制">⧉</span><span class="nl-expand" data-exp="pos" style="cursor:pointer;color:#7a8794;font-size:18px;line-height:1;" title="展开">⤢</span></span></div><textarea class="nl-ta" id="nl-pos">${t?k(t.positive||""):""}</textarea></div><div class="nl-field"><div class="nl-label"><span>负面提示词</span><span class="nl-acts" style="display:inline-flex;align-items:center;gap:9px;"><span class="nl-copy" data-copy="neg" style="cursor:pointer;color:#7a8794;font-size:14px;line-height:1;" title="复制">⧉</span><span class="nl-expand" data-exp="neg" style="cursor:pointer;color:#7a8794;font-size:18px;line-height:1;" title="展开">⤢</span></span></div><textarea class="nl-ta" id="nl-neg">${t?k(t.negative||""):""}</textarea></div><div class="nl-field"><div class="nl-label"><span>命名</span></div><input class="nl-input" id="nl-name" placeholder="给这组提示词起个名字，例如：清冷古风少女"></div><div class="nl-field"><div class="nl-label"><span>预设标签</span></div><div class="nl-tags" id="nl-parse-tags" style="cursor:pointer;min-height:32px;padding:6px;border:1px solid rgba(120,140,160,.25);border-radius:10px;background:rgba(255,255,255,.7);"><span class="nl-tag" style="color:#8a97a4;border:1px dashed #aaa;background:transparent;">点击选择标签</span></div></div><div class="nl-btnrow"><button class="nl-btn ghost" id="nl-parse-close" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">关闭</button><button class="nl-btn" id="nl-save" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">保存到收藏库</button></div>\n</div>`;
        if (t) {
            var parsedOptionsHtml = nlParsedOptionHtml(t), nameField = e.querySelector("#nl-name");
            parsedOptionsHtml && nameField && nameField.closest(".nl-field").insertAdjacentHTML("beforebegin", parsedOptionsHtml);
            e.querySelectorAll(".nl-parsed-param").forEach(function(input){ input.addEventListener("change", function(){ nlRememberParsed(input.dataset.param,input.checked); t.selectedParamKeys = Array.from(e.querySelectorAll(".nl-parsed-param:checked")).map(function(x){ return x.getAttribute("data-param") }) }) });
            var parsedVibeMaster = e.querySelector(".nl-parsed-vibe-master");
            parsedVibeMaster && parsedVibeMaster.addEventListener("change", function(){ nlRememberParsed("vibe",parsedVibeMaster.checked); t.selectedVibeIndexes = parsedVibeMaster.checked ? (t.parsedVibes || []).map(function(_,i){ return i }) : [] })
        }
        if (!t) {
            var floatingSettings = e.querySelector("#nl-floating-settings"), resultBox = e.querySelector("#nl-result");
            floatingSettings && floatingSettings.insertAdjacentHTML("afterend", '<div class="nl-field" id="nl-random-settings" style="margin-top:10px;border:1px solid rgba(120,140,160,.25);border-radius:10px;padding:10px;background:rgba(255,255,255,.5);"></div>');
            resultBox && resultBox.insertAdjacentHTML("beforebegin", '<div id="nl-transfer-actions" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;"><button class="nl-btn ghost" id="nl-package-import" style="font-size:13px!important;padding:9px!important;">导入</button><button class="nl-btn" id="nl-package-export" style="font-size:13px!important;padding:9px!important;">导出</button></div><input type="file" id="nl-package-file" accept=".zip,.json,application/zip,application/json" style="display:none;">');
            nlMountTransfer(e);
            nlScenes.renderOptions(floatingSettings);
            var packageImport = e.querySelector("#nl-package-import"), packageExport = e.querySelector("#nl-package-export"), packageFile = e.querySelector("#nl-package-file");
            packageImport && packageFile && packageFile.addEventListener("change", async function(ev) {
                var file = ev.target.files && ev.target.files[0];
                if (!file) return;
                packageImport.textContent = "正在导入...";
                packageImport.disabled=packageExport.disabled=true;
                try { var result = await nlImportGalleryPackage(file); result && (B(), nlRefreshFloatingBall(), R(!1)) }
                catch (err) { E("导入失败：" + (err && err.message || err), "error", 5000) }
                finally { packageImport.disabled=packageExport.disabled=false; packageImport.textContent = "导入"; packageFile.value = "" }
            });
            nlRenderRandomSettings(e.querySelector("#nl-random-settings")).catch(function(err){ console.log("[NAI] 随机设置加载失败", err) })
        }
        const n = e.querySelector("#nl-parse-tags");

        function a() {
            d.length ? n.innerHTML = d.map(e => `<span class="nl-tag">${k(e)}</span>`).join("") : n.innerHTML = '<span class="nl-tag" style="color:#8a97a4;border:1px dashed #aaa;background:transparent;">点击选择标签</span>'
        }
        a(), n.addEventListener("click", () => {
            f();
            const e = new Set(d),
                t = s.createElement("div");

            function n() {
                return f().map(t => {
                    const n = e.has(t);
                    return `<div class="nl-tagpicker-item${n?" checked":""}" data-cat="${k(t)}"><div class="nl-tcheck">${n?"✓":""}</div><div class="nl-tname">${k(t)}</div></div>`
                }).join("")
            }
            t.className = "nl-tagpicker", t.innerHTML = `<div class="nl-tagpicker-box"><div class="nl-tagpicker-title">选择预设标签</div><div id="nl-ptaglist">${n()}</div><div class="nl-tagpicker-foot"><button class="nl-btn ghost" id="nl-ptagadd" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">新建标签</button><button class="nl-btn ghost" id="nl-ptagcancel" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">取消</button><button class="nl-btn" id="nl-ptagok" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">确定</button></div></div>`;
            s.getElementById(r).querySelector(".nl-box").appendChild(t), t.addEventListener("click", n => {
                n.target === t && t.remove();
                const r = n.target.closest(".nl-tagpicker-item");
                if (r) {
                    const t = r.getAttribute("data-cat");
                    e.has(t) ? e.delete(t) : e.add(t), r.classList.toggle("checked"), r.querySelector(".nl-tcheck").textContent = e.has(t) ? "✓" : ""
                }
            }), t.querySelector("#nl-ptagadd").addEventListener("click", async () => {
                const r = await nlName("新建标签");
                r && x(r) && (e.add(r.trim()), t.querySelector("#nl-ptaglist").innerHTML = n())
            }), t.querySelector("#nl-ptagcancel").addEventListener("click", () => t.remove()), t.querySelector("#nl-ptagok").addEventListener("click", () => {
                d = Array.from(e).filter(e => e), a(), t.remove()
            })
        });
        const i = e.querySelector("#nl-file"),
            o = e.querySelector("#nl-drop");
        o.addEventListener("click", () => i.click()), i.addEventListener("change", e => {
            e.target.files[0] && H(e.target.files[0])
        }), ["dragenter", "dragover"].forEach(e => o.addEventListener(e, e => {
            e.preventDefault(), o.classList.add("drag")
        })), ["dragleave", "drop"].forEach(e => o.addEventListener(e, e => {
            e.preventDefault(), o.classList.remove("drag")
        })), o.addEventListener("drop", e => {
            const t = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            t && H(t)
        });
        const l = e.querySelector("#nl-directimport");
        if (!t && l) {
            l.insertAdjacentHTML("afterend", '<div class="nl-drop" id="nl-image-url" style="margin-top:10px;">URL 导入（图片链接）</div>');
            var imageUrlButton = e.querySelector("#nl-image-url");
            imageUrlButton.addEventListener("click", async function() {
                if (imageUrlButton.dataset.loading === "1") return;
                var input = await nlAsk({title:"URL 导入",field:"url",message:"粘贴 NovelAI 或 SD 原图直链。图片需保留提示词元数据。",action:"解析图片"});
                if (!(input = (input || "").trim())) return;
                var controller = new AbortController(), timer;
                try {
                    var url = new URL(input);
                    if (!/^https?:$/.test(url.protocol)) throw new Error("仅支持 HTTP 或 HTTPS 图片链接");
                    if (url.username || url.password) throw new Error("链接不能包含账号密码");
                    imageUrlButton.dataset.loading = "1";
                    imageUrlButton.textContent = "正在下载图片...";
                    timer = setTimeout(function(){ controller.abort() }, 30000);
                    var response = await fetch(url.href, { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
                    if (!response.ok) throw new Error("下载失败（HTTP " + response.status + "）");
                    var blob = await response.blob();
                    if (/text\/html|application\/json/i.test(blob.type)) throw new Error("链接返回的不是图片，请使用原图直链");
                    clearTimeout(timer);
                    await H(blob);
                } catch (err) {
                    E("URL 导入失败：" + (err.name === "AbortError" ? "下载超时" : err instanceof TypeError ? "链接无效或下载失败，请检查原图直链和跨域权限" : err.message || err), "error", 6000);
                } finally {
                    clearTimeout(timer);
                    imageUrlButton.dataset.loading = "";
                    imageUrlButton.textContent = "URL 导入（图片链接）";
                }
            });
        }


        l && l.addEventListener("click", () => {
            c = {
                source: "手动导入",
                positive: "",
                negative: "",
                thumb: ""
            }, B()
        }), e.querySelectorAll(".nl-copy").forEach(t => {
            t.addEventListener("click", () => {
                V("pos" === t.getAttribute("data-copy") ? e.querySelector("#nl-pos").value : e.querySelector("#nl-neg").value)
            })
        });
        e.querySelectorAll(".nl-expand").forEach(x => {
            x.addEventListener("click", () => {
                var ta = x.closest(".nl-field").querySelector("textarea");
                if (ta) {
                    var bg = ta.getAttribute("data-big") === "1";
                    ta.style.height = bg ? "" : "50vh";
                    ta.setAttribute("data-big", bg ? "0" : "1")
                }
            })
        });
        const p = e.querySelector("#nl-parse-thumb"),
            u = e.querySelector("#nl-parse-thumbfile");
        p && u && (p.addEventListener("click", () => u.click()), u.addEventListener("change", async e => {
            const t = e.target.files[0];
            if (t) try {
                const e = await C(t);
                        if (c && e && p.isConnected) {
                            c.thumb = e;
                            c.originalFile = t;
                            const img = s.createElement("img");
                            img.src = e;
                            img.className = "nl-dimg";
                            img.style.cssText = "max-height:200px;display:block;margin:auto";
                            if (p.tagName === "IMG") p.src = e;
                            else {p.style.cssText="cursor:pointer";p.replaceChildren(img)}
                            u.value = "";
                        }
            } catch (e) {
                E("图片处理失败", "error")
            }
        }));
        (function(){
            var box = e.querySelector("#nl-settings-nai-params"),
                sel = e.querySelector("#nl-set-param-group"),
                fields = e.querySelector("#nl-set-param-fields");
            if (!box || !sel || !fields) return;
            function cur(){ return sel.value || nlGetActiveParamGroup() || NL_DEFAULT_PARAM_GROUP; }
            function keys(){ var gs = nlGetParamGroups(); return Object.keys(gs).sort(function(a,b){ return a===NL_DEFAULT_PARAM_GROUP?-1:b===NL_DEFAULT_PARAM_GROUP?1:a.localeCompare(b,"zh-CN"); }); }
            function refresh(group){
                var gs = nlGetParamGroups(), ks = keys(), cg = group || cur();
                if (!ks.length){ nlEnsureDefaultParamGroup(); gs = nlGetParamGroups(); ks = keys(); }
                if (!gs[cg]) cg = gs[NL_DEFAULT_PARAM_GROUP] ? NL_DEFAULT_PARAM_GROUP : ks[0];
                sel.innerHTML = ks.map(function(g){ return '<option value="'+k(g)+'"'+(g===cg?' selected':'')+'>'+k(g)+'</option>'; }).join("");
                sel.value = cg || "";
                fields.innerHTML = nlRenderParamFieldInputs("nl-set-pf-", gs[cg] && gs[cg].params || nlReadAllNaiParams());
                bindFields();
            }
            function saveApply(ev){
                var cg = cur();
                if (!cg) return;
                if (ev.target.dataset.pf === "novelaimode") {
                    const model = ev.target.value;
                    const next = { ...nlGetParamGroups()[cg]?.params, novelaimode: model };
                    nlWriteAllNaiParams(next);
                        const synced = { ...nlReadAllNaiParams(), ...next, novelaimode: model };
                        if (!Object.hasOwn(next,"novelai_seed")) delete synced.novelai_seed;
                    const hostUcp = (window.parent?.document || s).getElementById("UCP_novelai");
                    if (hostUcp?.options?.length && !Array.from(hostUcp.options).some(o => o.value === String(synced.UCP_novelai ?? ""))) {
                        synced.UCP_novelai = hostUcp.value;
                    }
                    nlSaveParamGroup(cg, synced);
                    refresh(cg);
                    nlRefreshVisibleParamInputs(cg);
                    return;
                }
                ev && ev.target && ev.target.getAttribute("data-pf") === "novelai_size" && nlSyncParamSizeInputs(fields, "nl-set-pf-");
                const field = ev.target, key = field.dataset.pf;
                const patch = { [key]: field.type === "checkbox" ? field.checked : field.value };
                const saved = { ...nlGetParamGroups()[cg]?.params };
                if (key === "novelai_width" || key === "novelai_height") {
                    const other = key === "novelai_width" ? "novelai_height" : "novelai_width";
                    const input = fields.querySelector("#nl-set-pf-" + other);
                    if (input?.value) saved[other] = input.value;
                    const nextSize = nlResolveSizeValue(key === "novelai_width" ? patch[key] : saved.novelai_width, key === "novelai_height" ? patch[key] : saved.novelai_height);
                    patch.novelai_size = nextSize;
                    const size = fields.querySelector("#nl-set-pf-novelai_size");
                    if (size) size.value = nextSize;
                }
                nlSaveParamGroup(cg, { ...saved, ...patch });
                nlWriteAllNaiParams(patch);
            }
            function bindFields(){
                fields.querySelectorAll("[data-pf]").forEach(function(el) {
                    el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", saveApply)
                });
            }
            sel.addEventListener("change", function(){
                refresh(sel.value);
                nlApplyParamGroup(sel.value);
            });
            box.querySelectorAll(".nl-set-param-btn").forEach(function(btn){
                btn.addEventListener("click", async function(){
                    var act = btn.getAttribute("data-pa"), cg = cur();
                    if (act === "new") {
                        var nm = await nlName("新建参数组");
                        if (!nm || !(nm = nm.trim())) return;
                        if (nlGetParamGroups()[nm]) return void E("已存在同名参数组", "error");
                        nlCreateParamGroup(nm, nlReadParamFieldInputs(fields, "nl-set-pf-"));
                        refresh(nm); nlApplyParamGroup(nm); E("已创建并启用参数组「"+nm+"」", "success");
                    } else if (act === "rename") {
                        if (!cg) return void E("暂无参数组", "warning");
                        if (cg === NL_DEFAULT_PARAM_GROUP) return void E("默认组不可重命名", "warning");
                        var nn = await nlName("重命名参数组",cg);
                        if (!nn || !(nn = nn.trim()) || nn === cg) return;
                        if (nlGetParamGroups()[nn]) return void E("已存在同名参数组", "error");
                        nlRenameParamGroup(cg, nn) ? (refresh(nn), nlApplyParamGroup(nn), E("已重命名为「"+nn+"」", "success")) : E("重命名失败", "error");
                    } else if (act === "del") {
                        if (!cg) return void E("暂无参数组", "warning");
                        if (cg === NL_DEFAULT_PARAM_GROUP) return void E("默认组不可删除", "warning");
                        if (!await nlDelete("删除参数组「"+cg+"」？")) return;
                        nlDeleteParamGroup(cg) ? (refresh(""), nlApplyParamGroup(cur()), E("已删除参数组「"+cg+"」", "success")) : E("删除失败", "error");
                    }
                })
            });
            bindFields();
        })();
        const originalCheck = nlOriginalToggle(e.querySelector(t ? "#nl-parse-thumb" : "#nl-image-url"),t);
        var ft = e.querySelector("#nl-floating-toggle");
        ft && ft.addEventListener("change", function() {
            nlSetFloatingEnabled(ft.checked)
        });
        var floatingPick = e.querySelector("#nl-floating-image-pick"), floatingFile = e.querySelector("#nl-floating-image-file"), floatingReset = e.querySelector("#nl-floating-image-reset");
        floatingPick && floatingFile && (floatingPick.addEventListener("click", function(){ floatingFile.click() }), floatingFile.addEventListener("change", async function(){
            var file = floatingFile.files && floatingFile.files[0];
            if (!file) return;
            var image = await C(file);
            if (!image) return void E("悬浮球图片读取失败", "error");
            var ns = _getNaiSettings();
            ns && (ns.floatingBallImage = image, _saveNaiSettings());
            nlRefreshFloatingBall(), E("悬浮球图片已更新", "success"), B()
        }));
        floatingReset && floatingReset.addEventListener("click", function(){
            var ns = _getNaiSettings();
            ns && (ns.floatingBallImage = "", _saveNaiSettings());
            nlRefreshFloatingBall(), E("已恢复显示当前预设图片", "success"), B()
        });
        const v = e.querySelector("#nl-parse-close");
        v && v.addEventListener("click", () => {
            c = null, d = [], B()
        });
        const b = e.querySelector("#nl-save");
        b && b.addEventListener("click", async () => {
            const t = (e.querySelector("#nl-name").value || "").trim();
            if (!t) return void E("请先给这组提示词起个名字", "warning");
            if (t in Object.prototype) return E("请换一个预设名", "warning");
            d.length || (d = ["未分类"]);
            var n = null,
                _allrecs = [];
            try {
                _allrecs = await I.all();
                n = _allrecs.find(e => (e.name || "").trim() === t) || null
            } catch (e) {}
            if (n && !await nlAsk({title:"覆盖同名预设",action:"覆盖",danger:true,message:"已存在名为「" + t + "」的预设，继续保存将覆盖它，是否继续？"})) return;
            const positivePrompt = e.querySelector("#nl-pos").value || "",
                negativePrompt = e.querySelector("#nl-neg").value || "",
                duplicatePreset = nlFindDuplicatePresetContent(_allrecs, {
                    positive: positivePrompt,
                    negative: negativePrompt
                }, n && n.id);
            if (duplicatePreset && !await nlAsk({title:"发现相同内容",action:"继续保存",message:"已存在内容相同的预设「" + (duplicatePreset.name || "未命名") + "」，仍要继续保存吗？"})) return;
            var hasParsedOptions = !!(c && (Object.keys(c.parsedParams || {}).length || (c.parsedVibes || []).length)), selectedParamKeys = hasParsedOptions ? Array.from(e.querySelectorAll(".nl-parsed-param:checked")).map(function(input){ return input.getAttribute("data-param") }) : [], selectedParams = {};
            selectedParamKeys.forEach(function(key){ if ("__size__" === key) ["novelai_size","novelai_width","novelai_height"].forEach(function(sizeKey){ sizeKey in c.parsedParams && (selectedParams[sizeKey] = c.parsedParams[sizeKey]) }); else key in c.parsedParams && (selectedParams[key] = c.parsedParams[key]) });
            var vibeMaster = e.querySelector(".nl-parsed-vibe-master"), selectedVibeIndexes = hasParsedOptions && vibeMaster && vibeMaster.checked ? (c.parsedVibes || []).map(function(_,i){ return i }) : [], missingVibeCount = selectedVibeIndexes.filter(function(i){ return !(c.parsedVibes[i] && c.parsedVibes[i].available) }).length, parsedVibeName = selectedVibeIndexes.length ? t + " Vibe" : "", parsedVibeGroup = "";
            if(parsedVibeName){
                b.disabled=true;
                try{parsedVibeGroup=await nlSaveParsedVibes(c,selectedVibeIndexes,parsedVibeName)}
                catch(err){return E("保存失败："+err.message,"error",6000)}
                finally{b.disabled=false}
            }
            missingVibeCount && E("检测到 "+missingVibeCount+" 个 Vibe 参数，但图片未包含对应参考数据，无法恢复这些 Vibe", "warning", 5000);
            const vibeBinding = parsedVibeGroup ? {
                    vibeEnabled: !0,
                    vibeGroup: parsedVibeGroup,
                    vibeStrengths: {}
                } : n ? {
                    vibeEnabled: !!n.vibeEnabled,
                    vibeGroup: n.vibeGroup || "默认组",
                    vibeStrengths: n.vibeStrengths || {}
                } : {
                    vibeEnabled: !1,
                    vibeGroup: "默认组",
                    vibeStrengths: {}
                },
                importedParams = Object.keys(selectedParams).length > 0,
                independent = importedParams || !!(n?.naiParamsSelected || (!n?.naiParamGroup && n?.naiModel)),
                group = independent ? "" : n?.naiParamGroup || nlGetActiveParamGroup() || NL_DEFAULT_PARAM_GROUP,
                naiParams = importedParams ? selectedParams : independent ? nlOwnParams(n) : n?.naiParams || nlGetParamGroups()[group]?.params || nlReadAllNaiParams(),
                r = {
                    id: n ? n.id : S(),
                    name: t,
                    category: d.slice(),
                    positive: positivePrompt,
                    negative: negativePrompt,
                    source: c && c.source || "",
                    thumb: c && c.thumb || n && n.thumb || "",
                    createdAt: n && n.createdAt || Date.now(),
                    sortOrder: n && typeof n.sortOrder === "number" ? n.sortOrder : (_allrecs.reduce((m, x) => typeof x.sortOrder === "number" && x.sortOrder < m ? x.sortOrder : m, 0) - 1),
                    vibeEnabled: vibeBinding.vibeEnabled,
                    vibeGroup: vibeBinding.vibeGroup,
                    vibeStrengths: vibeBinding.vibeStrengths,
                    naiSampler: naiParams.novelai_sampler,
                    naiSteps: naiParams.novelai_steps,
                    naiPromptGuidance: naiParams.nai3Scale,
                    naiPromptGuidanceRescale: naiParams.cfg_rescale,
                    naiParamGroup: group,
                    naiParams: { ...naiParams },
                    independentParams: n?.independentParams,
                    naiParamsSelected: independent
                };
            try {
                await nlSavePicture(r,n,c && c.originalFile,originalCheck.checked);
                var a = !1;
                try {
                    a = !!Y(t, r.positive, r.negative);
                    if (a && nlCurrentPresetName().trim() === t) nlApplyPresetParams(r);
                } catch (e) {}
                E(a ? n ? "已覆盖并同步智绘姬预设" : "已保存到收藏库并同步为智绘姬预设" : n ? "已覆盖收藏库预设" : "已保存到收藏库", "success"), c = null, d = [], M("lib")
            } catch (e) {
                E("保存失败：" + (e && e.message ? e.message : e), "error")
            }
        })
    }
    async function H(e) {
        E("解析中...", "info");
        try {
            c = await T(e), c.originalFile = c.thumb ? e : null, c.positive || c.negative ? E("解析成功", "success") : E("未在图片中找到提示词元数据", "warning")
        } catch (e) {
            c = null, E("解析失败：" + (e && e.message ? e.message : e), "error")
        }
        B()
    }

    function V(e) {
        try {
            navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(e).then(() => E("已复制", "success"), () => U(e)) : U(e)
        } catch (t) {
            U(e)
        }
    }

    function U(e) {
        try {
            const t = s.createElement("textarea");
            t.value = e, t.style.position = "fixed", t.style.opacity = "0", s.body.appendChild(t), t.select(), s.execCommand("copy"), s.body.removeChild(t), E("已复制", "success")
        } catch (e) {
            E("复制失败", "error")
        }
    }
    const nlSearchCache = new WeakMap();
    function nlSearchEntries(entries, query) {
        if (!query) return entries;
        const names = [], prompts = [];
        for (const item of entries) {
            if ((item.name || "").toLowerCase().includes(query)) {
                names.push(item);
                continue;
            }
            let cached = nlSearchCache.get(item);
            if (!cached || cached.positive !== item.positive || cached.negative !== item.negative) {
                cached = { positive: item.positive, negative: item.negative,
                    pos: (item.positive || "").toLowerCase(), neg: (item.negative || "").toLowerCase() };
                nlSearchCache.set(item, cached);
            }
            if (cached.pos.includes(query) || cached.neg.includes(query)) prompts.push(item);
        }
        return names.concat(prompts);
    }

    async function nlSaveOrder(ids) {
        const ns = _getNaiSettings();
        const entries = ns && ns.entries;
        const records = entries || Object.fromEntries((await I.all()).map(item => [item.id, item]));
        let changed = false;
        for (const [index,id] of ids.entries()) {
            const item = records[id];
            if (!item || item.sortOrder === index) continue;
            item.sortOrder = index;
            changed = true;
            if (!entries) await I.put(item);
        }
        if (entries && changed) _saveNaiSettings();
    }

    var J = !1;
    async function R(nlSync) {
        const e = s.getElementById(r),
            t = e && e.querySelector('.nl-body[data-view="lib"]');
        if (!t) return;
        if (nlSync !== false) await nlEnsureMigration();
        if (!1 !== nlSync) await async function() {
            if (!J) {
                J = !0;
                try {
                    var e = W();
                    if (!e || !e.yushe) return;
                    var t = Object.keys(e.yushe);
                    if (!t.length) return;
                    var n = [];
                    try {
                        n = await I.all()
                    } catch (e) {
                        n = []
                    }
                    for (var r = Object.create(null), a = 0; a < n.length; a++) {
                        var i = n[a],
                            o = (i.name || "").trim();
                        if (!r[o]) r[o] = i;


                    }
                    for (var l = f(), s = "智绘姬预设", c = new Set(y()), d = !1, p = 0; p < t.length; p++) {
                        var u = t[p],
                            v = (u || "").trim();
                        if (!c.has(v)) {
                            var b = e.yushe[u] || {},
                                g = b.fixedPrompt || "";
                            b.fixedPrompt_end && (g = g ? g + ", " + b.fixedPrompt_end : b.fixedPrompt_end);
                            var x = b.negativePrompt || "",
                                h = r[v];
                            if (h) {
                                if (h.positive !== g || h.negative !== x) {
                                    h.positive = g, h.negative = x;
                                    try {
                                        await I.put(h)
                                    } catch (e) {}
                                }
                            } else {
                                var w = {
                                    id: S(),
                                    name: u,
                                    category: [s],
                                    positive: g,
                                    negative: x,
                                    source: "智绘姬",
                                    thumb: "",
                                    createdAt: Date.now()
                                };
                                try {
                                    await I.put(w), r[v] = w
                                } catch (e) {}!d && l.indexOf(s) < 0 && (l.push(s), m(l), d = !0)
                            }
                        }
                    }
                } catch (e) {} finally {
                    J = !1
                }
            }
        }();
        let n = [];
        try {
            n = await I.all()
        } catch (e) {
            n = []
        }
        var a = "";
        try {
            var i = W();
            i && (a = i.yusheid_novelai || "")
        } catch (e) {}
        n.sort((e, t) => {
            var ec = e.name === a,
                tc = t.name === a;
            if (ec && !tc) return -1;
            if (tc && !ec) return 1;
            var eo = typeof e.sortOrder === "number",
                to = typeof t.sortOrder === "number";
            if (eo && to) return e.sortOrder - t.sortOrder;
            if (eo) return -1;
            if (to) return 1;
            return (t.createdAt || 0) - (e.createdAt || 0)
        });
        const o = f(),
            l = {};
        n.forEach(e => {
            h(e).forEach(e => {
                l[e] = !0
            })
        });
        const c = ["__all__"].concat(o.filter(e => l[e]));
        Object.keys(l).forEach(e => {
            c.indexOf(e) < 0 && c.push(e)
        });
        const d = "__all__" === p ? n : n.filter(e => h(e).includes(p)),
            $ = u.trim().toLowerCase(),
            j = c.map(e => {
                const t = "__all__" === e ? "全部" : e;
                return `<span class="nl-chip${e===p?" active":""}" data-fcat="${k(e)}">${k(t)}</span>`
            }).join("") + '<span class="nl-chip" id="nl-addcat-chip" data-fcat="__addnew__" style="font-size:14px;cursor:pointer;">+</span>';
        let q;
        q = d.length ? `<div class="nl-grid${"list"===v?" list-mode":""}" id="nl-results">` + d.map(e => {
            const t = e.thumb ? `<img class="nl-thumb" draggable="false" oncontextmenu="return false" src="${k(e.thumb)}" decoding="async" loading="lazy">` : '<div class="nl-thumb empty">&#128247;</div>';
            return `<div oncontextmenu="return false" class="nl-card${e.name===a?" is-current":""}${b&&g.has(e.id)?" selected":""}" data-id="${k(e.id)}">${t}<div class="nl-cardinfo"><div class="nl-cardname">${k(e.name||"未命名")}</div><div class="nl-tags">${h(e).map(e=>`<span class="nl-tag">${k(e)}</span>`).join("")}</div></div>\n</div>`
        }).join("") + '</div><div class="nl-empty" id="nl-search-empty" style="display:none;">没有匹配的预设</div>' : '<div class="nl-empty">还没有收藏，去"导入预设"标签添加吧</div>', t.innerHTML = `
<div style="margin-bottom:10px;"><div class="nl-chips" id="nl-filter">${j}</div>
</div>
<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;"><div class="nl-search-wrap"><input type="text" class="nl-search" id="nl-search-input" placeholder="搜索名称或提示词..." value="${k(u)}"></div><span class="nl-viewtoggle" id="nl-viewtoggle" title="${"grid"===v?"列表视图":"网格视图"}">${"grid"===v?"☰":"☷"}</span><span class="nl-viewtoggle" id="nl-randpick" title="随机抽取">⚄</span><span class="nl-viewtoggle" id="nl-multisel-btn" title="多选" style="${b?"background:var(--nl-accent);color:#fff;border-color:var(--nl-accent);":""}">${b?"✕":"☑"}</span>
</div>
${b?'<div class="nl-multibar" id="nl-multibar"><span style="font-size:13px;color:#566472;" id="nl-selcount">已选 0 项</span><button class="nl-btn ghost" id="nl-sel-all" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">全选</button><button class="nl-btn ghost" id="nl-sel-tag" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">改标签</button><button class="nl-btn ghost" id="nl-sel-auto" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">自动分类</button><button class="nl-btn danger" id="nl-sel-del" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">删除</button></div>':""}
${q}`;
        t._nlCurrentResults = d;
        t.querySelectorAll(".nl-chip[data-fcat]").forEach(e => {
            e.addEventListener("click", async () => {
                const t = e.getAttribute("data-fcat");
                if ("__addnew__" === t) {
                    const e = await nlName("新建标签");
                    return void(e && x(e) && (E("已添加标签：" + e.trim(), "success"), R(!1)))
                }
                p = t, R(!1)
            })
        });
        var _ = t.querySelector("#nl-viewtoggle");
        _ && _.addEventListener("click", () => {
            v = "grid" === v ? "list" : "grid", R(!1)
        });
        var RB = t.querySelector('#nl-randpick');
        RB && RB.addEventListener('click', function() {
            var host = s.getElementById(r);
            if (!host) return;
            var ex = host.querySelector('#nl-randmask');
            if (ex) ex.remove();
            var picks = [],
                sel = null;
            var mask = s.createElement('div');
            mask.id = 'nl-randmask';
            mask.setAttribute('style', 'position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(20,24,30,.5);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);');

            function sample() {
                var arr = d.slice();
                if (!arr.length) return [];
                var out = [],
                    pool = arr.slice();
                for (var i = 0; i < 6; i++) {
                    if (!pool.length) pool = arr.slice();
                    out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
                }
                return out;
            }

            function render() {
                picks = sample();
                sel = null;
                if (!picks.length) {
                    mask.innerHTML = '<div class="nl-rempty" style="background:rgba(255,255,255,.82);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.6);border-radius:18px;padding:26px;color:#2a3640;font-size:14px;text-align:center;box-shadow:0 18px 50px rgba(40,55,70,.28);">\u5f53\u524d\u5206\u7c7b\u6ca1\u6709\u53ef\u62bd\u53d6\u7684\u9884\u8bbe<div style="margin-top:16px;"><button class="nl-btn ghost" id="nl-rand-cancel" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">\u5173\u95ed</button></div></div>';
                    var cc = mask.querySelector('#nl-rand-cancel');
                    cc && cc.addEventListener('click', function() {
                        mask.remove();
                    });
                    return;
                }
                var cards = picks.map(function(e, idx) {
                    var thumb = e.thumb ? '<img src="' + k(e.thumb) + '" style="width:100%;height:100%;object-fit:cover;pointer-events:none;">' : '<div style="font-size:30px;color:#b3bcc6;">\u2605</div>';
                    return '<div class="nl-rcard" data-ri="' + idx + '" style="position:relative;aspect-ratio:3/4;border-radius:14px;cursor:pointer;overflow:hidden;box-shadow:0 6px 18px rgba(40,55,70,.22);transition:transform .3s,opacity .3s;transform-origin:center center;"><div class="nl-rback" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#e6f2ff;border:1px solid rgba(150,180,210,.45);"><span style="font-size:46px;color:#8fb3d9;text-shadow:0 2px 10px rgba(120,160,200,.45);line-height:1;">\u2736</span></div><div class="nl-rfront" style="position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;background:rgba(255,255,255,.95);padding:7px;"><div style="width:100%;flex:1;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:10px;">' + thumb + '</div><div style="font-size:12px;color:#2a3640;margin-top:6px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:100%;">' + k(e.name || '\u672a\u547d\u540d') + '</div></div></div>';
                }).join('');
                mask.innerHTML = '<div class="nl-rwrap" style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:min(380px,82vw);"><div class="nl-rgrid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;width:100%;">' + cards + '</div></div>';
                mask.querySelectorAll('.nl-rcard').forEach(function(cd) {
                    cd.addEventListener('click', function() {
                        reveal(+cd.getAttribute('data-ri'), cd);
                    });
                });
            }

            function reveal(ri, cd) {
                if (sel !== null) return;
                sel = ri;
                var back = cd.querySelector('.nl-rback'),
                    front = cd.querySelector('.nl-rfront');
                mask.querySelectorAll('.nl-rcard').forEach(function(o) {
                    if (o !== cd) {
                        o.style.opacity = '0';
                        o.style.transform = 'scale(.4)';
                        o.style.pointerEvents = 'none';
                    }
                });
                cd.style.zIndex = '5';
                cd.style.transition = 'transform .25s';
                cd.style.transform = 'rotateY(90deg)';
                setTimeout(function() {
                    back.style.display = 'none';
                    front.style.display = 'flex';
                    cd.style.transform = 'rotateY(0deg)';
                }, 250);
                setTimeout(function() {
                    mask.querySelectorAll('.nl-rcard').forEach(function(o) {
                        if (o !== cd) o.style.display = 'none';
                    });
                    var grid = mask.querySelector('.nl-rgrid');
                    if (grid) {
                        grid.style.gridTemplateColumns = '1fr';
                        grid.style.maxWidth = '180px';
                        grid.style.margin = '0 auto';
                    }
                    cd.style.transition = 'transform .3s';
                    cd.style.transform = 'none';
                    showBtns();
                }, 430);
            }

            function showBtns() {
                var wrap = mask.querySelector('.nl-rwrap');
                if (!wrap || wrap.querySelector('#nl-rand-btns')) return;
                var bar = s.createElement('div');
                bar.id = 'nl-rand-btns';
                bar.setAttribute('style', 'margin-top:22px;display:flex;gap:10px;justify-content:center;white-space:nowrap;opacity:0;transition:opacity .3s;');
                bar.innerHTML = '<button class="nl-btn ghost" id="nl-rand-cancel" style="font-size:14px!important;padding:9px 14px!important;min-height:40px!important;line-height:1.2!important;box-sizing:border-box!important;">\u53d6\u6d88</button><button class="nl-btn ghost" id="nl-rand-reroll" style="font-size:14px!important;padding:9px 14px!important;min-height:40px!important;line-height:1.2!important;box-sizing:border-box!important;">\u91cd\u65b0\u62bd\u53d6</button><button class="nl-btn" id="nl-rand-apply" style="font-size:14px!important;padding:9px 14px!important;min-height:40px!important;line-height:1.2!important;box-sizing:border-box!important;">\u8bbe\u4e3a\u9884\u8bbe</button>';
                wrap.appendChild(bar);
                requestAnimationFrame(function() {
                    bar.style.opacity = '1';
                });
                var c1 = bar.querySelector('#nl-rand-cancel');
                c1 && c1.addEventListener('click', function() {
                    mask.remove();
                });
                var c2 = bar.querySelector('#nl-rand-reroll');
                c2 && c2.addEventListener('click', function() {
                    render();
                });
                var c3 = bar.querySelector('#nl-rand-apply');
                c3 && c3.addEventListener('click', function() {
                    var e = picks[sel];
                    mask.remove();
                    applyPresetEntry(e);
                });
            }
            mask.addEventListener('click', function(ev) {
                if (ev.target === mask) mask.remove();
            });
            host.appendChild(mask);
            render();
        });
        const A = t.querySelector("#nl-search-input");
        const grid = t.querySelector("#nl-results"), empty = t.querySelector("#nl-search-empty");
        const cards = new Map();
        if (grid) for (const card of grid.children) cards.set(card.dataset.id, card);
        A && A.addEventListener("input", e => {
            u = e.target.value;
            const results = nlSearchEntries(d, u.trim().toLowerCase());
            t._nlCurrentResults = results;
            if (!grid) return;
            const visible = new Set(results.map(item => String(item.id)));
            for (const [id, card] of cards) {
                const display = visible.has(id) ? "" : "none";
                if (card.style.display !== display) card.style.display = display;
            }
            let next = grid.firstElementChild;
            for (const item of results) {
                while (next && next.style.display === "none") next = next.nextElementSibling;
                const card = cards.get(String(item.id));
                if (card === next) next = next.nextElementSibling;
                else if (card) grid.insertBefore(card, next);
            }
            if (empty) empty.style.display = results.length ? "none" : "";
        }), $ && A && A.dispatchEvent(new Event("input")), t.querySelectorAll(".nl-card").forEach(e => {
            e.addEventListener("click", () => {
                const n = e.getAttribute("data-id");
                if (t._nlDragSuppress) return;
                if (b) {
                    g.has(n) ? g.delete(n) : g.add(n), e.classList.toggle("selected");
                    var r = t.querySelector("#nl-selcount");
                    r && (r.textContent = "已选 " + g.size + " 项")
                } else {
                    if (e._nlClickT) {
                        clearTimeout(e._nlClickT);
                        e._nlClickT = null;
                        return applyCard();
                    }
                    e._nlClickT = setTimeout(function() {
                        e._nlClickT = null;
                        Q(n)
                    }, 260)
                }
            });
            async function applyCard() {
                if (b || t._nlDragSuppress) return;
                if (e._nlClickT) {
                    clearTimeout(e._nlClickT);
                    e._nlClickT = null
                }
                const id = e.getAttribute("data-id");
                try {
                    var ent = await I.get(id);
                    if (ent) applyPresetEntry(ent)
                } catch (err) {}
            }
            e.addEventListener("dblclick", () => { if (e._nlClickT) applyCard() });
        });
        (function() {
            if (b) return;
            if (p !== "__all__" || u.trim()) return;
            var cont = t,
                pressT = null,
                drag = null,
                sx = 0,
                sy = 0,
                gx = 0,
                gy = 0,
                bx = 0,
                by = 0,
                lastSwap = 0;

            function tmH(ev) {
                if (drag) ev.preventDefault();
            }

            function clearP() {
                if (pressT) {
                    clearTimeout(pressT);
                    pressT = null;
                }
            }

            function snap() {
                var m = {};
                cont.querySelectorAll(".nl-card").forEach(function(x) {
                    if (x !== drag) m[x.getAttribute("data-id")] = x.getBoundingClientRect();
                });
                return m;
            }

            function flip(prev) {
                const moves=[];
                cont.querySelectorAll(".nl-card").forEach(function(x) {
                    if (x === drag) return;
                    var o = prev[x.getAttribute("data-id")];
                    if (!o) return;
                    var n = x.getBoundingClientRect(),
                        dx = o.left - n.left,
                        dy = o.top - n.top;
                    if (dx || dy) moves.push({x,dx,dy});
                });
                for(const {x,dx,dy} of moves){
                    x.style.transition="none";
                    x.style.transform="translate("+dx+"px,"+dy+"px)";
                }
                if(moves.length) cont.getBoundingClientRect();
                for(const {x} of moves){
                    x.style.transition="transform .2s cubic-bezier(.2,0,0,1)";
                    x.style.transform="";
                }
            }

            function endFn() {
                clearP();
                if (!drag) return;
                var d = drag;
                drag = null;
                cont.style.touchAction = "";
                try {
                    cont.removeEventListener("touchmove", tmH, {
                        passive: false
                    });
                } catch (e) {}
                d.style.transition = "transform .2s cubic-bezier(.2,0,0,1)";
                d.style.transform = "";
                d.style.opacity = "";
                d.style.boxShadow = "";
                d.style.zIndex = "";
                d.style.touchAction = "";
                d.classList.remove("nl-dragging");
                setTimeout(function() {
                    d.style.transition = "";
                }, 230);
                cont._nlDragSuppress = true;
                setTimeout(function() {
                    cont._nlDragSuppress = false;
                }, 350);
                var ids = [];
                cont.querySelectorAll(".nl-card").forEach(function(x) {
                    ids.push(x.getAttribute("data-id"));
                });
                (async function() {
                    try {
                        await nlSaveOrder(ids);
                    } catch (err) { E("排序保存失败，请重试", "error"); }
                    R(!1);
                })();
            }
            cont.querySelectorAll(".nl-card").forEach(function(card) {
                card.addEventListener("pointerdown", function(ev) {
                    if (ev.target && ev.target.tagName && "img" === ev.target.tagName.toLowerCase()) ev.preventDefault();
                    if (b) return;
                    sx = ev.clientX;
                    sy = ev.clientY;
                    clearP();
                    pressT = setTimeout(function() {
                        pressT = null;
                        drag = card;
                        cont.style.touchAction = "none";
                        try {
                            cont.addEventListener("touchmove", tmH, {
                                passive: false
                            });
                        } catch (e) {}
                        var rc = card.getBoundingClientRect();
                        bx = rc.left;
                        by = rc.top;
                        gx = sx - rc.left;
                        gy = sy - rc.top;
                        card.classList.add("nl-dragging");
                        card.style.transition = "none";
                        card.style.opacity = "0.96";
                        card.style.boxShadow = "0 8px 22px rgba(0,0,0,.3)";
                        card.style.zIndex = "50";
                        card.style.transform = "scale(1.05)";
                        try {
                            card.setPointerCapture(ev.pointerId);
                        } catch (e) {}
                        if (navigator.vibrate) try {
                            navigator.vibrate(15);
                        } catch (e) {}
                    }, 450);
                });
                card.addEventListener("pointermove", function(ev) {
                    if (pressT) {
                        if (Math.abs(ev.clientX - sx) > 8 || Math.abs(ev.clientY - sy) > 8) clearP();
                        return;
                    }
                    if (!drag) return;
                    ev.preventDefault();
                    var tx = (ev.clientX - gx) - bx,
                        ty = (ev.clientY - gy) - by;
                    drag.style.transform = "translate(" + tx + "px," + ty + "px) scale(1.05)";
                    var now = Date.now();
                    if (now - lastSwap < 50) return;
                    var els = cont.querySelectorAll(".nl-card"),
                        tg = null;
                    for (var i = 0; i < els.length; i++) {
                        var cc = els[i];
                        if (cc === drag) continue;
                        var rc = cc.getBoundingClientRect();
                        if (ev.clientX >= rc.left && ev.clientX <= rc.right && ev.clientY >= rc.top && ev.clientY <= rc.bottom) {
                            tg = cc;
                            break;
                        }
                    }
                    if (tg) {
                        var prev = snap();
                        var rc2 = tg.getBoundingClientRect(),
                            after = (ev.clientY - rc2.top) > rc2.height / 2,
                            par = drag.parentNode,
                            b0 = drag.getBoundingClientRect();
                        if (after) par.insertBefore(drag, tg.nextSibling);
                        else par.insertBefore(drag, tg);
                        var b1 = drag.getBoundingClientRect();
                        bx += b1.left - b0.left;
                        by += b1.top - b0.top;
                        drag.style.transform = "translate(" + ((ev.clientX - gx) - bx) + "px," + ((ev.clientY - gy) - by) + "px) scale(1.05)";
                        lastSwap = now;
                        flip(prev);
                    }
                });
                card.addEventListener("pointerup", endFn);
                card.addEventListener("pointercancel", endFn);
            });
        })();
        var D = t.querySelector("#nl-multisel-btn");
        if (D && D.addEventListener("click", () => {
                b = !b, g.clear(), R(!1)
            }), b) {
            var z = t.querySelector("#nl-sel-all");
            z && z.addEventListener("click", () => {
                var e = t._nlCurrentResults || d,
                    n = new Set(e.map(e => e.id));
                e.forEach(e => g.add(e.id));
                t.querySelectorAll(".nl-card").forEach(e => n.has(e.getAttribute("data-id")) && e.classList.add("selected"));
                var r = t.querySelector("#nl-selcount");
                r && (r.textContent = "已选 " + g.size + " 项")
            });
            var Au = t.querySelector("#nl-sel-auto");
            Au && Au.addEventListener("click", async () => {
                if (!g.size) return void E("请先选择预设", "warning");
                var cnt = 0;
                for (const id of g) {
                    try {
                        var ent = await I.get(id);
                        if (ent) {
                            var cats = autoClassify(ent.positive || "", ent.negative || "");
                            cats.forEach(function(cc) {
                                x(cc)
                            });
                            ent.category = cats;
                            await I.put(ent);
                            cnt++
                        }
                    } catch (e) {}
                }
                E("已自动分类 " + cnt + " 个预设", "success"), R(!1)
            });
            var P = t.querySelector("#nl-sel-del");
            P && P.addEventListener("click", async () => {
                if (g.size) {
                    if (await nlDelete("确定删除选中的 " + g.size + " 个预设？")) {
                        for (const a of g) try {
                            var e = await I.get(a);
                            if (await I.del(a), e) {
                                w(e.name);
                                try {
                                    var t = W();
                                    t && t.yushe && t.yushe[e.name] && delete t.yushe[e.name], t && t.yusheid_novelai === e.name && (t.yusheid_novelai = "")
                                } catch (e) {}
                                try {
                                    var n = (window.parent && window.parent.document || document).getElementById("yusheid_novelai");
                                    if (n) {
                                        var r = Array.from(n.options).find(t => t.value === e.name);
                                        r && r.remove(), n.value === e.name && (n.value = "")
                                    }
                                } catch (e) {}
                            }
                        } catch (e) {}
                        try {
                            X()
                        } catch (e) {}
                        try {
                            var a = (window.parent && window.parent.document || document).getElementById("yusheid_novelai");
                            if (a) {
                                var i = window.parent && (window.parent.jQuery || window.parent.$);
                                i && i(a).trigger("change")
                            }
                        } catch (e) {}
                        g.clear(), b = !1, E("已删除", "success"), nlRefreshFloatingBall(), R(!1)
                    }
                } else E("请先选择预设", "warning")
            });
            var O = t.querySelector("#nl-sel-tag");
            O && O.addEventListener("click", () => {
                if (!g.size) return void E("请先选择预设", "warning");
                const t = s.createElement("div");

                function n(n) {
                    t.remove();
                    const r = new Set,
                        a = s.createElement("div");

                    function i() {
                        return f().map(e => {
                            const t = r.has(e);
                            return `<div class="nl-tagpicker-item${t?" checked":""}" data-cat="${k(e)}"><div class="nl-tcheck">${t?"✓":""}</div><div class="nl-tname">${k(e)}</div></div>`
                        }).join("")
                    }
                    a.className = "nl-tagpicker";
                    const o = "replace" === n ? "覆盖标签 — 选择新标签" : "新增标签 — 选择要追加的标签";
                    a.innerHTML = `<div class="nl-tagpicker-box"><div class="nl-tagpicker-title">${o}</div><div id="nl-mtaglist">${i()}</div><div class="nl-tagpicker-foot"><button class="nl-btn ghost" id="nl-mtagadd" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">+ 新建</button><button class="nl-btn ghost" id="nl-mtagcancel" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">取消</button><button class="nl-btn" id="nl-mtagok" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">确定</button></div></div>`, e.querySelector(".nl-box").appendChild(a), a.addEventListener("click", e => {
                        e.target === a && a.remove();
                        const t = e.target.closest(".nl-tagpicker-item");
                        if (t) {
                            const e = t.getAttribute("data-cat");
                            r.has(e) ? r.delete(e) : r.add(e), t.classList.toggle("checked"), t.querySelector(".nl-tcheck").textContent = r.has(e) ? "✓" : ""
                        }
                    }), a.querySelector("#nl-mtagadd").addEventListener("click", async () => {
                        const e = await nlName("新建标签");
                        e && x(e) && (r.add(e.trim()), a.querySelector("#nl-mtaglist").innerHTML = i())
                    }), a.querySelector("#nl-mtagcancel").addEventListener("click", () => a.remove()), a.querySelector("#nl-mtagok").addEventListener("click", async () => {
                        const e = Array.from(r).filter(e => e);
                        if (e.length) {
                            for (const r of g) try {
                                var t = await I.get(r);
                                if ("replace" === n) t.category = e.slice();
                                else {
                                    var i = h(t).slice();
                                    e.forEach(e => {
                                        i.indexOf(e) < 0 && i.push(e)
                                    }), t.category = i
                                }
                                await I.put(t)
                            } catch (e) {}
                            a.remove(), g.clear(), b = !1, E("replace" === n ? "已覆盖标签" : "已新增标签", "success"), R(!1)
                        } else E("请至少选择一个标签", "warning")
                    })
                }
                t.className = "nl-tagpicker", t.innerHTML = '<div class="nl-tagpicker-box"><div class="nl-tagpicker-title">选择标签操作方式</div><div style="display:flex;flex-direction:column;gap:10px;margin-top:12px;"><button class="nl-btn" id="nl-tagmode-replace" style="flex:1;font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">覆盖原有标签</button><button class="nl-btn ghost" id="nl-tagmode-append" style="flex:1;font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">新增标签</button><button class="nl-btn ghost" id="nl-tagmode-cancel" style="flex:1;margin-top:4px;font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">取消</button></div></div>', e.querySelector(".nl-box").appendChild(t), t.addEventListener("click", e => {
                    e.target === t && t.remove()
                }), t.querySelector("#nl-tagmode-cancel").addEventListener("click", () => t.remove()), t.querySelector("#nl-tagmode-replace").addEventListener("click", () => n("replace")), t.querySelector("#nl-tagmode-append").addEventListener("click", () => n("append"))
            })
        }
    }
    async function Q(e) {
        const t = s.getElementById(r);
        let n;
        try {
            n = await I.get(e)
        } catch (e) {}
        if (!n) return void E("记录不存在", "error");
        const a = t.querySelector(".nl-detail");
        a && a.remove();
        const i = s.createElement("div");
        i.className = "nl-detail", i.innerHTML = `\n<div class="nl-dbox">${n.thumb?`<img class="nl-dimg" id="nl-dthumbimg" src="${k(n.thumb)}" style="cursor:zoom-in;" title="单击查看大图，双击更换预览图">`:'<div class="nl-thumb empty" id="nl-dthumbimg" style="cursor:zoom-in;height:120px;display:flex;align-items:center;justify-content:center;pointer-events:auto;">单击查看大图，双击更换预览图</div>'}<div class="nl-field"><div class="nl-label"><span>名称</span></div><input class="nl-input" id="nl-dname" value="${k(n.name||"未命名")}" style="font-size:15px;font-weight:600;"></div><div class="nl-field"><div class="nl-label"><span>预设标签</span></div><div class="nl-tagdropdown" id="nl-detail-tags">${h(n).map(e=>`<span class="nl-tag">${k(e)}</span>`).join("")||'<span class="nl-placeholder">点击选择标签</span>'}</div></div><div class="nl-field"><div class="nl-label"><span>正面提示词</span><span class="nl-acts" style="display:inline-flex;align-items:center;gap:9px;"><span class="nl-copy" data-copy="pos" style="cursor:pointer;color:#7a8794;font-size:14px;line-height:1;" title="复制">⧉</span><span class="nl-expand" data-exp="pos" style="cursor:pointer;color:#7a8794;font-size:18px;line-height:1;" title="展开">⤢</span></span></div><textarea class="nl-ta" id="nl-dpos">${k(n.positive||"")}</textarea></div><div class="nl-field"><div class="nl-label"><span>负面提示词</span><span class="nl-acts" style="display:inline-flex;align-items:center;gap:9px;"><span class="nl-copy" data-copy="neg" style="cursor:pointer;color:#7a8794;font-size:14px;line-height:1;" title="复制">⧉</span><span class="nl-expand" data-exp="neg" style="cursor:pointer;color:#7a8794;font-size:18px;line-height:1;" title="展开">⤢</span></span></div><textarea class="nl-ta" id="nl-dneg">${k(n.negative||"")}</textarea></div><div class="nl-field"><details class="nl-dvibe-details" style="border:1px solid rgba(120,140,160,.25);border-radius:10px;padding:8px 10px;background:rgba(255,255,255,.5);"><summary style="cursor:pointer;font-size:13px;color:#566472;font-weight:600;outline:none;">Vibe 叠加组</summary><div style="display:flex;align-items:center;gap:10px;margin:8px 0;"><select class="nl-input" id="nl-dvibe-group"${n.vibeEnabled?"":" disabled"} style="flex:1;margin:0;"></select><label class="nl-vibe-toggle" style="display:inline-flex;align-items:center;white-space:nowrap;margin:0;"><input type="checkbox" id="nl-dvibe-enable"${n.vibeEnabled?" checked":""}> 启用</label></div><div class="nl-dvibe-slots" id="nl-dvibe-slots"></div></details></div><div class="nl-field"><details class="nl-dparam-details" style="border:1px solid rgba(120,140,160,.25);border-radius:10px;padding:8px 10px;background:rgba(255,255,255,.5);"><summary style="cursor:pointer;font-size:13px;color:#566472;font-weight:600;outline:none;">智绘姬参数</summary><div style="display:flex;align-items:center;gap:8px;margin:8px 0;"><select class="nl-input" id="nl-dparam-group" style="flex:1;margin:0;"></select></div><div class="nl-dparam-fields" id="nl-dparam-fields" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;"></div></details></div><div class="nl-btnrow"><button class="nl-btn danger" id="nl-del" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">删除</button><button class="nl-btn" id="nl-applychatu" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">设为当前预设</button></div><div class="nl-btnrow"><button class="nl-btn ghost" id="nl-dclose" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">关闭</button></div>\n</div>`, t.querySelector(".nl-box").appendChild(i), i.addEventListener("click", e => {
            e.target === i && i.remove()
        }), i.querySelector("#nl-dclose").addEventListener("click", () => i.remove()), i.querySelectorAll(".nl-copy").forEach(e => {
            e.addEventListener("click", () => {
                V(("pos" === e.getAttribute("data-copy") ? n.positive : n.negative) || "")
            })
        });
        i.querySelectorAll(".nl-expand").forEach(x => {
            x.addEventListener("click", () => {
                var ta = x.closest(".nl-field").querySelector("textarea");
                if (ta) {
                    var bg = ta.getAttribute("data-big") === "1";
                    ta.style.height = bg ? "" : "50vh";
                    ta.setAttribute("data-big", bg ? "0" : "1")
                }
            })
        });
        const o = i.querySelector("#nl-dname");
        o && o.addEventListener("blur", async () => {
            const e = (o.value || "").trim();
            if (e && e !== n.name) {
                var t = null;
                try {
                    t = (await I.all()).find(t => t.id !== n.id && (t.name || "").trim() === e) || null
                } catch (e) {}
                if (e in Object.prototype) {o.value=n.name;return E("请换一个预设名","warning")}
                if (t || Object.hasOwn(W()?.yushe || {},e)) return E("已存在同名预设，请换个名字", "warning"), void(o.value = n.name);
                const l = n.name;
                n.name = e, await I.put(n);
                try {
                    var r = W();
                    r && r.yushe && r.yushe[l] && (r.yushe[e] = r.yushe[l], delete r.yushe[l]), r && r.yusheid_novelai === l && (r.yusheid_novelai = e), X()
                } catch (e) {}
                try {
                    var a = (window.parent && window.parent.document || document).getElementById("yusheid_novelai");
                    if (a) {
                        var i = Array.from(a.options).find(e => e.value === l);
                        i && (i.value = e, i.textContent = e)
                    }
                } catch (e) {}
                E("名称已更新", "success"), nlRefreshFloatingBall(), R(!1)
            }
        });
        const l = i.querySelector("#nl-detail-tags");
        l && l.addEventListener("click", () => function(e, t) {
            f();
            const n = new Set(h(e)),
                a = s.createElement("div");
            a.style.zIndex = "10004";

            function i() {
                return f().map(e => {
                    const t = n.has(e);
                    return `<div class="nl-tagpicker-item${t?" checked":""}" data-cat="${k(e)}"><div class="nl-tcheck">${t?"✓":""}</div><div class="nl-tname">${k(e)}</div></div>`
                }).join("")
            }
            a.className = "nl-tagpicker", a.innerHTML = `<div class="nl-tagpicker-box"><div class="nl-tagpicker-title">选择预设标签</div><div id="nl-taglist">${i()}</div><div class="nl-tagpicker-foot"><button class="nl-btn ghost" id="nl-tagadd" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">新建标签</button><button class="nl-btn ghost" id="nl-tagcancel" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">取消</button><button class="nl-btn" id="nl-tagok" style="font-size:12px!important;padding:6px 7px!important;min-height:30px!important;line-height:1.1!important;box-sizing:border-box!important;">确定</button></div></div>`, a.addEventListener("click", e => {
                e.target === a && a.remove();
                const t = e.target.closest(".nl-tagpicker-item");
                if (t) {
                    const e = t.getAttribute("data-cat");
                    n.has(e) ? n.delete(e) : n.add(e), t.classList.toggle("checked"), t.querySelector(".nl-tcheck").textContent = n.has(e) ? "✓" : ""
                }
            }), a.querySelector("#nl-tagadd").addEventListener("click", async () => {
                const e = await nlName("新建标签");
                e && x(e) && (n.add(e.trim()), a.querySelector("#nl-taglist").innerHTML = i())
            }), a.querySelector("#nl-tagcancel").addEventListener("click", e => {
                e.preventDefault(), e.stopPropagation(), a.remove()
            }), a.querySelector("#nl-tagok").addEventListener("click", async () => {
                const r = Array.from(n).filter(e => e);
                e.category = r.length ? r : ["未分类"], await I.put(e), E("标签已更新", "success"), a.remove();
                var i = t.querySelector("#nl-detail-tags"),
                    o = h(e);
                i && (i.innerHTML = o.map(e => `<span class="nl-tag">${k(e)}</span>`).join("") || '<span class="nl-placeholder">点击选择标签</span>'), "__all__" !== p && !o.includes(p) && (p = "__all__"), R(!1)
            }), t.appendChild(a)
        }(n, i));
        const c = i.querySelector("#nl-dpos"),
            d = i.querySelector("#nl-dneg");
        async function savePrompts() {
            let e = !1;
            const t = c ? c.value : n.positive,
                r = d ? d.value : n.negative;
            t !== n.positive && (n.positive = t, e = !0), r !== n.negative && (n.negative = r, e = !0);
            if (e) {
                await I.put(n);
                try {
                    var nm = (n.name || "").trim(),
                        st = W();
                    if (nm && st && st.yushe && st.yushe[nm]) {
                        const base = nlWritePrompts(st.yushe[nm], n.positive, n.negative);
                        X();
                        if (st.yusheid_novelai === nm) {
                            var pd = window.parent && window.parent.document || document,
                                jq = window.parent && (window.parent.jQuery || window.parent.$);
                            [{
                                id: "fixedPrompt_novelai",
                                val: base
                            }, {
                                id: "fixedPrompt_end_novelai", val: st.yushe[nm].fixedPrompt_end || ""
                            }, {
                                id: "negativePrompt_novelai",
                                val: n.negative || ""
                            }].forEach(function(o) {
                                var el = pd.getElementById(o.id);
                                el && (el.value = o.val, jq ? jq(el).val(o.val).trigger("input").trigger("change") : (el.dispatchEvent(new Event("input", {
                                    bubbles: !0
                                })), el.dispatchEvent(new Event("change", {
                                    bubbles: !0
                                }))))
                            })
                        }
                    }
                } catch (e) {}
                E("提示词已保存", "success")
            }
        }
        c && c.addEventListener("blur", savePrompts), d && d.addEventListener("blur", savePrompts);
        i._nlEntry = n;
        const u = i.querySelector("#nl-applychatu"),
            v = i.querySelector("#nl-dvibe-enable"),
            b = i.querySelector("#nl-dvibe-group"),
            g = i.querySelector("#nl-dvibe-slots");

        function m() {
            if (g)
                if (n.vibeEnabled && n.vibeGroup) {
                    var e = (re() || {})[n.vibeGroup],
                        t = e && e.vibes || [],
                        r = K();
                    t.length ? (g.innerHTML = t.map(function(e) {
                        var t = r.filter(function(t) {
                                return t.vibeDataId === e.vibeDataId
                            })[0],
                            a = t ? t.name : "（未知）" + (e.vibeDataId || "").slice(0, 8),
                            i = t && t.thumb ? '<img class="nl-vibe-slot-thumb" draggable="false" oncontextmenu="return false" src="' + k(t.thumb) + '">' : '<div class="nl-vibe-slot-thumb empty">&#127912;</div>',
                            o = "number" == typeof n.vibeStrengths?.[e.vibeDataId] ? n.vibeStrengths[e.vibeDataId] : "number" == typeof e.strength ? (e._nlBase ?? e.strength) : .6;
                        return '<div class="nl-vibe-slot" data-vid="' + k(e.vibeDataId) + '">' + i + '<div class="nl-vibe-slot-body"><div class="nl-vibe-slot-name">' + k(a) + '</div><label class="nl-vibe-row"><span>强度 <b class="nl-slot-strv">' + o.toFixed(2) + '</b></span><input type="range" class="nl-dslot-strength" data-vid="' + k(e.vibeDataId) + '" min="0" max="1" step="0.01" value="' + o + '"></label></div></div>'
                    }).join(""), g.querySelectorAll(".nl-dslot-strength").forEach(function(e) {
                        e.addEventListener("input", function() {
                            var t = e.getAttribute("data-vid"),
                                r = parseFloat(e.value);
                            (n.vibeStrengths ||= {})[t] = r;
                            var a = e.parentNode.querySelector(".nl-slot-strv");
                            a && (a.textContent = r.toFixed(2)), y && clearTimeout(y), y = setTimeout(function() {
                                if (_getNaiSettings()?.entries?.[n.id] !== n) return;
                                I.put(n);
                                try {
                                    var st = W();
                                    if (st && (st.yusheid_novelai || "").trim() === (n.name || "").trim() && n.vibeEnabled && n.vibeGroup && st.vibeGroups && st.vibeGroups[n.vibeGroup]) {
                                        applyPresetVibeBinding(n);





                                    }
                                } catch (e) {}
                            }, 400)
                        })
                    })) : g.innerHTML = '<div class="nl-empty" style="padding:10px;font-size:12px;">该组为空</div>'
                } else g.innerHTML = ""
        }
        var y = null;
        v && v.addEventListener("change", async function() {
                n.vibeEnabled = v.checked;
                if (b) b.disabled = !n.vibeEnabled;
                if (n.vibeEnabled && !re()?.[n.vibeGroup] && b?.value) n.vibeGroup = b.value;
                await I.put(n);
                m();
                if (nlCurrentPresetName().trim() !== n.name.trim()) return;
                applyPresetVibeBinding(n);
                const panel = s.getElementById(r);
                const enable = panel?.querySelector("#nl-vibe-enable"), groups = panel?.querySelector("#nl-vibe-groupsel");
                if (enable) enable.checked = n.vibeEnabled;
                if (groups) groups.disabled = !n.vibeEnabled;
            }), b && b.addEventListener("change", async function() {
                n.vibeGroup = b.value, n.vibeStrengths = {}, await I.put(n), n.vibeEnabled && nlCurrentPresetName().trim() === n.name.trim() && applyPresetVibeBinding(n), m()
            }),
            function() {
                if (b) {
                    var e = re() || {},
                        t = Object.keys(e).sort(function(e, t) {
                            return "默认组" === e ? -1 : "默认组" === t ? 1 : e.localeCompare(t, "zh-CN")
                        });
                    t.length ? (b.innerHTML = t.map(function(e) {
                        return '<option value="' + k(e) + '"' + (e === n.vibeGroup ? " selected" : "") + ">" + k(e) + "</option>"
                    }).join(""), b.value = e[n.vibeGroup] ? n.vibeGroup : t[0]) : b.innerHTML = '<option value="">（暂无 Vibe 组，去 Vibe 库新建）</option>', m()
                }
            }(), u && u.addEventListener("click", () => applyPresetEntry(n));
        (function(){
            var pg = i.querySelector("#nl-dparam-group"),
                pf = i.querySelector("#nl-dparam-fields");
            if (!pg || !pf) return;
            const own = "__preset__", prefix = "nl-dparam-pf-";
            nlEnsureDefaultParamGroup();
            const groups = nlGetParamGroups();
            pg.innerHTML = '<option value="__preset__">本串独立参数</option>' +
                Object.keys(groups).sort((a,b) => a.localeCompare(b, "zh-CN"))
                    .map(name => '<option value="' + k(name) + '">共享组 · ' + k(name) + '</option>').join("");
            pg.value = (n.naiParamsSelected || (!n.naiParamGroup && n.naiModel)) ? own : groups[n.naiParamGroup] ? n.naiParamGroup : groups[NL_DEFAULT_PARAM_GROUP] ? NL_DEFAULT_PARAM_GROUP : nlGetActiveParamGroup() || own;
            const hint = pf.ownerDocument.createElement("div");
            hint.style.cssText = "font-size:12px;opacity:.8;margin-bottom:8px";
            pf.before(hint);
            function currentParams() {
                return pg.value === own ? nlOwnParams(n) : groups[pg.value]?.params || {};
            }
            function render() {
                pf.innerHTML = nlRenderParamFieldInputs(prefix, currentParams());
                hint.textContent = "修改后自动保存为本串独立参数，切换到此串时生效。";
            }
            async function save() {
                n.naiParamsSelected = pg.value === own;
                n.naiParamGroup = n.naiParamsSelected ? "" : pg.value;
                try {
                    await I.put(n);
                    hint.textContent = "已保存，切换到此串时生效。";
                } catch (err) {
                    hint.textContent = "参数保存失败，请重试。";
                    E(hint.textContent, "error");
                }
            }
            pg.addEventListener("change", () => {
                if (pg.value === own) {
                    n.naiParams = { ...(n.independentParams || groups[n.naiParamGroup || NL_DEFAULT_PARAM_GROUP]?.params || n.naiParams || {}) };
                    delete n.independentParams;
                } else {
                    if (n.naiParamsSelected || (!n.naiParamGroup && n.naiModel)) n.independentParams = nlOwnParams(n);
                    n.naiParams = { ...currentParams() };
                }
                render();
                return save();
            });
            function edit(ev) {
                const field = ev.target, key = field.dataset.pf;
                if (!key) return;
                const params = { ...currentParams() };
                params[key] = field.type === "checkbox" ? field.checked : field.value;
                if (key === "novelai_size") {
                    nlSyncParamSizeInputs(pf, prefix);
                    nlNormalizeNaiSizeParams(params);
                } else if (key === "novelai_width" || key === "novelai_height") {
                    const nextSize = nlResolveSizeValue(params.novelai_width, params.novelai_height);
                    params.novelai_size = nextSize;
                    const size = pf.querySelector("#" + prefix + "novelai_size");
                    if (size) size.value = nextSize;
                }
                n.naiParams = params;
                delete n.independentParams;
                pg.value = own;
                return save();
            }
            pf.addEventListener("input", ev => ev.target.tagName !== "SELECT" && edit(ev));
            pf.addEventListener("change", ev => {
                if (ev.target.tagName === "SELECT") edit(ev);
            });
            render();
        })();
        nlOriginalActions(i.querySelector("#nl-dthumbimg"),n);
        const $ = i.querySelector("#nl-dthumbimg");
        if ($) {
            let original;
            if(n.originalKey)nlOriginalStore("get",n.originalKey).then(async file=>{
                if(!file||!$.isConnected)return;
                const url=URL.createObjectURL(file);
                try{
                    const probe=new Image();
                    probe.src=url;
                    await probe.decode();
                    if(!$.isConnected)return;
                    original=file;
                    $.src=url;
                    await $.decode();
                }finally{if (!$.isConnected) URL.revokeObjectURL(url); else {
                    const release = new MutationObserver(()=>{if (!$.isConnected) {release.disconnect();URL.revokeObjectURL(url)}});
                    release.observe(i.parentNode,{childList:true});
                }}
            }).catch(()=>{if(original){original=null;$.src=n.thumb}});
            $.addEventListener("click", function(e) {
                e.stopPropagation();
                if ($._nlDThumbClickT) return changeThumb();
                $._nlDThumbClickT = setTimeout(function() {
                    $._nlDThumbClickT = null;
                    if(original){
                    nlPreviewOriginal(original,n.name);
                    }else if(n.thumb)nlShowImagePreview(n.thumb,n.name);
                    else E("该预设暂无预览图", "info")
                }, 260)
            });
            function changeThumb(){
                clearTimeout($._nlDThumbClickT);
                $._nlDThumbClickT = null;
                nlChangePresetThumb(n, i, () => {nlRefreshFloatingBall();R(!1);Q(n.id)});
            }
            $.addEventListener("dblclick", e => {
                e.stopPropagation();e.preventDefault();
                if ($._nlDThumbClickT) changeThumb();
            });
        }
        i.querySelector("#nl-del").addEventListener("click", async () => {
            if (await nlDelete('确定删除"' + (n.name || "未命名") + '"？')) {
                await I.del(e), w(n.name);
                try {
                    var t = W();
                    t && t.yushe && t.yushe[n.name] && delete t.yushe[n.name], t && t.yusheid_novelai === n.name && (t.yusheid_novelai = ""), X()
                } catch (e) {}
                try {
                    var r = (window.parent && window.parent.document || document).getElementById("yusheid_novelai");
                    if (r) {
                        var a = Array.from(r.options).find(e => e.value === n.name);
                        a && a.remove(), r.value === n.name && (r.value = "");
                        var o = window.parent && (window.parent.jQuery || window.parent.$);
                        o && o(r).trigger("change")
                    }
                } catch (e) {}
                E("已删除", "success"), i.remove(), nlRefreshFloatingBall(), R(!1)
            }
        })
    }

    function F() {
        try {
            var e = window.parent;
            if (e && e.SillyTavern && e.SillyTavern.getContext) return e.SillyTavern.getContext()
        } catch (e) {}
        return null
    }

    function W() {
        var e = F();
        if (!e) return null;
        var t = e.extensionSettings || window.parent && window.parent.extension_settings;
        return t && t["st-chatu8"] || null
    }

    function X() {
        var e = F();
        try {
            e && e.saveSettingsDebounced && e.saveSettingsDebounced()
        } catch (e) {}
    }

    function nlWritePrompts(preset, positive, negative) {
        let tail = preset.fixedPrompt_end || "";
        let base = positive || "";
        if (tail && base === tail) base = "";
        else if (tail && base.endsWith(", " + tail)) base = base.slice(0, -tail.length - 2);
        else tail = "";
        Object.assign(preset, {fixedPrompt:base, fixedPrompt_end:tail, negativePrompt:negative || ""});
        return base;
    }

    function Y(e, t, n) {
        var r = W();
        if (!r) return !1;
        r.yushe ||= {};
        if (!e || e in Object.prototype) return false;
        nlWritePrompts(r.yushe[e] ||= {}, t, n);
        X();

        try {
            var a = window.parent && window.parent.document || s,
                i = a.getElementById("yusheid_novelai");
            if (i) {
                for (var o = !1, l = 0; l < i.options.length; l++)
                    if (i.options[l].value === e) {
                        o = !0;
                        break
                    } if (!o) {
                    var c = a.createElement("option");
                    c.value = e, c.textContent = e, i.appendChild(c)
                }
            }
        } catch (e) {}
        return !0
    }

    function K() {
        var e = [];
        try {
            var t = W(),
                n = t && t.vibePresets || {};
            Object.keys(n).forEach(function(t) {
                var r = n[t];
                r && "object" == typeof r && r.vibeDataId && e.push({
                    presetName: t,
                    vibeDataId: r.vibeDataId,
                    name: t,
                    thumb: r.thumbnail || "",
                    model: r.model || "",
                    strength: "number" == typeof r.strength ? r.strength : .6,
                    imageId: r.imageId || null
                })
            })
        } catch (e) {}
        return e
    }
    function _vibeImageSrc(e) {
        return "string" == typeof e && 0 === e.indexOf("data:") ? e : "data:image/png;base64," + e
    }
    function _makeVibeThumbnail(e) {
        return new Promise(function(t) {
            try {
                var n = new Image;
                n.onload = function() {
                    try {
                        var r = n.naturalWidth, a = n.naturalHeight;
                        if (!r || !a) return t("");
                        var i = Math.min(1, 96 / Math.max(r, a));
                        r = Math.round(r * i), a = Math.round(a * i);
                        var o = s.createElement("canvas");
                        o.width = r, o.height = a, o.getContext("2d").drawImage(n, 0, 0, r, a), t(o.toDataURL("image/jpeg", .7))
                    } catch (e) {
                        t("")
                    }
                }, n.onerror = function() {
                    t("")
                }, n.src = _vibeImageSrc(e)
            } catch (e) {
                t("")
            }
        })
    }
    async function _repairMissingVibeThumbnails() {
        try {
            var e = W(), t = e && e.vibePresets || {}, n = !1;
            for (var r of Object.keys(t)) {
                var a = t[r];
                if (a && a.vibeDataId && !a.thumbnail) try {
                    var i = await D(a.vibeDataId), o = i && i.data ? JSON.parse(i.data) : null;
                    if (o && o.image) {
                        var l = await _makeVibeThumbnail(o.image);
                        l && (a.thumbnail = l, n = !0)
                    }
                } catch (e) {}
            }
            n && X()
        } catch (e) {}
    }
    function re() {
        var e = W();
        return e ? (e.vibeGroups || (e.vibeGroups = {}), e.vibeGroups) : null
    }
    async function ae(e, t) {
        const ns=_getNaiSettings();
        if(ns){
            for(const pool of nlRandomPools("vibe"))pool.items=[...new Set((pool.items||[]).map(id=>id===e?t:id).filter(Boolean))];
            if(ns.randomVibeLastGroup===e)ns.randomVibeLastGroup=t;
            _saveNaiSettings();
        }
        try {
            for (var n = await I.all(), r = 0; r < n.length; r++) {
                var a = n[r];
                if (a && a.vibeGroup === e) {
                    a.vibeGroup = t || "";
                    if(!t){a.vibeEnabled=false;a.vibeStrengths={}}
                    try {
                        await I.put(a)
                    } catch (e) {}
                }
            }
        } catch (e) {}
    }

    async function oeRenameVibeGroup(e, t) {
        var n = W();
        if (!(n && n.vibeGroups && n.vibeGroups[e]) || "默认组" === e) return !1;
        if (!(t = (t || "").trim()) || t === e || Object.prototype.hasOwnProperty.call(n.vibeGroups, t)) return !1;
        n.vibeGroups[t] = n.vibeGroups[e];
        delete n.vibeGroups[e];
        n.vibeGroupId === e && (n.vibeGroupId = t);
        oe === e && (oe = t);
        X();
        await ae(e, t);
        oeSetCurrentGroup(t);
        return !0
    }

    var oeNativeSyncing = !1,
        oeNativeStrengthSnapshot = null;

    function oeCaptureGroupStrengths(groupName) {
        var group = (re() || {})[groupName], map = new Map();
        for (const slot of group?.vibes || []) {
            if (slot?.vibeDataId && "number" == typeof slot.strength && Number.isFinite(slot.strength)) {
                map.set(slot.vibeDataId, {
                    strength: slot.strength,
                    base: Number.isFinite(slot._nlBase) ? slot._nlBase : slot.strength
                });
            }
        }
        return { group: groupName || "", map };
    }

    function oeRecordNativeStrengthSnapshot(groupName) {
        const active = groupName !== undefined ? groupName : oeGetActiveGroup();
        oeNativeStrengthSnapshot = active ? oeCaptureGroupStrengths(active) : null;
    }

    function ie(e) {
        var t = W();
        if (!t || !t.vibeGroups || !t.vibeGroups[e]) return !1;
        if (t.vibeGroupId !== e) nlApplyStrengths(t.vibeGroups[t.vibeGroupId]);
        t.vibeGroupId = e, X();
        oeRecordNativeStrengthSnapshot(e);
        try {
            var n = window.parent && window.parent.document || s,
                r = window.parent && (window.parent.jQuery || window.parent.$),
                as = n.querySelectorAll("#vibe-group-select");
            oeNativeSyncing = !0, setTimeout(function() {
                oeNativeSyncing = !1
            }, 0), as.forEach(function(a) {
                for (var i = !1, o = 0; o < a.options.length; o++)
                    if (a.options[o].value === e) {
                        i = !0;
                        break
                    } if (!i) {
                    var l = n.createElement("option");
                    l.value = e, l.textContent = e, a.appendChild(l)
                }
                a.value = e
            });
            if (as.length > 0) {
                var last = as[as.length - 1];
                r ? r(last).val(e).trigger("change") : last.dispatchEvent(new Event("change", {
                    bubbles: !0
                }))
            }
        } catch (e) {
            oeNativeSyncing = !1
        }
        return !0
    }

    function oeRefreshOpenVibePanel() {
        try {
            nlIsVibeTabActive() && le()
        } catch (e) {}
    }

    function oeSyncCurrentGroupDisplay(e, t) {
        var n = re() || {};
        if (!e || !n[e]) return !1;
        for (const group of Object.values(n)) nlApplyStrengths(group);
        oe = e;
        if (W()) { W().vibeGroupId = e; X(); }
        oeRecordNativeStrengthSnapshot(e);
        return t || (oeRefreshOpenVibePanel(), oeRefreshDetailVibeViews(e)), !0
    }

    async function oeSyncActivePresetStrengths(e, changedSlots) {
        try {
            var t = W(),
                n = t && (t.yusheid_novelai || "").trim(),
                r = e || oeGetActiveGroup(),
                a = (re() || {})[r];
            if (!t || !n || !a || !a.vibes) return !1;
            // Capture pending slider changes before the next artist is applied.
            const entries = _getNaiSettings()?.entries;
            const records = entries ? Object.values(entries) : await I.all();
            if (t !== W() || n !== nlCurrentPresetName().trim() || r !== oeGetActiveGroup()) return false;
            const i = records.find(entry => entry.name?.trim() === n);
            if (!i || !i.vibeEnabled || i.vibeGroup !== r) return !1;
            var o = !1;
            i.vibeStrengths || (i.vibeStrengths = {}), a.vibes.forEach(function(slot) {
                if (!slot?.vibeDataId || "number" != typeof slot.strength || !Number.isFinite(slot.strength)) return;
                if (!changedSlots?.has(slot.vibeDataId)) return;
                const prior = changedSlots?.get(slot.vibeDataId);
                if (!Number.isFinite(slot._nlBase) && Number.isFinite(prior?.base)) slot._nlBase = prior.base;
                slot._nlOverride = slot.strength;
                if (i.vibeStrengths[slot.vibeDataId] !== slot.strength) {
                    i.vibeStrengths[slot.vibeDataId] = slot.strength;
                    o = !0;
                }
            });
            return o && (await I.put(i), nlCurrentPresetName().trim()===n && oeRefreshDetailStrengthViews(i)), o
        } catch (e) {
            return !1
        }
    }

    function oeRefreshDetailStrengthViews(e) {
        try {
            var t = s.getElementById(r);
            if (!t || !e || !e.vibeStrengths) return;
            t.querySelectorAll(".nl-dslot-strength").forEach(function(t) {
                if (t.closest(".nl-detail")?._nlEntry?.id !== e.id) return;
                var n = t.getAttribute("data-vid"),
                    r = e.vibeStrengths[n];
                if ("number" == typeof r) {
                    t.value = r;
                    var a = t.parentNode && t.parentNode.querySelector(".nl-slot-strv");
                    a && (a.textContent = r.toFixed(2))
                }
            })
        } catch (e) {}
    }

    function oeBindNativeVibeGroupSelects() {
        try {
            var e = window.parent && window.parent.document || s;
            e.querySelectorAll("#vibe-group-select").forEach(function(e) {
                e.__naiVibeGroupBound || (e.__naiVibeGroupBound = !0, e.addEventListener("change", async function() {
                    oeNativeSyncing || await nlConfirmVibePending() && oeSyncCurrentGroupDisplay(e.value)
                }))
            })
        } catch (e) {}
    }

    function oePollNativeVibeStrengths() {
        try {
            var e = oeGetActiveGroup();
            if (!e) { oeNativeStrengthSnapshot = null; return; }
            var current = oeCaptureGroupStrengths(e),
                prev = oeNativeStrengthSnapshot;
            oeNativeStrengthSnapshot = current;
            if (!prev || prev.group !== e) return;
            var changed = new Map();
            for (const [id, info] of current.map) {
                const old = prev.map.get(id);
                if (old && Math.abs(old.strength - info.strength) >= 1e-4) changed.set(id, old);
            }
            if (changed.size) oeSyncActivePresetStrengths(e, changed);
        } catch (e) {}
    }

    function oeSyncEnabled(e) {
        var t = W();
        if (!t) return;
        t.enableVibeGroupTransfer = e ? "true" : "false", X();
        try {
            var n = window.parent && window.parent.document || s,
                r = window.parent && (window.parent.jQuery || window.parent.$),
                a = n.getElementById("enableVibeGroupTransfer");
            a && (a.checked = !!e, r ? r(a).prop("checked", !!e).trigger("change") : a.dispatchEvent(new Event("change", {
                bubbles: !0
            })))
        } catch (e) {}
    }

    function oeGetActiveGroup() {
        var e = W(),
            t = re() || {};
        return e && e.vibeGroupId && t[e.vibeGroupId] ? e.vibeGroupId : oe && t[oe] ? oe : t["默认组"] ? "默认组" : Object.keys(t)[0] || ""
    }

    function oeRefreshDetailVibeViews(e) {
        try {
            var t = s.getElementById(r);
            if (!t) return;
            t.querySelectorAll("#nl-dvibe-group").forEach(function(t) {
                if (t.closest(".nl-detail")?._nlEntry?.name?.trim() !== nlCurrentPresetName().trim()) return;
                for (var n = !1, r = 0; r < t.options.length; r++)
                    if (t.options[r].value === e) {
                        n = !0;
                        break
                    } n && (t.value = e)
            })
        } catch (e) {}
    }

    function oeSetCurrentGroup(e, t) {
        var n = re() || {};
        return !(!e || !n[e]) && (oe = e, ie(e), t || oeRefreshDetailVibeViews(e), !0)
    }


    function nlIsVibeTabActive() {
        var e = s.getElementById(r),
            t = e && e.querySelector(".nl-tab.active");
        return !!(t && "vibe" === t.getAttribute("data-tab"))
    }





    function nlHasVibePending() {
        return nlVibePending.size > 0;
    }

    function nlCaptureVibePending(e) {
        var t = re(),
            n = t && t[oe];
        e && n && n.vibes && e.querySelectorAll(".nl-slot-strength").forEach(function(e) {
            var t = parseInt(e.getAttribute("data-slot"), 10),
                r = parseFloat(e.value),
                a = n.vibes[t];
                if (a) nlStageStrength(a,r);
        })
    }

    function nlSaveVibePending() {
        var e = re(),
            t = e && e[oe];
        if (!t?.vibes || !nlHasVibePending()) return false;
        let changed = false;
        for (const slot of t.vibes) if (nlVibePending.has(slot)) {
            const next = nlVibePending.get(slot);
            if (slot._nlOverride != null) slot._nlBase = next;
            else slot.strength = next;
            nlVibePending.delete(slot);
            changed = true;
        }
        if (!changed) {
            nlVibePending.clear();
            return false;
        }
        t.updatedAt = Date.now();
        X();
        if (oe === oeGetActiveGroup()) ie(oe);
        try {
            var panel = s.getElementById(r);
            panel?.querySelectorAll(".nl-dslot-strength").forEach(function(input) {
                var entry = input.closest(".nl-detail")?._nlEntry;
                if (!entry || entry.vibeGroup !== oe) return;
                var vid = input.getAttribute("data-vid");
                if ("number" == typeof entry.vibeStrengths?.[vid]) return;
                var slot = t.vibes.find(x => x.vibeDataId === vid);
                var val = slot ? (slot._nlBase ?? slot.strength ?? .6) : null;
                if ("number" == typeof val) {
                    input.value = val;
                    var label = input.parentNode?.querySelector(".nl-slot-strv");
                    if (label) label.textContent = val.toFixed(2);
                }
            });
        } catch (err) {}
        return true;
    }

    async function nlConfirmVibePending() {
        var e = s.getElementById(r),
            t = e && e.querySelector('.nl-body[data-view="vibe"]');
        nlCaptureVibePending(t);
        if (!nlHasVibePending()) return !0;
        const save=await nlAsk({title:"Vibe 组有未保存的更改",message:"离开前要保存当前叠加组的设置吗？",alternative:"不保存",action:"保存"});
        if(save===null)return false;
        if(save)return nlSaveVibePending();
        nlVibePending.clear();
        return true;
    }
    var oe = null,
        nlVibeSearch = "";

    function le() {
        const e = s.getElementById(r).querySelector('.nl-body[data-view="vibe"]');
        if (!W()) return void(e.innerHTML = '<div class="nl-empty">未检测到智绘姬（st-chatu8），无法使用 Vibe 功能</div>');
        ! function() {
            var e = W();
            e && (e.vibeGroups || (e.vibeGroups = {}), e.vibeGroups["默认组"] || (e.vibeGroups["默认组"] = {
                vibes: [],
                coverImageId: null,
                createdAt: Date.now(),
                updatedAt: Date.now()
            }), e.vibeGroupId || (e.vibeGroupId = "默认组"), X())
        }();
        const t = K(),
            n = re() || {},
            a = function() {
                var e = W();
                return e && e.vibeGroupId || "默认组"
            }();
        let i;
        a && n[a] ? oe = a : oe && n[oe] || (oe = a), i = t.length ? '<div class="nl-vibe-grid">' + t.map(function(e) {
            var t = e.thumb ? '<img class="nl-vibe-card-thumb" draggable="false" oncontextmenu="return false" src="' + k(e.thumb) + '">' : '<div class="nl-vibe-card-thumb empty">&#127912;</div>',
                n = k(e.presetName),
                r = k(e.vibeDataId || "");
            return '<div oncontextmenu="return false" class="nl-vibe-card" data-preset="' + n + '" data-vid="' + r + '" data-name="' + k((e.name || "").toLowerCase()) + '">' + t + '<div class="nl-vibe-card-name">' + k(e.name || "未命名") + '</div><div class="nl-vibe-card-acts"><span class="nl-vibe-add" data-vid="' + r + '" title="加入当前组">＋</span><span class="nl-vibe-del" data-preset="' + n + '" title="删除">✕</span></div></div>'
        }).join("") + "</div>" : '<div class="nl-empty" style="padding:18px;">还没有 Vibe，可先在智绘姬中导入后同步显示</div>';
        var o, l = Object.keys(n).sort(function(e, t) {
                return "默认组" === e ? -1 : "默认组" === t ? 1 : e.localeCompare(t, "zh-CN")
            }).map(function(e) {
                return '<option value="' + k(e) + '"' + (e === oe ? " selected" : "") + ">" + k(e) + (e === a ? "（当前）" : "") + "</option>"
            }).join(""),
            c = (n[oe] || {
                vibes: []
            }).vibes || [];
            for (const slot of nlVibePending.keys()) if (!c.includes(slot)) nlVibePending.delete(slot);
        o = c.length ? c.map(function(e, n) {
                var r = t.filter(function(t) {
                        return t.vibeDataId === e.vibeDataId
                    })[0],
                    a = r ? r.name : "（未知）" + (e.vibeDataId || "").slice(0, 8),
                    i = r && r.thumb ? '<img class="nl-vibe-slot-thumb" draggable="false" oncontextmenu="return false" src="' + k(r.thumb) + '">' : '<div class="nl-vibe-slot-thumb empty">&#127912;</div>',
                    o = nlVibePending.get(e) ?? e._nlBase ?? e.strength ?? .6;
                return '<div class="nl-vibe-slot" data-slot="' + n + '">' + i + '<div class="nl-vibe-slot-body"><div class="nl-vibe-slot-name">' + k(a) + '</div><label class="nl-vibe-row"><span>强度 <b class="nl-slot-strv">' + o.toFixed(2) + '</b></span><input type="range" class="nl-slot-strength" data-slot="' + n + '" min="0" max="1" step="0.01" value="' + o + '"></label></div><span class="nl-vibe-slot-del" data-slot="' + n + '" title="移出组">✕</span></div>'
            }).join("") : '<div class="nl-empty" style="padding:14px;">该组为空，去上方列表点「＋组」添加 Vibe（可叠加多个）</div>', e.innerHTML = '<div class="nl-vibe-sec-title">Vibe 列表</div><div class="nl-vibe-listwrap">' + i + '</div><div class="nl-vibe-sec-title" style="margin-top:18px;">Vibe 叠加组</div><div class="nl-vibe-grouprow"><select class="nl-input" id="nl-vibe-groupsel"' + (W() && "true" === W().enableVibeGroupTransfer ? "" : " disabled") + ' style="flex:1;">' + l + '</select><button class="nl-btn ghost nl-vibe-groupbtn" id="nl-vibe-newgroup">新建组</button><button class="nl-btn ghost nl-vibe-groupbtn" id="nl-vibe-renamegroup">重命名</button><button class="nl-btn ghost nl-vibe-groupbtn" id="nl-vibe-delgroup">删组</button><button class="nl-btn ghost nl-vibe-groupbtn" id="nl-vibe-savegroup">保存</button><label class="nl-vibe-toggle" style="display:inline-flex;align-items:center;white-space:nowrap;margin:0 0 0 auto;font-size:13px;color:#566472;cursor:pointer;"><input type="checkbox" id="nl-vibe-enable"' + (W() && "true" === W().enableVibeGroupTransfer ? " checked" : "") + '> 启用</label></div><div class="nl-vibe-slots">' + o + "</div>",
            function(e) {
                var vibeView = e,
                    vibeTitle = e.querySelector(".nl-vibe-sec-title"),
                    vibeList = e.querySelector(".nl-vibe-listwrap"),
                    vibeSearchWrap = document.createElement("div"),
                    vibeSearch = document.createElement("input"),
                    vibeSearchEmpty = document.createElement("div");
                vibeSearchWrap.className = "nl-search-wrap", vibeSearchWrap.style.marginBottom = "8px", vibeSearch.type = "text", vibeSearch.className = "nl-search", vibeSearch.id = "nl-vibe-search", vibeSearch.placeholder = "搜索 Vibe...", vibeSearch.value = nlVibeSearch, vibeSearchWrap.appendChild(vibeSearch), vibeSearchEmpty.id = "nl-vibe-search-empty", vibeSearchEmpty.className = "nl-empty", vibeSearchEmpty.style.cssText = "display:none;padding:10px;", vibeSearchEmpty.textContent = "没有匹配的 Vibe", vibeList && vibeList.appendChild(vibeSearchEmpty);
                vibeTitle && vibeList && vibeTitle.parentNode.insertBefore(vibeSearchWrap, vibeList);
                function filterVibes() {
                    var t = (vibeSearch.value || "").trim().toLowerCase(),
                        n = 0;
                    nlVibeSearch = vibeSearch.value || "", e.querySelectorAll(".nl-vibe-card").forEach(function(e) {
                        var r = !t || (e.getAttribute("data-name") || "").indexOf(t) >= 0;
                        e.style.display = r ? "" : "none", r && n++
                    }), vibeSearchEmpty.style.display = t && !n ? "" : "none"
                }
                function renderVibesKeepingScroll() {
                    var t = vibeList ? vibeList.scrollTop : 0;
                    le();
                    var n = vibeView.querySelector(".nl-vibe-listwrap");
                    n && (n.scrollTop = t)
                }
                vibeSearch.addEventListener("input", filterVibes), filterVibes(), e.querySelectorAll(".nl-vibe-add").forEach(function(e) {
                    e.addEventListener("click", function() {
                        var t = e.getAttribute("data-vid"),
                            n = re();
                        if (n && n[oe]) {
                            var r = n[oe];
                            Array.isArray(r.vibes) || (r.vibes = []), r.vibes.some(function(e) {
                                return e.vibeDataId === t
                            }) ? E("该 Vibe 已在组中", "info") : r.vibes.length >= 4 ? E("单组最多 4 个 Vibe 叠加", "warning") : (r.vibes.push({
                                vibeDataId: t,
                                strength: .6
                            }), r.updatedAt = Date.now(), X(), oe === oeGetActiveGroup() && oeRecordNativeStrengthSnapshot(oe), E("已加入组「" + oe + "」", "success"), renderVibesKeepingScroll())
                        }
                    })
                }), e.querySelectorAll(".nl-vibe-del").forEach(function(e) {
                    e.addEventListener("click", async function() {
                        var t = e.getAttribute("data-preset");
                        "默认" !== t ? await nlDelete("删除预设「" + t + "」？") && (await async function(e) {
                            var t = W();
                            if (t && t.vibePresets && t.vibePresets[e]) {
                                var n = t.vibePresets[e];



                                var r = n.vibeDataId;
                                if (delete t.vibePresets[e], t.vibePresetId === e && (t.vibePresetId = "默认"), r) {
                                    var a = !1;
                                    if (Object.keys(t.vibePresets).forEach(function(e) {
                                            t.vibePresets[e] && t.vibePresets[e].vibeDataId === r && (a = !0)
                                        }), !a && t.vibeGroups && Object.keys(t.vibeGroups).forEach(function(e) {
                                            var n = t.vibeGroups[e];
                                            n && Array.isArray(n.vibes) && n.vibes.some(function(e) {
                                                return e.vibeDataId === r
                                            }) && (a = !0)
                                        }), !a) try {
                                        await z(r)
                                    } catch (e) {}
                                }
                            if (n.imageId && !Object.values(t.vibePresets).some(v=>v.imageId===n.imageId) &&
                                !Object.values(t.vibeGroups||{}).some(g=>g.imageId===n.imageId||g.coverImageId===n.imageId)) {
                                try {await z(n.imageId)} catch(err){console.warn("[NAI] 清理预览失败",err)}
                            }
                                X()
                            }
                        }(t), E("已删除", "success"), le()) : E("默认预设不可删除", "warning")
                    })
                });
                var i = e.querySelector("#nl-vibe-groupsel");
                i && i.addEventListener("change", async function() {
                    await nlConfirmVibePending() ? (oeSetCurrentGroup(i.value), oeSyncGroupToActivePreset(i.value), le()) : i.value = oe
                });
                var ve = e.querySelector("#nl-vibe-enable");
                ve && ve.addEventListener("change", function() {
                    i && (i.disabled = !ve.checked), oeToggleVibeFromLib(ve.checked)
                });
                var o = e.querySelector("#nl-vibe-newgroup");
                o && o.addEventListener("click", async function() {
                    if (!await nlConfirmVibePending()) return;
                    var e = await nlName("新建 Vibe 组");
                    if (e)
                        if (e = e.trim()) {
                            var t = re();
                            t[e] ? E("已存在同名组", "error") : (t[e] = {
                                vibes: [],
                                coverImageId: null,
                                createdAt: Date.now(),
                                updatedAt: Date.now()
                            }, X(), oeSetCurrentGroup(e, !0), E("已创建组「" + e + "」", "success"), le())
                        } else E("组名不能为空", "error")
                });
                var l = e.querySelector("#nl-vibe-renamegroup");
                l && l.addEventListener("click", function() {
                    if ("默认组" === oe) return void E("默认组不可重命名", "warning");
                    var oldGroupName = oe;
                    nlOpenVibeRenameDialog(e, oldGroupName, async function(name) {
                        await oeRenameVibeGroup(oldGroupName, name) ? (E("已重命名组", "success"), le()) : E("重命名失败（可能重名）", "error")
                    })
                });
                var s = e.querySelector("#nl-vibe-delgroup");
                s && s.addEventListener("click", async function() {
                    if ("默认组" !== oe) {
                        if (await nlDelete("删除组「" + oe + "」？组内 Vibe 本身不会被删。")) {
                            var e = W(),
                                t = re(),
                                n = oe;
                            delete t[n], e.vibeGroupId === n && (e.vibeGroupId = "默认组"), X(), await ae(n, ""), oeSetCurrentGroup("默认组", !0), E("已删除组", "success"), le()
                        }
                    } else E("默认组不可删除", "warning")
                });
                e.querySelectorAll(".nl-slot-strength").forEach(function(e) {
                        e.addEventListener("input", function() {
                            var t = parseInt(e.getAttribute("data-slot"), 10),
                                n = parseFloat(e.value);
                        if (c[t]) nlStageStrength(c[t],n);
                            var r = e.parentNode.querySelector(".nl-slot-strv");
                            r && (r.textContent = n.toFixed(2))
                        })
                    }), e.__naiVibeSaveClickBound || (e.__naiVibeSaveClickBound = !0, e.addEventListener("click", function(t) {
                        var n = t.target && t.target.closest && t.target.closest("#nl-vibe-savegroup");
                        n && (t.preventDefault(), t.stopPropagation(), nlCaptureVibePending(e), nlSaveVibePending() ? E("已保存", "success") : E("没有需要保存的修改", "info"))
                    })), e.querySelectorAll(".nl-vibe-slot-del").forEach(function(e) {
                        e.addEventListener("click", function() {
                            var t = parseInt(e.getAttribute("data-slot"), 10),
                                n = re(),
                                r = n && n[oe];
                            r && r.vibes && (r.vibes.splice(t, 1), r.updatedAt = Date.now(), X(), oe === oeGetActiveGroup() && oeRecordNativeStrengthSnapshot(oe), le())
                        })
                    })
            }(e)
    }
    var nlVibePending = new Map();
    function nlStageStrength(slot,value) {
        if (!Number.isFinite(value) || Math.abs((slot._nlBase ?? slot.strength ?? .6)-value)<.0001) nlVibePending.delete(slot);
        else nlVibePending.set(slot,value);
    }

    function ce() {
        try {
            if (s.hidden) return;
            oePollNativeVibeStrengths();
            oeBindNativeVibeGroupSelects();
            if (s.getElementById(n)) return;
            var t = s.getElementById("extensionsMenu");
            if (!t) return;
            var r = s.createElement("div");
            r.id = n, r.className = "list-group-item flex-container flexGap5 interactable", r.title = e, r.tabIndex = 0, r.innerHTML = '<i class="fa-solid fa-chevron-down fa-fw"></i><span>' + e + "</span>";
            var a = function(e) {
                e && (e.preventDefault(), e.stopPropagation()); var panel = N(); nlSetFloatingBallPanelOpen(true); nlBindViewportSync(); panel.style.display = "flex"; var active = panel.querySelector(".nl-tab.active"); active && active.getAttribute("data-tab") === "lib" ? R() : M("lib")
            };
            r.addEventListener("click", a);
            t.appendChild(r)
        } catch (e) {}
    }
const nlScenes=(() => {
  const w = window.parent, doc = w.document;
  const key = '__naiParagraphBridge';
  if (typeof w[key]==='function') w[key]();
  doc.querySelectorAll('.nai-scene-start,#nai-scene-picker').forEach(el=>el.remove());
  const notify = text => {if(w.toastr?.info)w.toastr.info(text);else if(!active)nlAsk({title:"段落配图",message:text,notice:true})};
  const make = (tag, text) => Object.assign(doc.createElement(tag), {textContent:text});
  let busy=false, active=false;
  const selected=new Map(),bar=make('div',''),list=make('div',''),roles=make('div','');
  const stop=make('button','取消'),go=make('button','选段后继续'),traits=make('input','');
  const config=()=>w.SillyTavern?.getContext()?.extensionSettings?.['st-chatu8'] || {};
  const css=make('style',`
#nai-scene-picker{--ink:#455363;--muted:#647486;--line:rgba(115,135,158,.25);--surface:rgba(255,255,255,.95);--field:#f2f5f9;--accent:#6956d8;font:14px/1.5 system-ui,sans-serif;box-shadow:0 12px 42px #18263833;text-align:left}
#nai-scene-picker.dark{--ink:#e3e8ef;--muted:#bac6d3;--line:#ffffff24;--surface:rgba(26,30,38,.97);--field:#303642;--accent:#bfb5ff;color-scheme:dark}
#nai-scene-picker,#nai-scene-picker *{box-sizing:border-box}
#nai-scene-picker strong{font-size:14px;color:var(--ink)}
#nai-scene-picker button,#nai-scene-picker summary{touch-action:manipulation;cursor:pointer;font:inherit;font-size:13px;color:var(--ink);padding:8px 6px;border-radius:11px;border:1px solid var(--line);background:var(--field);min-height:38px;margin:0}
#nai-scene-picker button:disabled{opacity:.45;cursor:default}
#nai-scene-picker button.primary:not(:disabled){background:#7564e9;color:white;border-color:transparent}
#nai-scene-picker button:active:not(:disabled){filter:brightness(.92)}
#nai-scene-picker .rows{overflow:auto;max-height:17vh;overscroll-behavior:contain}
#nai-scene-picker .rows:empty{display:none}
#nai-scene-picker summary,#nai-scene-picker .row{color:var(--accent);width:100%;text-align:left;margin-top:5px;overflow-wrap:anywhere}
#nai-scene-picker .roles{color:var(--muted);font-size:12px;margin-top:6px}
#nai-scene-picker label{display:inline-flex;align-items:center;gap:4px;min-height:30px}
#nai-scene-picker .traits{display:block;width:100%;background:var(--field);border:1px solid var(--line);color:var(--ink);border-radius:11px;padding:9px;font-family:inherit;line-height:1.2;font-size:16px;margin:8px 0}
#nai-scene-picker .traits::placeholder{color:var(--muted);font-size:12px}
#nai-scene-picker .tools{display:grid;grid-template-columns:1fr 1.45fr 1.4fr;gap:6px}
`);
  doc.head.append(css);
  bar.id='nai-scene-picker';list.className='rows';roles.className='roles';traits.className='traits';
  traits.placeholder='可选 · 固定外貌，例如黑发蓝眼';
  const groups=[],checkGroup=make('button','✓ 合为一张'),tools=make('div','');
  let editing=-1,rootRef,chatRef;
  tools.className='tools';
  function button(b,primary=false){b.type='button';if(primary)b.className='primary';return b}
  tools.append(button(stop),button(checkGroup,true),button(go,true));
  const body=make('div','');
  body.className='nai-scene-body';
  body.append(list,roles,traits);
  const toggle=button(make('button','详情 ▴'));
  let expanded=false;
  toggle.onclick=()=>{expanded=!expanded;if(expanded)renderDetails();place()};
  tools.insertBefore(toggle,checkGroup);
  bar.append(tools);
  const marked=new Set();
  function clearMarks(){
    for(const el of marked)el.classList.remove('nai-scene-mark');
    marked.clear();
    w.CSS?.highlights?.delete('nai-scene-picked');
  }
  function paint(){
    const next=new Set();
    const ranges=[];
    for(const item of selected.values()){
      if(item.node.nodeType===3&&w.Highlight&&w.CSS?.highlights){
        const range=doc.createRange();
        range.setStart(item.node,0);range.setEndAfter(item.last||item.node);ranges.push(range);
      }else{
        const el=item.node.nodeType===3?item.node.parentElement:item.node;
        if(el){next.add(el);if(!el.classList.contains('nai-scene-mark'))el.classList.add('nai-scene-mark')}
      }
    }
    for(const el of marked)if(!next.has(el))el.classList.remove('nai-scene-mark');
    marked.clear();for(const el of next)marked.add(el);
    if(ranges.length)w.CSS.highlights.set('nai-scene-picked',new w.Highlight(...ranges));
    else w.CSS?.highlights?.delete('nai-scene-picked');
  }
  const force=(el,styles)=>{for(const [name,value] of Object.entries(styles))el.style.setProperty(name,value,'important')};
  bar.className='nai-no-scene';
  css.textContent+=`
#nai-scene-picker{--ink:#283f3b;--muted:#56706a;--accent:#236957;--surface:#fcfbf6;--field:#edf2ed;--line:#698f8345;text-shadow:none;letter-spacing:normal;container-type:inline-size}
#nai-scene-picker.dark{--ink:#eef5ef;--muted:#b2c9c0;--accent:#91dfc4;--surface:#202c2b;--field:#2c3a38;--line:#b4dac637}
#nai-scene-picker .tools{align-items:center;border-top:1px solid var(--line);background:transparent}
#nai-scene-picker button,#nai-scene-picker summary{appearance:none;box-shadow:none;text-shadow:none;font:500 13px/1.45 system-ui,sans-serif;border:none;border-radius:7px;letter-spacing:0}
#nai-scene-picker .tools button{background:transparent;color:var(--muted);min-height:38px}
#nai-scene-picker .nai-scene-body{border:1px solid var(--line);color:var(--ink);margin-bottom:6px}
#nai-scene-picker .row,#nai-scene-picker summary{background:transparent;border-bottom:1px solid var(--line);text-align:left;color:var(--muted)}
#nai-scene-picker .traits{margin-bottom:0}
#nai-scene-picker .tools button:first-child{font-size:21px}
#nai-scene-picker .tools button:nth-child(2){color:var(--accent)}
#nai-scene-picker .tools button.primary:enabled{background:#225e50;color:white;border-radius:22px}
#nai-scene-picker.dark .tools button.primary:enabled{background:#a4e2cc;color:#193f35}
#nai-scene-picker .roles label{padding:3px 8px;background:var(--field);border-radius:7px}

`;
  force(bar,{position:'static',inset:'auto',transform:'none',translate:'none',margin:'9px 0',padding:'0',width:'100%','max-width':'600px','max-height':'none',height:'auto',overflow:'visible','flex-direction':'column','box-shadow':'none','backdrop-filter':'none',background:'transparent',border:'0','border-radius':'0'});
  force(body,{background:'var(--surface)',padding:'9px','border-radius':'14px'});
  force(body,{'min-height':'0',overflow:'auto','overscroll-behavior':'contain',flex:'1 1 auto'});
  force(tools,{display:'grid',flex:'none',gap:'3px','grid-template-columns':'36px 1fr 1.38fr 1.22fr','padding-top':'4px',position:'static',visibility:'visible',opacity:'1'});
  for(const b of [stop,checkGroup,go])force(b,{display:'block',position:'static',visibility:'visible','min-width':'0',width:'100%',height:'auto','white-space':'normal','line-height':'1.3','padding-inline':'2px'});
  const count=doc.createTextNode('详情'),arrow=make('span','');
  arrow.setAttribute('aria-hidden','true');
  arrow.style.cssText='display:inline-block;margin-left:6px;vertical-align:middle;width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:6px solid currentColor';
  toggle.replaceChildren(count,arrow);
  toggle.title='查看选段、分组和角色设置';
  force(toggle,{display:'block','white-space':'nowrap',padding:'0','min-width':'0'});
  function caption(el,text){if(el.textContent!==text)el.textContent=text}
  function place(){
    if(!active||!bar.isConnected)return;
    if(expanded){
      const h=w.visualViewport?.height||w.innerHeight;
      force(body,{'max-height':Math.max(100,h*.36)+'px'});
      if(!body.parentNode)bar.prepend(body);
    }else if(body.parentNode)body.remove();
    caption(count,expanded?'收起':selected.size?selected.size+' 段':'详情');
    arrow.style.transform=expanded?'rotate(180deg)':'none';
    toggle.setAttribute('aria-expanded',String(expanded));
    caption(stop,editing<0?'×':'↶');
    stop.title=editing<0?'退出选段':'撤销修改';
    stop.setAttribute('aria-label',stop.title);
    caption(go,groups.length?'生成'+groups.length+'张':'生成');
  }
  function showPicker(){
    if(!css.isConnected)doc.head.append(css);
    const item=ordered().at(-1)||groups.at(-1)?.at(-1);
    if(!item||!rootRef?.isConnected){
      if(bar.parentNode!==doc.body)doc.body.append(bar);
      force(bar,{display:'none'});
      return;
    }
    const anchor=item.anchor||item.node;
    if(anchor===rootRef||!rootRef.contains(anchor)){
      if(bar.parentNode!==rootRef)rootRef.append(bar);
    }else if(anchor.nextSibling!==bar)anchor.after(bar);
    force(bar,{display:'flex',visibility:'visible',opacity:'1','pointer-events':'auto'});
    place();
  }
  function watchLayout(){
    const opts={signal:controller.signal,passive:true};
    w.addEventListener('resize',place,opts);
    w.visualViewport?.addEventListener('resize',place,opts);
    doc.addEventListener('scrollend',()=>{
      if(active&&!busy&&rootRef){mount();if(rootRef?.isConnected)paint()}
    },{...opts,capture:true});
  }
  function ordered(){return [...selected.values()].sort((a,b)=>a.node.compareDocumentPosition(b.node)&4?-1:1)}
  let selectionRef=null,waitingForText=false;
  function reset(){selected.clear();groups.length=0;editing=-1;rootRef=null;selectionRef=null;waitingForText=false}
  const normalizeName=value=>String(value||'').replace(/\s+/g,'').toLowerCase();
  const roleRules=new WeakMap();
  function matchRoles(){
    const lines=[...groups.flat(),...selected.values()].map(item=>normalizeName(item.text));
    for(const check of roles.querySelectorAll('input[type=checkbox]')){
      const rule=roleRules.get(check);
      if(!rule||rule.manual)continue;
      check.checked=rule.names.some(name=>lines.some(line=>line.includes(name)));
    }
  }
  function renderDetails(){
    if(opts().roles!==false)matchRoles();
    list.replaceChildren();
    list.style.maxHeight='17dvh';
    ordered().forEach(({node,text},i)=>{
      const row=button(make('button',(i+1)+' · '+text.slice(0,25)+(text.length>25?'…':'')+' ×'));
      row.className='row';
      row.onclick=()=>{selected.delete(node);refresh()};list.append(row);
    });
    groups.forEach((group,index)=>{
      const box=make('details',''),summary=make('summary','第 '+(index+1)+' 张 · '+group.length+' 段 · '+group[0].text.slice(0,12)+'…');
      box.append(summary);
      group.forEach(it=>{const p=make('div',it.text);p.style.cssText='margin:5px 0;overflow-wrap:anywhere';box.append(p)});
      const edit=button(make('button','修改')),del=button(make('button','删除这组'));
      edit.disabled=del.disabled=!!selected.size||editing>=0;
      edit.onclick=()=>{expanded=false;editing=index;group.forEach(it=>selected.set(it.node,it));refresh()};
      del.onclick=()=>{groups.splice(index,1);refresh()};
      box.append(edit,del);list.append(box);
    });
    list.scrollTop=0;body.scrollTop=0;
  }
  function refresh(){
    if(expanded)renderDetails();
    checkGroup.disabled=!selected.size;
    caption(checkGroup,editing<0?'✓ 合为一张':'✓ 保存修改');
    go.disabled=!groups.length||!!selected.size||editing>=0;
    for(const b of [go,checkGroup])b.style.opacity=b.disabled?'.45':'1';
    if(!selected.size&&!groups.length){rootRef=null;selectionRef=null}
    paint();if(active)showPicker();
  }
  checkGroup.onclick=()=>{
    if(!selected.size)return;
    if(editing<0)groups.push(ordered());else groups[editing]=ordered();
    expanded=false;editing=-1;selected.clear();refresh();
  };
  const context=()=>w.SillyTavern?.getContext();
  const boundHere=(preset,ctx)=>!!ctx?.chatId&&preset?.bindChatId===ctx.chatId&&(!preset.bindCharacterCard||preset.bindCharacterCard===ctx.name2);
  const entryId=e=>typeof e==='string'?e:e?.characterPresetName||e?.name||e?.presetName;
  let chatEvents,chatEvent;
  function onChat(){if(active)cancel();queueMicrotask(()=>trail.repaint())}

  function prepare(){

    reset();refresh();roles.replaceChildren();traits.value='';
    const st=config(),ctx=context(),all=st.characterEnablePresets||{};
    const sets=Object.values(all),bound=sets.filter(p=>p?.bindChatId);
    const current=boundHere(all[st.characterEnablePresetId],ctx)?all[st.characterEnablePresetId]:bound.find(p=>boundHere(p,ctx));
    const reserved=new Set(bound.flatMap(p=>(p.characters||[]).map(entryId)));
    const ids=new Set((current||all[st.characterEnablePresetId])?.characters?.map(entryId)||[]);
    const people=Object.entries(st.characterPresets||{}).filter(([id,c])=>c&&typeof c==='object'&&id.trim()&&(current?ids.has(id):!reserved.has(id)));
    const enabled=people.filter(([id])=>ids.has(id));
    const others=people.filter(([id])=>!ids.has(id));
    function renderPeople(parent,items){
      for(const [id,c] of items){
        const name=String(c.nameCN||c.nameEN||id).split('|')[0].trim()||id;
        const label=make('label',''),check=make('input','');
        check.type='checkbox';check.value=name;const aliases=[c.nameCN,c.nameEN].flatMap(x=>String(x||'').split('|')).map(normalizeName).filter(Boolean);
        const rule={names:aliases.length?aliases:[normalizeName(id)],manual:false};
        roleRules.set(check,rule);
        check.onchange=()=>{rule.manual=true};
        check.dataset.appearance=[c.characterTraits,c.facialFeatures].filter(x=>typeof x==='string'&&x.trim()).join(', ');
        label.style.marginRight='6px';label.append(check,' '+name);parent.append(label);
      }
    }
    if(enabled.length){
      roles.append(make('span','当前启用 · '));renderPeople(roles,enabled);
    }
    if(others.length){
      const box=make('details','');box.open=!enabled.length;
      box.append(make('summary','角色库 · 仅本次参考（'+others.length+'）'));
      renderPeople(box,others);roles.append(box);
    }
    if(!people.length)roles.append(make('span','本档暂无可用角色，可手填外貌'));
    chatRef=w.SillyTavern?.getContext()?.chatId;
  }
  function cancel(){observer.disconnect();active=false;markBall();expanded=false;clearMarks();bar.remove();reset();traits.value='';roles.replaceChildren();list.replaceChildren()}
  stop.onclick=()=>{if(editing<0)return cancel();editing=-1;selected.clear();refresh()};
  go.onclick=async()=>{
    if(busy||!groups.length||selected.size||editing>=0)return;
    const items=groups.flat(),root=rootRef;
    bar.remove();clearMarks();
    const currentText=root?.textContent?.replace(/\s/g,'')||'';
    if(chatRef!==context()?.chatId||!root?.isConnected||items.some(x=>!root.contains(x.node)||!currentText.includes(x.text.replace(/\s/g,'')))){cancel();return notify('聊天内容已变化，请重新选段')}
    if(opts().roles!==false)matchRoles();
    const names=Array.from(roles.querySelectorAll('input:checked'),x=>x.value+(x.dataset.appearance?'（'+x.dataset.appearance+'）':''));
    const bonus=sceneBonus(config(),root.textContent||"");
    const demand=[
      opts().continuity===false?'':'根据所选场景之前的正文延续每个人最近明确的穿搭和配饰，换装或摘下后按新的状态描绘，不要把后续造型提前。',
      config().defaultImageDemand||'',
      '本次按下列 '+groups.length+' 组场景配图，每组只生成一张。按编号在同一个 <images> 中输出 '+(groups.length+Number(bonus))+' 个独立 <image>，每组沿用当前预设的定位和标签格式。组内各段共同描述同一场景，综合环境、人物和动作，选择一个最有代表性的瞬间，画成单幅画面。不要按段拆图、拼图、分格或合并不同组。每张正文图用该组最后一段的原文定位，插在该段之后。',
      '根据整楼正文、上下文、世界书和角色资料辨认代词。每张图都完整重复该人物的固定外貌标签，发色、瞳色、发型和特征保持一致，禁止因光照改变固有颜色。仅描绘该组所选瞬间的在场人物。',
      names.length?'以下是人物身份参考，仅在出场时使用其角色资料：'+names.join('、'):'',
      traits.value.trim()?'本次固定外貌：'+traits.value.trim():'',
      ...groups.map((group,i)=>'【第'+(i+1)+'张 · 共'+group.length+'段 · 合成一幅】\n'+group.map(it=>it.text).join('\n\n')+'\n【第'+(i+1)+'张结束】')
    ].filter(Boolean).join('\n\n');
    busy=true;
    try {if(await send(root,demand,items[0].x,items[0].y,bonus)){if(opts().exit===false&&active){expanded=false;prepare()}else cancel()}}
    catch(err){notify('未能打开智绘姬，请检查点击触发设置')}
    finally{busy=false;if(active)showPicker()}
  };
  const controller=new w.AbortController();
  const opts=()=>_getNaiSettings()?.sceneOptions||{};
  const available=()=>!!W()&&!context()?.extensionSettings?.disabledExtensions?.some(x=>x.split('/').pop()==='st-chatu8');
  const enabled=()=>available()&&opts().enabled!==false;
  const shades=['#a8cfac','#a4c7df','#e7b7c7'];
  const tint=()=>/^#[0-9a-f]{6}$/i.test(opts().color)?opts().color:shades[0];
  function saveOption(k,v){
    const ns=_getNaiSettings();if(!ns)return;
    ns.sceneOptions={...opts(),[k]:v};_saveNaiSettings();
  }
  const skin=make('style','');
  doc.head.append(skin);
  function colorize(c=tint()){
    const next='::highlight(nai-scene-picked){background-color:'+c+'40} #chat .mes_text .nai-scene-mark,.nl-sc-preview{box-shadow:-3px 0 '+c+';background:linear-gradient(90deg,'+c+'40,'+c+'0e)} #nl-floating-ball-v2.nl-selecting{outline:3px solid '+c+'}';
    if(skin.textContent!==next)skin.textContent=next;
  }
  colorize();
  css.textContent+=`
#nl-floating-ball-v2{-webkit-touch-callout:none}
#nl-floating-ball-v2.nl-selecting:after{content:"✎";display:grid;place-items:center;position:absolute;inset:0;background:#152b39aa;color:white;font:26px system-ui}
#nl-quick{position:fixed;inset:0;pointer-events:none;z-index:100009}
#nl-quick button{position:absolute;pointer-events:auto;appearance:none;box-sizing:border-box;width:38px;height:38px;min-width:0;min-height:0;padding:0;margin:0;display:grid;place-items:center;background:transparent!important;border:none!important;border-radius:0;box-shadow:none!important;color:#49546a;cursor:pointer;touch-action:manipulation;transition:transform .15s}
#nl-quick button svg{filter:drop-shadow(0 0 1px white) drop-shadow(0 0 2px white)}
#nl-quick.dark button{color:#edf0fe}
#nl-quick.dark button svg{filter:drop-shadow(0 0 2px #24263a) drop-shadow(0 0 1px #24263a)}
#nl-quick button:hover,#nl-quick button:focus-visible{transform:scale(1.13);color:#8677bd}
#nl-quick button:active{transform:scale(.94)}
#nl-sc-options>label{position:absolute;right:12px;top:7px;gap:6px}
#nl-sc-options details[open]>label:first-of-type{border-top:1px solid #8093a833;margin-top:4px}
#nl-sc-options{position:relative;margin-top:10px;padding:8px 12px;border:1px solid #8093a844;border-radius:12px;font:13px/1.5 system-ui}
#nl-sc-options label{display:flex;align-items:center;justify-content:space-between;min-height:36px;cursor:pointer}
#nl-sc-options .palette{display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin:9px 0}
#nl-sc-options .palette button[data-color],#nl-sc-options input[type=color]{box-sizing:border-box;width:27px;height:27px;min-width:0;padding:0;border:1px solid #8898ab55;border-radius:50%;cursor:pointer}
#nl-sc-options .palette button[aria-pressed=true]{outline:2px solid currentColor;outline-offset:2px}
#nl-sc-options input[type=color]{border-radius:6px;overflow:hidden}
#nl-sc-options .nl-sc-preview{padding:8px;margin:8px 0 0 3px;border-radius:4px}
`;

  function renderOptions(anchor){
    if(!anchor)return;
    const quick=make('label','快捷菜单'),check=make('input','');
    quick.title='单击悬浮球展开快捷菜单';
    const enabledLabel=anchor.querySelector('#nl-floating-toggle').closest('label');
    const switches=make('div','');
    switches.className='nl-ball-switches';
    enabledLabel.before(switches);
    check.id='nl-quick-toggle';check.type='checkbox';check.checked=opts().quick===true;
    check.onchange=()=>{saveOption('quick',check.checked);dismiss()};
    check.setAttribute('aria-label',quick.title);
    quick.prepend(check);switches.append(enabledLabel,quick);
    if(!available())return;
    const section=make('section','');section.id='nl-sc-options';
    const details=make('details',''),title=make('summary','段落配图');
    title.style.cssText='cursor:pointer;font-weight:600;line-height:34px;margin-right:76px';
    details.append(title);
    for(const [key,text] of [['enabled','启用'],['hold','长按悬浮球选段 · 0.4 秒'],['roles','按正文自动勾选角色'],['exit','提交生图后退出选段'],['preserve','保留同楼已有配图'],['continuity','按上下文延续穿搭与配饰']]){
      const label=make('label',text),input=make('input','');input.type='checkbox';input.checked=opts()[key]!==false;
      input.onchange=()=>{saveOption(key,input.checked);if(!enabled()&&active)cancel();mount()};
      if(key==='enabled'){
        input.setAttribute('aria-label','启用段落配图');label.prepend(input);section.append(label);
      }else{label.append(input);details.append(label)}
    }
    const palette=make('div',''),custom=make('input',''),resetColor=button(make('button','恢复默认'));
    custom.type='color';custom.title='自定义选段颜色';custom.setAttribute('aria-label',custom.title);
    palette.className='palette';
    function update(c,save){
      if(save)saveOption('color',c);
      colorize(c);custom.value=c;
      for(const b of palette.querySelectorAll('button[data-color]'))b.setAttribute('aria-pressed',String(b.dataset.color===c));
    }
    shades.forEach((c,i)=>{
      const b=button(make('button',''));b.dataset.color=c;b.style.background=c;
      b.title=['嫩绿','淡蓝','樱花粉'][i];b.setAttribute('aria-label',b.title);
      b.onclick=()=>update(c,true);palette.append(b)
    });
    custom.oninput=()=>update(custom.value,true);custom.onchange=custom.oninput;
    resetColor.className='nl-btn ghost';resetColor.onclick=()=>update(shades[0],true);
    palette.append(custom);update(tint(),false);
    section.append(details);details.append(make('strong','选段颜色'),palette,make('div',''));details.lastChild.className='nl-sc-preview';details.lastChild.textContent='轻点正文，选中的段落会这样显示。';
    resetColor.style.cssText='margin:0 0 0 auto;flex:0 0 auto!important;width:auto!important;border-radius:8px!important;padding:6px 10px!important;font-size:12px!important';palette.append(resetColor);anchor.after(section);
  }
  let dial=null;
  function dismiss(){dial?.remove();dial=null}
  function markBall(){doc.getElementById('nl-floating-ball-v2')?.classList.toggle('nl-selecting',active)}
  function toggleSelection(){
    dismiss();
    if(active){if(!busy)cancel();return}
    if(enabled())enter();
  }
  async function randomArtist(){
    const ns=_getNaiSettings()||{},group=nlRandomPools('artist').find(g=>g.id===ns.randomArtistPoolId);
    if(!group&&ns.randomArtistPoolId&&ns.randomArtistPoolId!=='all')return notify('随机分组已不存在，请重新选择');
    const items=(await I.all()).filter(x=>!group||group.items.includes(x.id));
    const choice=nlPickDifferent(items,nlCurrentPresetName(),x=>x.name);
    if(choice){ns.randomArtistLastId=choice.id;applyPresetEntry(choice);_saveNaiSettings()}else notify('当前随机范围里没有收藏');
  }
  function openDial(ball){
    if(dial){dismiss();return}
    const rect=ball.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const sx=x>w.innerWidth/2?-1:1,sy=y>w.innerHeight/2?-1:1;
    dial=make('div','');dial.id='nl-quick';dial.classList.toggle('dark',_getNaiSettings()?.theme==='dark');
    const actions=[['段落配图','pen-nib',toggleSelection],['切换预设','images',nlOpenPresetSwitcherPanel],['随机画师','shuffle',randomArtist],['设置','sliders',()=>{nlOpenPresetSwitcherPanel();M('parse');doc.getElementById('nl-floating-settings')?.scrollIntoView({block:'nearest'})}]];
    if(!enabled())actions.shift();
    const radius=actions.length===4?90:72;
    actions.forEach(([text,icon,fn],i)=>{
      const b=button(make('button',''));b.title=text;b.setAttribute('aria-label',text);
      const symbol=doc.createElementNS('http://www.w3.org/2000/svg','svg');
      const paths={'pen-nib':'M4 20l3-10 9-5 3 3-5 9-10 3 6-6 M15 4l2-2 5 5-2 2 M12 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0','images':'M4 4h16v16H4z M4 16l5-5 5 5 3-3 3 3 M17 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0','shuffle':'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3 M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3','sliders':'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h4m4 0h10 M7 4h4v4H7z M14 10h4v4h-4z M7 16h4v4H7z'};
      symbol.setAttribute('viewBox','0 0 24 24');symbol.style.cssText='width:19px;height:19px;stroke:currentColor;stroke-width:1.7;fill:none;stroke-linejoin:round;stroke-linecap:round';
      const path=doc.createElementNS(symbol.namespaceURI,'path');path.setAttribute('d',paths[icon]);symbol.append(path);b.prepend(symbol);
      const angle=i*Math.PI/(2*(actions.length-1));
      const left=x+sx*radius*Math.sin(angle),top=y+sy*radius*Math.cos(angle);
      b.style.left=Math.max(3,Math.min(left-19,w.innerWidth-41))+'px';b.style.top=Math.max(3,Math.min(top-19,w.innerHeight-41))+'px';
      b.onclick=ev=>{ev.stopPropagation();dismiss();fn()};dial.append(b);
    });
    doc.body.append(dial);
  }
  const events={capture:true,signal:controller.signal};
  doc.addEventListener('pointerdown',e=>{if(!e.target.closest('#nl-quick,#nl-floating-ball-v2'))dismiss()},events);
  doc.addEventListener('keydown',e=>{if(e.key==='Escape'){if(dial)dismiss();else if(active&&!busy)cancel()}},events);
  w.addEventListener('resize',()=>{
    const ball=doc.getElementById('nl-floating-ball-v2');
    if(!ball||ball.style.display==='none')return;
    nlPositionFloatingBall(ball,ball.offsetLeft,ball.offsetTop);
    if(dial){dismiss();openDial(ball)}
  },events);
  function bindBall(ball){
    let timer,down,suppress=false;
    const stopTimer=()=>w.clearTimeout(timer);
    ball.setAttribute('role','button');ball.tabIndex=0;
    ball.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      stopTimer();suppress=false;down=e;
      if(enabled()&&opts().hold!==false)timer=w.setTimeout(()=>{
        if(!down||!ball.isConnected||ball._nlMoved)return;
        suppress=true;toggleSelection();
      },400);
    });
    const move=e=>{
      if(down&&e.pointerId===down.pointerId&&Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)>5){
        suppress=true;stopTimer();dismiss()
      }
    };
    const end=e=>{if(down&&e.pointerId===down.pointerId){stopTimer();down=null}};
    w.addEventListener('pointermove',move,true);w.addEventListener('pointerup',end,true);w.addEventListener('pointercancel',end,true);
    ball.addEventListener('contextmenu',e=>{if(enabled()&&opts().hold!==false)e.preventDefault()});
    ball.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();suppress=false;ball.click()}});
    ball.addEventListener('click',e=>{
      e.preventDefault();e.stopPropagation();
      if(suppress||ball._nlMoved){suppress=false;return}
      if(active)toggleSelection();
      else if(opts().quick===true)openDial(ball);
      else nlOpenPresetSwitcherPanel();
    });
    const old=ball._nlDragCleanup;
    ball._nlDragCleanup=()=>{old?.();stopTimer();dismiss();w.removeEventListener('pointermove',move,true);w.removeEventListener('pointerup',end,true);w.removeEventListener('pointercancel',end,true)};
    markBall();
  }

  watchLayout();
  async function enter(){
    if(busy||active||!enabled())return;
    const panel=doc.getElementById('nai-lib-panel-v2');
    try{
      if(!active||!bar.isConnected)prepare();
      bar.classList.toggle('dark',panel?panel.classList.contains('nl-dark'):!!w.matchMedia?.('(prefers-color-scheme: dark)').matches);
      if(!bar.isConnected)doc.body.append(bar);
      active=true;markBall();
      const chat=doc.getElementById('chat');
      if(chat)observer.observe(chat,{childList:true,subtree:true});
      if(panel && panel.style.display!=='none'){
        if(typeof panel._nlClosePresetSwitcherPanel==='function')await panel._nlClosePresetSwitcherPanel();
        else panel.querySelector('.nl-close')?.click();
      }
      if(!active)return;
      if(panel&&panel._nlClosePresetSwitcherPanel&&w.getComputedStyle(panel).display!=='none'){cancel();return}
      showPicker();
      notify('轻点正文选段，再点 ✓ 合为一张。点悬浮球或按 Esc 退出');
    }catch(err){cancel();nlAsk({title:"段落配图打开失败",message:err.message,notice:true})}
  }
  // Chat renderers can recycle the message body or just replace its paragraphs.
  // Only restore exact, unambiguous selections within the same reply.
  function restoreNodes(root,items){
    const missing=items.filter(it=>!root.contains(it.node)||(it.last&&!root.contains(it.last)));
    if(!missing.length)return true;
    const key=text=>text.replace(/\s+/g,' ').trim();
    const wanted=new Set(missing.map(it=>key(it.text)));
    const matches=new Map(),seen=new Set();
    const walk=doc.createTreeWalker(root,4);
    let node;
    while((node=walk.nextNode())){
      if(!node.data.trim()||node.parentElement.closest('#nai-scene-picker,button,script,style,[hidden],.nai-no-scene,.st-chatu8-image-container'))continue;
      const part=paragraphFromNode(root,node);
      if(part?.last&&root.contains(part.last))walk.currentNode=part.last;
      if(!part||seen.has(part.node))continue;
      seen.add(part.node);
      const text=key(part.text);
      if(wanted.has(text))matches.set(text,matches.has(text)?null:part);
    }
    const parts=missing.map(it=>matches.get(key(it.text)));
    if(parts.some(p=>!p))return false;
    const pending=[...selected.values()];
    missing.forEach((it,i)=>Object.assign(it,{last:null,anchor:null},parts[i]));
    selected.clear();for(const it of pending)selected.set(it.node,it);
    return true;
  }
  function mount(){
    if(!active||busy||!rootRef||!selectionRef)return;
    const {floor,msg,swipe}=selectionRef;
    const ctx=context();
    if(ctx?.chatId!==chatRef||ctx?.chat?.[floor]!==msg||(msg?.swipe_id??0)!==swipe){cancel();return}
    const root=rootRef.isConnected&&rootRef.closest('.mes')?.getAttribute('mesid')===String(floor)
      ?rootRef:doc.querySelector('#chat .mes[mesid="'+floor+'"] .mes_text');
    if(!root)return;
    const items=[...new Set([...groups.flat(),...selected.values()])];
    const stale=root!==rootRef||items.some(it=>!root.contains(it.node)||(it.last&&!root.contains(it.last)));
    if(stale){
      waitingForText=true;
      if(!root.textContent.trim())return;
      if(!restoreNodes(root,items))return;
      rootRef=root;
      root.querySelectorAll('#nai-scene-picker').forEach(el=>{if(el!==bar)el.remove()});
      if(expanded)renderDetails();
      paint();
    }
    waitingForText=false;
    if(stale||!bar.isConnected)showPicker();
  }
  let restoreFrame=0;
  const observer=new w.MutationObserver(records=>{
    if(!active||busy||!rootRef||restoreFrame)return;
    if(rootRef.isConnected&&bar.isConnected&&!records.some(r=>(waitingForText||r.removedNodes.length)&&rootRef.contains(r.target)&&!bar.contains(r.target)))return;
    restoreFrame=w.requestAnimationFrame(()=>{restoreFrame=0;mount()});
  });

  function paragraph(event,root){
    const x=event.clientX,y=event.clientY;
    const pos=doc.caretPositionFromPoint?.(x,y);
    const range=pos?null:doc.caretRangeFromPoint?.(x,y);
    const hit=pos?.offsetNode||range?.startContainer;
    const offset=pos?.offset??range?.startOffset;
    if(hit?.nodeType!==3||!root.contains(hit)||bar.contains(hit))return null;
    const finger=event.pointerType==='touch';
    if(!event.target.contains(hit)&&(!finger||!event.target.closest('p,li,blockquote')?.contains(hit)))return null;
    // A finger often lands in the leading between glyphs. Keep the hit area
    // inside the text line, not the entire paragraph box or the message.
    const probe=doc.createRange();
    const lineHeight=finger?parseFloat(w.getComputedStyle(hit.parentElement).lineHeight)||0:0;
    const padX=finger?9:0;
    const onText=[offset,offset-1].some(i=>{
      if(!hit.data[i]||(!hit.data[i].trim()&&(!finger||!hit.data.trim())))return false;
      probe.setStart(hit,i);probe.setEnd(hit,i+1);
      return Array.from(probe.getClientRects()).some(r=>{
        if(!r.width||!r.height)return false;
        const padY=finger?Math.min(16,Math.max(3,(lineHeight-r.height)/2+1)):0;
        return x>=r.left-padX&&x<r.right+padX&&y>=r.top-padY&&y<r.bottom+padY;
      });
    });
    if(!onText)return null;
    return paragraphFromNode(root,hit);
  }
  function paragraphFromNode(root,hit){
    const blocks='p,li,blockquote,h1,h2,h3,h4,h5,h6,div,section,article';
    const el=hit.parentElement.closest(blocks);
    const block=el&&root.contains(el)?el:root;
    if(block!==root&&!block.querySelector(blocks+',br'))return {node:block,text:(block.innerText||block.textContent).trim()};
    const walk=doc.createTreeWalker(block,5,{acceptNode:n=>bar.contains(n)?2:1});
    // Start at the tapped text. Stop at the adjacent line boundaries in both directions.
    const boundary=n=>n.nodeType===1?n.matches(blocks+',br'):n.parentElement.closest(blocks)!==block;
    const readable=n=>n.nodeType===3&&!n.parentElement.closest('button,script,style,[hidden],.nai-no-scene');
    if(!readable(hit))return null;
    let first=hit,last=hit,node,line=hit.data;
    walk.currentNode=hit;
    while((node=walk.previousNode())&&!boundary(node)){
      if(readable(node)){first=node;line=node.data+line}
    }
    walk.currentNode=hit;
    while((node=walk.nextNode())&&!boundary(node)){
      if(readable(node)){last=node;line+=node.data}
    }
    return {node:first,last,anchor:node?.nodeName==='BR'&&node.parentElement===block?node:block,text:line.trim()};
  }
  const menu=()=>doc.querySelector('.st-chatu8-click-trigger-bubble');
  // 智绘姬 also splits multiple regex: entries inside a single image block.
  function sceneBonus(st,body){
    const profiles=st.test_context_profiles||{};
    const key=st.llm_request_type_configs?.image_gen?.context_profile||'默认';
    const entries=(profiles[key]||Object.values(profiles)[0])?.entries;
    if(!Array.isArray(entries))return false;
    const hit=words=>String(words||'').split(',').some(w=>w.trim()&&body.includes(w.trim()));
    return entries.some(entry=>{
      if(!entry?.enabled||typeof entry.content!=='string')return false;
      if(entry.triggerMode==='trigger'&&(!hit(entry.triggerWords)||(entry.andTriggerWords?.trim()&&!hit(entry.andTriggerWords))))return false;
      const rule=entry.content.replace(/\{\{\/\/[\s\S]*?\}\}|<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g,'');
      return rule.split(/[。！？；\n]/).some(line=>
        !/禁止|不要|不得|无需|不需要|不再|不生成|不额外|不追加|取消|可选|示例/.test(line)&&
        /彩蛋|小剧场/.test(line)&&/额外|追加|独立计算|另加/.test(line)&&
        /生成|绘制|添加|追加/.test(line)&&/(?:1|一)\s*(?:张|幅|个|页)/.test(line));
    });
  }

  function limitSceneReply(raw,targets,bonus=false){
    if(typeof raw!=='string'||!targets.length)return raw;
    const think='(?:think(?:ing)?|motion_trajectory|video_asset_think|Tag_think|pipeline_trace|latent_analysis)';
    const clean=raw.replace(new RegExp('<'+think+'\\b[^>]*>[\\s\\S]*?</'+think+'>','gi'),'')
      .replace(new RegExp('^[\\s\\S]*?</'+think+'>','i'),'')
      .replace(/<!--[\s\S]*?-->/g,'').replace(/^[\s\S]*?<content>\s*/i,'').replace(/<\/?hidden\b[^>]*>/gi,'');
    const blocks=Array.from(clean.matchAll(/<images>([\s\S]*?)<[/\\]images>/gi),m=>m[1]);
    const compact=s=>s.replace(/[\s\p{P}]/gu,'').toLowerCase();
    const entries=[];
    const st=config(),begin=st.startTag||'image###',echo=String(st.tagthinkEcho)==='true';
    for(const body of blocks.length&&clean.match(/<images>/gi)?.length===blocks.length?blocks:[clean]){
      for(const part of body.split(/<[/\\]?image>/i)){
        const marks=[...part.matchAll(/regex\s*:|<regex>/gi)];
        if(!marks.length && (part.includes(begin)||/<prompts>/i.test(part)))entries.push({text:part.trim(),anchor:''});
        marks.forEach((m,i)=>{
          const text=part.slice(i?m.index:0,marks[i+1]?.index).trim();
          const anchor=text.match(/<regex>([\s\S]*?)<\/regex>/i)?.[1]||text.match(/regex\s*:\s*([^<\r\n]+)/i)?.[1]||'';
          entries.push({text,anchor:compact(anchor)});
        });
      }
    }
    if(entries.length<=targets.length)return raw;
    const eligible=entries.filter(e=>e.text.includes(begin)||/<prompts>/i.test(e.text)||echo)
      .map((e,order)=>({...e,order}));
    const pool=eligible.filter(e=>e.anchor);
    // Reserve exact locations first so a fallback cannot steal a later scene.
    // At the expected length preserve wrappers, except when an extra scene
    // was inserted before the last explicitly requested paragraph.
    if (bonus && entries.length===targets.length+1 && !pool.length) return raw;
    const chosen=targets.map(target=>{
      const key=compact(target);
      const exact=pool.findIndex(e=>key===e.anchor);
      const index=exact>=0?exact:pool.findIndex(e=>key.includes(e.anchor)||key&&e.anchor.includes(key));
      return index<0?null:pool.splice(index,1)[0];
    });
    if (bonus && entries.length===targets.length+1 &&
        (chosen.some(e=>!e) || !chosen.includes(eligible[eligible.length-1]) || eligible.length!==entries.length)) return raw;
    const kept=chosen.map(e=>e||pool.shift()).filter(Boolean);
    if(bonus){
      const used=new Set(kept);
      const lastOrder=kept.reduce((m,e)=>Math.max(m,e.order),-1);
      const extra=[...eligible].reverse().find(e=>!used.has(e)&&e.order>lastOrder);
      if(extra)kept.push(extra);
    }
    if(!kept.length)return raw;
    return '<images>\n'+kept.map(e=>'<image>\n'+e.text+'\n</image>').join('\n')+'\n</images>';
  }

  // Scope the response filter and temporary locks to this request, floor and swipe.
  function protectExisting(root,marker,targets,bonus=false){
    const ctx=context(),events=ctx?.eventSource,chatId=ctx?.chatId;
    const floor=Number(root.closest('.mes[mesid]')?.getAttribute('mesid'));
    const msg=ctx?.chat?.[floor],swipe=msg?.swipe_id??0;
    if(!msg||!events?.on||chatId==null)return ()=>{};
    const req='ch-llm-image-gen-request',res='ch-llm-image-gen-response';
    const ids=new Set(),render=ctx.eventTypes?.[msg.is_user?'USER_MESSAGE_RENDERED':'CHARACTER_MESSAGE_RENDERED'];
    const same=()=>context()?.chatId===chatId&&context()?.chat?.[floor]===msg&&(msg.swipe_id??0)===swipe;
    const remove=(name,fn)=>{if(name)(events.removeListener||events.off)?.call(events,name,fn)};
    let expire,releaseTimer,undo,original,oldList;
    function release(){
      w.clearTimeout(releaseTimer);
      if(!undo)return;
      const changed=msg.mes!==original||msg.extra?.images?.[swipe]!==oldList;
      undo();undo=null;
      if(changed&&same())Promise.resolve(ctx.saveChat?.()).catch(()=>notify('请检查聊天是否保存成功'));
      if(changed)dispose();
    }
    function dispose(){
      w.clearTimeout(expire);
      remove(req,request);remove(res,response);remove(render,rendered);remove(chatEvent,dispose);
      controller.signal.removeEventListener('abort',dispose);
      release();
    }
    function rendered(id){if(Number(id)===floor)release()}
    function request(data){
      if(!same())return dispose();
      if(!data?.id||!Array.isArray(data.prompt))return;
      const text=data.prompt.flatMap(m=>Array.isArray(m.content)?m.content.map(part=>part.text||''):[m.content]).join('\n');
      if(text.includes(marker)){
        ids.add(data.id);
        w.clearTimeout(expire);
        expire=w.setTimeout(dispose,660000);
      }
    }
    // A failed parse can immediately start another request with the same prompt.
    function awaitRetry(){
      w.clearTimeout(expire);
      expire=w.setTimeout(dispose,5000);
    }
    function response(data){
      if(!ids.delete(data?.id))return;
      if(!data.success||data.testMode)return dispose();
      data.result=limitSceneReply(data.result,targets,bonus);
      if(!same())return dispose();
      if(opts().preserve===false)return awaitRetry();
      if(undo)return;
      original=msg.mes||'';
      oldList=msg.extra?.images?.[swipe];
      const st=config();
      if(String(st.insertOriginalText)==='true'&&original.length>=100){
        const begin=st.startTag||'image###',end=st.endTag||'###';
        const existing=msg.extra?.lockedTags||[],added=new Set();
        for(const [,body] of original.matchAll(/<image>([\s\S]*?)<\/image>/g)){
          const start=body.indexOf(begin);
          if(start<0)continue;
          const stop=body.indexOf(end,start+begin.length);
          if(stop<0)continue;
          const tag=body.slice(start+begin.length,stop).trim();
          if(tag&&!existing.includes(tag))added.add(tag);
        }
        if(!added.size)return awaitRetry();
        const extra=msg.extra??={},previous=extra.lockedTags;
        const locks=extra.lockedTags=[...existing,...added];
        undo=()=>{
          if(extra.lockedTags!==locks)return;
          const kept=locks.filter(t=>!added.has(t));
          if(kept.length||previous)extra.lockedTags=kept;
          else delete extra.lockedTags;
        };
      }else{
        if(!Array.isArray(oldList))return awaitRetry();
        const changes=oldList.filter(img=>img?.tag&&!img.locked).map(img=>[img,img.locked]);
        if(!changes.length)return awaitRetry();
        for(const [img] of changes)img.locked=true;
        undo=()=>{for(const [img,old] of changes)if(img.locked===true){
          if(old===undefined)delete img.locked;else img.locked=old;
        }};
      }
      releaseTimer=w.setTimeout(release,5000);
    }
    (events.makeFirst||events.on).call(events,req,request);
    (events.makeFirst||events.on).call(events,res,response);
    if(render)events.on(render,rendered);
    if(chatEvent)events.on(chatEvent,dispose);
    controller.signal.addEventListener('abort',dispose,{once:true});
    expire=w.setTimeout(dispose,660000);
    return dispose;
  }

  async function send(root,text,x,y,bonus){
    const st=w.SillyTavern?.getContext()?.extensionSettings?.['st-chatu8'];
    if(!st)return notify('请先启用智绘姬');
    if(menu()||doc.querySelector('.st-chatu8-popup-textarea'))return notify('请先关闭智绘姬弹窗');
    const temp=(name,fn,value=true)=>{
      const had=Object.hasOwn(st,name),old=st[name];
      try {st[name]=value;return fn()} finally {if(had)st[name]=old;else delete st[name]}
    };
    const mute=make('style','.st-chatu8-click-trigger-overlay,.st-chatu8-click-trigger-bubble{opacity:0!important;pointer-events:none!important;transition:none!important;animation:none!important}');
    doc.head.append(mute);
    try{
    const floor=root.closest('.mes')?.getAttribute('mesid');
    const stillHere=()=>active&&root.isConnected&&chatRef===context()?.chatId&&root.closest('.mes')?.getAttribute('mesid')===floor;
    const trigger=ev=>temp('clickTriggerEnabled',()=>root.dispatchEvent(ev));
    trigger(new w.MouseEvent('dblclick',{clientX:x,clientY:y,bubbles:false}));
    for(let i=0;i<3&&!menu();i++){
      if(!stillHere())return;
      for(const type of ['touchstart','touchend']){
        const ev=new w.Event(type,{cancelable:true});
        const point={clientX:x,clientY:y,pageX:x+w.scrollX,pageY:y+w.scrollY,identifier:0,target:root};
        Object.defineProperties(ev,{touches:{value:type==='touchstart'?[point]:[]},changedTouches:{value:[point]},targetTouches:{value:type==='touchstart'?[point]:[]}});
        trigger(ev);
      }
      // Mobile requires three distinct tap timestamps. Allow extra time only if the menu is late.
      if(!menu())await new Promise(done=>w.setTimeout(done,i<2?12:45));
    }
    if(!stillHere())return;
    const button=Array.from(menu()?.querySelectorAll('button')||[]).find(b=>b.textContent.trim()==='图片生成');
    if(!button)return notify('请开启智绘姬的点击触发，等待 3 秒再选段');
    // 智绘姬 3.2.6 在首次 await 之前读取本次需求。
    const marker='【选段任务 '+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9)+'】';
    const discard=protectExisting(root,marker,groups.map(g=>g[g.length-1].text),bonus);
    text+='\n\n'+marker+(bonus
      ? ' 正文按上述分组各输出一张，每组一条定位。另按当前预设的彩蛋或独立小剧场规则，围绕所选剧情在同一 <images> 末尾追加一个独立 <image>，用正文最后一句定位。彩蛋不占正文名额，构图遵循预设。共 '+(groups.length+1)+' 张，不输出任务编号。'
      : ' 仅按上述分组输出，共 '+groups.length+' 张，每组只写一条定位，不输出任务编号。');
    try{temp('defaultImageDemand',()=>temp('imageGenDemandEnabled',()=>button.click(),false),text)}
    catch(error){discard();throw error}
    try{trail.submit(root,groups)}catch{notify("段落记录未能保存")}
    return true;
    }finally{
      const closing=menu()?.closest('.st-chatu8-click-trigger-overlay.closing');
      if(closing)force(closing,{opacity:'0','pointer-events':'none',transition:'none',animation:'none'});
      mute.remove();
    }
  }
  function pick(event){
    if(!active||busy||bar.contains(event.target)||!event.target.closest||event.target.closest('button,a,input,select,textarea,summary,pre,code,img,video,.st-chatu8-image-container,[data-st-chatu8],[contenteditable=true]'))return;
    const root=event.target.closest('#chat .mes[mesid] .mes_text');
    if(!root)return;
    if(rootRef)mount();
    if(!active)return;
    if(waitingForText&&root.closest('.mes[mesid]')?.getAttribute('mesid')===String(selectionRef?.floor))return notify('原选段已变化或存在重复，请退出后重新选段');
    const item=paragraph(event,root);
    if(!item?.text)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(rootRef && rootRef!==root)return notify('智绘姬每次定位一楼，请先提交当前楼的选段');
    if(!rootRef){
      const floor=Number(root.closest('.mes[mesid]').getAttribute('mesid')),msg=context()?.chat?.[floor];
      selectionRef={floor,msg,swipe:msg?.swipe_id??0};
    }
    expanded=false;rootRef=root;
    if(selected.has(item.node))selected.delete(item.node);
    else selected.set(item.node,{...item,x:event.clientX,y:event.clientY});
    refresh();
    return true;
  }
  let touch=null,lastTap=null;
  function begin(e){
    lastTap=null;
    touch=active && e.touches.length===1 && e.target.closest?.('#chat .mes_text') ? e.touches[0] : null;
  }
  function end(e){
    const a=touch,b=e.changedTouches[0];touch=null;
    if(!active||!a||!b||e.touches.length||a.identifier!==b.identifier||Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY)>10||w.getSelection()?.toString())return;
    const picked=pick({target:e.target,pointerType:'touch',clientX:a.clientX,clientY:a.clientY,preventDefault:()=>e.preventDefault(),stopImmediatePropagation:()=>e.stopImmediatePropagation()});
    if(picked)lastTap={x:b.clientX,y:b.clientY,time:Date.now()};
  }
  function click(e){
    if(lastTap&&Date.now()-lastTap.time<450&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<16&&
       (e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||e.isTrusted&&!e.pointerType)){
      lastTap=null;e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(!w.getSelection()?.toString())pick(e);
  }
  doc.addEventListener('touchstart',begin,{capture:true,passive:true});
  doc.addEventListener('touchend',end,{capture:true,passive:false});
  doc.addEventListener('click',click,true);
// Only remount exact local cache hits in vacant native slots. Never trigger generation.
  function watchImageSlots(chat,source){
    const selector='button.st-chatu8-image-button[data-link][data-request-id]';
    const local=new w.AbortController(),signal=local.signal;
    const timers=new Map(),owned=new Map();
    function read(db,id){
      return new Promise((resolve,reject)=>{
        const req=db.transaction('tupianhuancun','readonly').objectStore('tupianhuancun').get(id);
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
      });
    }
    function openGallery(){
      return new Promise((resolve,reject)=>{
        const req=w.indexedDB.open('chatu8_gallery');
        req.onupgradeneeded=()=>req.transaction.abort();
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>resolve(req.result);
      });
    }
    function available(btn){
      if(signal.aborted||!btn.isConnected||!btn.closest('#chat .mes[mesid] .mes_text')||btn.hasAttribute('data-loading')||btn.dataset.activeMode==='video')return false;
      const span=btn.nextElementSibling;
      if(span?.matches('.st-chatu8-image-span'))return span.dataset.requestId===btn.dataset.requestId&&!span.children.length;
      return !Array.from(btn.closest('.mes_text').querySelectorAll('span[data-request-id]')).some(s=>s.dataset.requestId===btn.dataset.requestId);
    }
    function release(img,url){
      w.URL.revokeObjectURL(url);owned.delete(img);
    }
    async function recover(){
      if(!enabled())return;
      const crypto=w.stChatu8CryptoJS||w.CryptoJS,st=config();
      if(!crypto?.MD5||!w.indexedDB||String(st.collapseImage)==='true'||String(st.scriptEnabled)==='false'||String(st.jiuguanchucun)==='true')return;
      const ctx=context(),chat=ctx?.chatId;
      if(!chat)return;
      const jobs=Array.from(doc.querySelectorAll('#chat '+selector)).filter(available).map(btn=>[btn,btn.dataset.link]);
      if(!jobs.length)return;
      const db=await openGallery();
      try{
        const row=await read(db,'tupianshuju');
        if(!row?.shuju)return;
        const meta=JSON.parse(row.shuju);
        for(const [btn,link] of jobs){
          if(signal.aborted||chat!==context()?.chatId)return;
          if(!link||!available(btn))continue;
          const entry=meta[crypto.MD5(link).toString()];
          if(!Array.isArray(entry?.images)||!entry.images.length||entry.activeMode==='video')continue;
          const item=[...entry.images].sort((a,b)=>a.date-b.date)[entry.index??0];
          if(!item?.uuid||item.isVideo)continue;
          const record=await read(db,item.uuid);
          if(!record?.data?.byteLength||!available(btn)||btn.dataset.link!==link||context()?.chatId!==chat)continue;
          let span=btn.nextElementSibling;
          if(!span?.matches('.st-chatu8-image-span')){
            span=make('span','');span.className='st-chatu8-image-span';span.dataset.requestId=btn.dataset.requestId;btn.after(span);
          }
          const img=make('img',''),box=make('div','');
          box.className='st-chatu8-image-container nai-no-scene';
          const format=String(item.format||'png').toLowerCase().replace('jpg','jpeg');
          if(!['png','jpeg','webp','avif','gif'].includes(format))continue;
          const url=w.URL.createObjectURL(new w.Blob([record.data],{type:'image/'+format}));
          owned.set(img,url);
          img.alt='智绘姬缓存图片';img.style.cssText='display:block;max-width:100%;height:auto;margin:8px auto';
          img.onerror=()=>{if(owned.has(img))release(img,url);box.remove()};
          box.append(img);span.append(box);img.src=url;
        }
      }finally{db.close()}
    }
    function schedule(delay=1200){
      if(signal.aborted||timers.has(delay))return;
      timers.set(delay,w.setTimeout(()=>{timers.delete(delay);recover().catch(()=>{})},delay));
    }
    const observer=new w.MutationObserver(records=>{
      if(!owned.size&&!enabled())return;
      for(const [img,url] of owned)if(!img.isConnected)release(img,url);
      for(const r of records){
        if(bar.contains(r.target))continue;
        if(r.type==='attributes'&&r.target.matches(selector)&&!r.target.hasAttribute('data-loading')){schedule();schedule(4500);break}
        if(r.type==='childList'&&Array.from(r.removedNodes).some(n=>n.matches?.('.st-chatu8-image-span'))){schedule();break}
        if(r.type==='childList'&&(r.target.matches?.('.st-chatu8-image-span')&&r.target.children.length===0&&!Array.from(r.removedNodes).some(n=>n.matches?.('.nai-no-scene'))||Array.from(r.addedNodes).some(n=>n.matches?.(selector)||n.querySelector?.(selector)))){schedule();break}
      }
    });
    observer.observe(chat,{subtree:true,childList:true,attributes:true,attributeFilter:['data-loading']});
    const done=data=>{if(data?.success&&!data.isVideo){schedule();schedule(4500)}};
    source?.on?.('generate-image-response',done);
    schedule();
    return ()=>{
      local.abort();
      observer.disconnect();(source?.removeListener||source?.off)?.call(source,'generate-image-response',done);
      for(const t of timers.values())w.clearTimeout(t);
      for(const [img,url] of owned){img.parentElement?.remove();release(img,url)}
    };
  }
  let slotChat,slotSource,stopSlots;

  let closed=false,stopImages;
  const sleep=ms=>new Promise(resolve=>w.setTimeout(resolve,ms));
    // Local journal and account file sync. One counter per browser, preset, chat and Beijing day.
  const trail=(()=>{
    const uid=()=>w.crypto.randomUUID?.()||Array.from(w.crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-');
    const compact=t=>String(t||'').replace(/\s/g,'').toLowerCase();
    const scope=()=>{
      const c=context();
      return {chat:c?.chatId||'',card:String(c?.groupId??c?.characters?.[c.characterId]?.avatar??c?.name2??''),name:c?.name2||'未打开聊天'};
    };
    const here=row=>row.chat===scope().chat&&row.card===scope().card;
    const keyFor=row=>JSON.stringify([row.chat,row.card,row.floor,row.swipe,row.lines]);
    const pending=new Map();
    let dbPromise,tab='scene',all=false,limit=20,version=0;
    function db(){
      if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
        const acc=context()?.accountStorage;
        let id=acc?.getItem('nai.trail.id');
        if(!id&&acc){id=uid();acc.setItem('nai.trail.id',id)}
        const req=w.indexedDB.open('nai-trail-v1-'+(id||'local'),1);
        req.onupgradeneeded=()=>req.result.createObjectStore('rows',{keyPath:'id'}).createIndex('time','time');
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
      }).catch(e=>{dbPromise=null;throw e});
      return dbPromise;
    }
    async function store(fn,write=true,push=write){
      const base=await db();
      return new Promise((resolve,reject)=>{
        const tx=base.transaction('rows',write?'readwrite':'readonly');
        tx.onabort=()=>reject(tx.error);
        const result=fn(tx.objectStore('rows'));
        tx.oncomplete=()=>{resolve(result?.result);if(push)queueSync()};
      });
    }
    const view=()=>doc.querySelector('#nai-lib-panel-v2 [data-view="trail"]');
    function repaint(){if(view()?.style.display===''&&doc.getElementById('nai-lib-panel-v2').style.display!=='none')render()}
    const failed=()=>notify('足迹未能保存，请检查浏览器存储空间');


    let device='',syncTimer,syncing,again=false,status='等待同步';
    const file='nai-trail-v4.json',path='user/files/'+file;
    const publish=t=>{status=t;const b=view()?.querySelector('.nt-sync');if(b)b.textContent=t};
    const allowed=r=>r?.id?.startsWith?.('count:')||r?.id?.startsWith?.('star:prompt:')||r?.lines&&!r.star||r?.deleted;
    const changes=r=>r.deleted||r.time||r.last||0;
    function queueSync(){
      if(closed||!context()?.getRequestHeaders)return;
      clearTimeout(syncTimer);publish('等待同步');syncTimer=setTimeout(sync,650);
    }
    async function remote(){
      const res=await w.fetch('/'+path,{cache:'no-store',signal:nlTimeout(20000)});
      if(res.status===404){
        const v=await postFile('verify',{urls:[path]});
        if(v[path]===false)return [];
      }
      if(!res.ok)throw Error('read');
      const data=await res.json();
      if(data.version!==4||!Array.isArray(data.rows)||!data.rows.every(r=>typeof r?.id==='string'&&allowed(r)))throw Error('format');
      return data.rows;
    }
    async function postFile(api,body){
      const res=await w.fetch('/api/files/'+api,{method:'POST',headers:context().getRequestHeaders(),body:JSON.stringify(body),signal:nlTimeout(30000)});
      if(!res.ok)throw Error('write');
      return res.json();
    }
    function encode(rows){
      const bytes=new TextEncoder().encode(JSON.stringify({version:4,rows}));
      let bin='';
      for(let i=0;i<bytes.length;i+=16384)bin+=String.fromCharCode(...bytes.subarray(i,i+16384));
      return w.btoa(bin);
    }
    function validBackup(r){
      if(!r||typeof r.id!=="string"||r.deleted)return false;
      if(r.id.startsWith("count:"))return Number.isSafeInteger(r.count)&&r.count>0&&Number.isFinite(r.last);
      if(!Number.isFinite(r.time))return false;
      if(isStarId(r.id))return r.star===true&&typeof r.prompt?.positive==="string";
      return !r.star&&r.id!=="local-device"&&!r.id.startsWith("migrated:")&&Array.isArray(r.lines)&&r.lines.every(x=>typeof x==="string");
    }
    async function backupRows(){
      await migrate();
      const rows=(await store(s=>s.getAll(),false)).filter(r=>allowed(r)&&!r.deleted);
      if(!rows.every(validBackup))throw Error("部分足迹格式异常，请检查足迹后重试");
      return rows;
    }
    async function restore(rows,ids){
      await migrate();
      for(const r of rows){
        if(r.presetId&&ids[r.presetId])r.presetId=ids[r.presetId];
        if(r.style?.presetId&&ids[r.style.presetId])r.style.presetId=ids[r.style.presetId];
      }
      await mergeRows(rows,true);
    }
    async function mergeRows(incoming,push){
      let changed=false;
      await store(s=>{
        const q=s.getAll();
        q.onsuccess=()=>{
          const local=new Map(q.result.map(r=>[r.id,r]));
          for(const r of incoming){
            const old=local.get(r.id);
            if(!old||(r.id.startsWith('count:')?r.count>old.count:changes(r)>changes(old)||r.deleted&&changes(r)===changes(old)&&!old.deleted)){
              s.put(r);changed=true;
            }
          }
          if(changed)prune(s);
        };
      },true,push);
      if(changed){await syncStars();repaint()}
    }
    async function exchange(){
      await migrate();
      const incoming=await remote();
      if(closed)return;
      await mergeRows(incoming,false);
      const rows=(await store(s=>s.getAll(),false)).filter(allowed);
      if(closed)return;
      const prior=new Map(incoming.map(r=>[r.id,r]));
      if(rows.length!==incoming.length||rows.some(r=>JSON.stringify(prior.get(r.id))!==JSON.stringify(r))){
        // Re-read before replacing the shared file and re-merge if a peer wrote to it.
        const latest=await remote();
        if(JSON.stringify(latest)!==JSON.stringify(incoming))throw Error('conflict');
        const result=await postFile('upload',{name:file,data:encode(rows)});
        if(!result.path?.endsWith('/'+file))throw Error('save');
        await sleep(350+Math.random()*400);
        const verify=await remote(),byId=new Map(verify.map(r=>[r.id,r]));
        if(rows.some(r=>JSON.stringify(r)!==JSON.stringify(byId.get(r.id))))throw Error('conflict');
      }
    }
    function sync(){
      if(closed||!context()?.getRequestHeaders)return;
      clearTimeout(syncTimer);
      if(syncing){again=true;return syncing}
      publish('同步中…');
      syncing=(async()=>{
        for(let attempt=0;attempt<4;attempt++){
          try{return await exchange()}
          catch(err){
            if(closed||attempt===3||err.message==='format')throw err;
            await sleep((400+Math.random()*600)*2**attempt);
          }
        }
      })().then(()=>publish('已同步 ↻')).catch(()=>publish('同步失败 · 仅本地')).finally(()=>{
        syncing=null;if(again){again=false;queueSync()}
      });
      return syncing;
    }
    function deleteRow(s,row){
      s.put({id:row.id,deleted:Math.max(Date.now(),(row.time||0)+1)});
    }


    const presets=()=>Object.values(_getNaiSettings()?.entries||{}).filter(e=>e?.id&&e.name);
    function identify(name,style){
      const entries=presets();
      const direct=entries.filter(e=>e.name.trim()===name);
      if(direct.length===1)return String(direct[0].id);
      if(!style?.positive||direct.length)return '';
      const matched=entries.filter(e=>e.positive===style.positive&&(e.negative||'')===(style.negative||''));
      return matched.length===1?String(matched[0].id):'';
    }
    // Only live rows have a time index. Skip thumbnail payloads when reading scenes.
    const isStarId=id=>typeof id==='string'&&id.startsWith('star:prompt:');
    function readScenes(s,visit,newestFirst=false){
      const keys=s.index('time').getAllKeys();
      keys.onsuccess=()=>{
        if(newestFirst)keys.result.reverse();
        for(const id of keys.result){
          if(isStarId(id))continue;
          const q=s.get(id);
          q.onsuccess=()=>{if(q.result?.lines&&!q.result.star)visit(q.result)};
        }
      };
      return keys;
    }
    function prune(s){
      const seen=new Set();
      readScenes(s,r=>{
        const k=keyFor(r);
        if(seen.has(k)||seen.size>=100)s.delete(r.id);
        else seen.add(k);
      },true);
    }
    async function save(rows){
      await migrate();
      await store(s=>{for(const {id,card,chat,time,name,floor,stamp,swipe,lines} of rows)s.put({id,card,chat,time,name,floor,stamp,swipe,lines});prune(s)});
      repaint();
    }
    function linkOld(s){
      const q=s.index('time').getAll();
      q.onsuccess=()=>{
        for(const r of q.result)if(r.star&&r.prompt&&r.id!==starKey(r.prompt)){s.delete(r.id);s.put({...r,id:starKey(r.prompt)})}
        const styles=new Map(q.result.filter(r=>r.style?.positive).map(r=>[r.style.artist,r.style]));
        const req=s.openCursor(w.IDBKeyRange.bound('count:','count:\uffff'));
        req.onsuccess=()=>{
          const cur=req.result;if(!cur)return;
          const r=cur.value;
          const presetId=r.presetId||identify(r.artist,styles.get(r.artist));
          if(r.id.startsWith('count:[')){
            cur.delete();s.put({...r,presetId,id:'count:'+device+':'+r.id.slice(6)});
          }else if(presetId&&!r.presetId)cur.update({...r,presetId});
          cur.continue();
        };
        prune(s);
      };
    }

    function scene(root,group){
      const floor=Number(root.closest('.mes').getAttribute('mesid'));
      return {...scope(),floor,stamp:context()?.chat?.[floor]?.send_date,swipe:context()?.chat?.[floor]?.swipe_id??0,lines:group.map(x=>x.text)};
    }

    const day=t=>new Date(t+8*3600000).toISOString().slice(0,10);
    const statKey=r=>'count:'+device+':bj:'+JSON.stringify([r.card,r.chat,r.style.presetId?{preset:r.style.presetId}:r.style.artist,day(r.time)]);
    function increment(s,row){
      const id=statKey(row),q=s.get(id);
      q.onsuccess=()=>{
        const old=q.result;
        s.put({id,zone:'Asia/Shanghai',presetId:row.style.presetId,card:row.card,chat:row.chat,artist:row.style.artist,day:day(row.time),last:Math.max(row.time,old?.last||0),count:(old?.count||0)+1});
      };
    }
    let migrated;
    function migrate(){
      return migrated||=store(s=>{
        const dev=s.get('local-device');
        dev.onsuccess=()=>{device=dev.result?.key||uid();if(!dev.result)s.put({id:'local-device',key:device})};
        const q=s.get('migrated:2');
        q.onsuccess=()=>{
          if(q.result)return linkOld(s);
          const list=s.index('time').getAll();
          list.onsuccess=()=>{
            const counts=new Map();
            for(const r of list.result){
              if(!r.style?.artist||r.star||r.state!=='已生成')continue;
              const id=statKey(r);
              counts.set(id,{id,chat:r.chat,card:r.card,artist:r.style.artist,day:day(r.time),count:(counts.get(id)?.count||0)+1,last:r.time});
            }
            for(const row of counts.values())s.put(row);
            s.put({id:'migrated:2'});linkOld(s);
          };
        };
      }).catch(err=>{migrated=null;throw err});
    }
    let loading;
    async function gallery(link){
      const md5=(w.stChatu8CryptoJS||w.CryptoJS)?.MD5;
      if(!md5||!link)return;
      const hash=md5(link).toString(),server=config().jiuguanStorage?.[hash];
      let local;
      try{
        loading??=new Promise((resolve,reject)=>{
          const req=w.indexedDB.open('chatu8_gallery');
          req.onerror=()=>reject(req.error);req.onupgradeneeded=()=>req.transaction.abort();
          req.onsuccess=()=>{
            const db=req.result;
            try{
              const get=db.transaction('tupianhuancun').objectStore('tupianhuancun').get('tupianshuju');
              get.onerror=()=>reject(get.error);
              get.onsuccess=()=>{try{resolve(JSON.parse(get.result?.shuju||'{}'))}catch{resolve()}};
            }catch{resolve()}finally{db.close()}
          };
        }).finally(()=>{loading=null});
        local=(await loading)?.[hash];
      }catch{}
      const list=[...new Map([...(local?.images||[]),...(server?.images||[])].map(i=>[i.uuid,i])).values()].sort((a,b)=>a.date-b.date);
      return {list,index:(String(config().jiuguanchucun)==='true'?server?.index:local?.index)??server?.index??local?.index??0};
    }
    const promptOf=(gen,base,neg='')=>({positive:gen?.resolvedPrompt||base,negative:gen?.negativePrompt||neg,full:!!gen?.resolvedPrompt});
    async function finish(item,data){
      const {row,snap,link,started}=item;
      row.time=Date.now();
      await migrate();
      const cache=data.genParams||String(config().cache)==='0'?null:await gallery(link).catch(()=>null);
      const file=cache?.list.at(-1),gen=data.genParams||(file?.date>=started?file.genParams:null);
      const artist=gen?.yushe;
      row.style=artist&&artist!==snap?.artist?styleFor(artist):snap;
      if(row.style&&!row.style.presetId)row.style.presetId=identify(row.style.artist,row.style);
      if(row.style&&gen?.vibeGroup)row.style.vibe=gen.vibeGroup;

      if(row.style?.artist)await store(s=>increment(s,row));
      repaint();
    }
    function styleFor(artist){
      const p=config().yushe?.[artist];
      return {artist,positive:p?.fixedPrompt||'',negative:p?.negativePrompt||'',tail:p?.fixedPrompt_end||'',vibe:'',params:{},unknown:!p};
    }
    const stars=new Set(),icons=new Map();
    function starKey(p){
      let a=2166136261,b=5381;
      for(const ch of JSON.stringify([p.positive,p.negative||''])){
        const n=ch.codePointAt(0);a=Math.imul(a^n,16777619);b=Math.imul(b,33)^n;
      }
      return 'star:prompt:'+(a>>>0).toString(16)+'-'+(b>>>0).toString(16);
    }
    function mark(b,on){
      if(b.getAttribute('aria-pressed')===String(on))return;
      b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));
      b.title=on?'取消收藏提示词':'收藏这张图的提示词';b.setAttribute('aria-label',b.title);
    }
    function applyStars(ids){
      stars.clear();for(const id of ids)if(isStarId(id))stars.add(id);
      for(const [b,id] of icons)if(b.isConnected)mark(b,stars.has(id));else icons.delete(b);
    }
    async function syncStars(){
      applyStars(await store(s=>s.index('time').getAllKeys(),false));
    }
    async function toggleStar(row,b){
      if(!row.prompt?.positive)return notify('这张图没有可读取的提示词');
      const id=starKey(row.prompt);
      if(stars.has(id)){
        if(!await nlAsk({title:"取消收藏",message:"从提示词收藏中移除这张图片？",action:"移除",danger:true}))return;
        await store(s=>{const request=s.get(id);request.onsuccess=()=>deleteRow(s,request.result||{id,time:row.time})});
      }else{
        const {chat,card,name,style,thumb,prompt}=row;
        await store(s=>s.put({id,chat,card,name,style,thumb,prompt,star:true,time:Date.now()}));
        notify(prompt.full?'已收藏这张图的提示词':'已收藏图片标签，未取得最终合成词');
      }
      if(b)icons.set(b,id);
      await syncStars();repaint();
    }
    function watchImages(){
      const sel='.st-chatu8-image-container img';
      const seen=new WeakMap(),mounted=new Set();
      function attach(img){
        const box=img.closest('.st-chatu8-image-container'),span=box?.closest('span[data-request-id],.st-chatu8-image-span'),btn=span?.previousElementSibling;
        if(!btn?.matches('button[data-link]')||!img.closest('#chat'))return;
        const src=img.dataset.fullSrc||img.src;
        if(seen.get(img)===src)return;
        seen.set(img,src);
        const prior=box.querySelector('.nt-image-star');
        if(prior){mounted.delete(prior);icons.delete(prior);prior.remove()}
        const b=button(make('button','☆'));b.className='nt-image-star nai-no-scene';
        mark(b,false);
        const link=btn.dataset.link,base=btn.dataset.change||link;
        const row={...scope(),prompt:promptOf(null,base)};
        const cache=gallery(link).then(result=>{
          const gen=result?.list[result.index]?.genParams;
          if(gen?.yushe)row.style={artist:gen.yushe,vibe:gen.vibeGroup};
          row.prompt=promptOf(gen,base);
        }).catch(()=>{}).then(()=>{
          if(!b.isConnected)return;
          const id=starKey(row.prompt);icons.set(b,id);mark(b,stars.has(id));
        });
        if(w.getComputedStyle(box).position==='static')box.classList.add('nt-star-anchor');
        box.append(b);mounted.add(b);
        for(const ev of ['dblclick','pointerdown','touchstart','touchend'])b.addEventListener(ev,e=>e.stopPropagation());
        b.onclick=async e=>{
          e.preventDefault();e.stopPropagation();b.disabled=true;
          try{
            await cache;
            if(!b.isConnected||seen.get(img)!==src)return;
            if(!stars.has(starKey(row.prompt)))row.thumb=await thumbnail(src).catch(()=>null);
            if(!b.isConnected||seen.get(img)!==src)return;
            await toggleStar(row,b);
          }catch{failed()}finally{b.disabled=false}
        };
      }
      const observer=new w.MutationObserver(changes=>{
        let removed=false;
        for(const c of changes){
          if(bar.contains(c.target))continue;
          if(c.type==='attributes'){if(c.target.matches(sel))attach(c.target);continue}
          if(!removed)removed=Array.from(c.removedNodes).some(n=>n.nodeType===1&&n!==bar);
          for(const n of c.addedNodes)if(n.nodeType===1){
            if(n===bar)continue;
            if(n.matches(sel))attach(n);n.querySelectorAll(sel).forEach(attach);
          }
        }
        if(removed)for(const b of mounted)if(!b.isConnected){mounted.delete(b);icons.delete(b)}
      });
      const root=doc.querySelector('#chat')||doc.body;
      observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['src','data-full-src']});
      root.querySelectorAll(sel).forEach(attach);
      migrate().then(syncStars).catch(failed);
      const resume=()=>{if(!doc.hidden)sync()};
      doc.addEventListener('visibilitychange',resume);w.addEventListener('online',resume);
      return ()=>{clearTimeout(syncTimer);doc.removeEventListener("visibilitychange",resume);w.removeEventListener("online",resume);observer.disconnect();for(const b of mounted)b.remove();root.querySelectorAll('.nt-star-anchor').forEach(el=>el.classList.remove('nt-star-anchor'));icons.clear()};
    }

    function submit(root,groups){
      const rows=groups.map(g=>({...scene(root,g),id:uid(),time:Date.now()}));
      save(rows).catch(failed);
    }
    function snapshot(){return styleFor(config().yusheid_novelai||'默认')}
    async function thumbnail(src){
      if(typeof src!=='string' )return;
      if(! /^(blob:|data:image\/(png|jpe?g|bmp|webp|avif|gif);base64,)/i.test(src)){
        const url=new URL(src,doc.baseURI);
        if(url.origin!==w.location.origin||!/^https?:$/.test(url.protocol)||!url.pathname.includes("/user/images/"))return;
        src=url.href;
      }
      const img=new w.Image();img.src=src;await img.decode();
      return nlEncodePreview(img);
    }
    function event(type,data){
      if(!data?.id||data.testMode||data.isVideo)return;
      if(type==='generate-image-request'){
        if((config().mode||'novelai')!=='novelai'||data.activeMode==='video'||/\{(?:修图|视频|ComfyUI局部重绘)\}/.test(data.change||''))return;
        const row=scope(),snap=snapshot();
        if(snap)snap.presetId=identify(snap.artist,snap);
        const entry={row,snap,link:data.prompt,started:Date.now()};
        pending.set(data.id,entry);
        setTimeout(()=>{if(pending.get(data.id)===entry)pending.delete(data.id)},900000);
      }else if(type==='generate-image-response'){
        const item=pending.get(data.id);
        if(!item)return;
        pending.delete(data.id);
        const ok=data.success&&!data.fromCache;
        if(ok)finish(item,data).catch(failed);

      }
    }

    function indexChat(){
      const chat=context()?.chat||[],texts=new Map();
      let byStamp;
      function candidates(stamp){
        if(!byStamp){
          byStamp=new Map();
          chat.forEach((m,i)=>{
            if(!m?.send_date)return;
            if(!byStamp.has(m.send_date))byStamp.set(m.send_date,[]);
            byStamp.get(m.send_date).push(i);
          });
        }
        return byStamp.get(stamp)||[];
      }
      function text(i){
        if(!texts.has(i))texts.set(i,compact(String(chat[i]?.mes||'').replace(/<image>[\s\S]*?<\/image>/gi,'').replace(/<[^>]+>|[*_~\x60]/g,'')));
        return texts.get(i);
      }
      return {chat,candidates,text};
    }
    function resolveFloor(row,index){
      if(!here(row))return -1;
      const lines=row.lines.map(l=>compact(l.replace(/[*_~\x60]/g,'')));
      const {chat,candidates,text}=index;
      const possible=row.stamp?candidates(row.stamp):[row.floor];
      const sameSwipe=i=>chat[i]&&(chat[i].swipe_id??0)===row.swipe;
      let match=-1;
      for(const i of row.stamp?possible:chat.keys()){
        if(!sameSwipe(i)||!lines.every(l=>l&&text(i).includes(l)))continue;
        if(match!==-1)return -1;
        match=i;
      }
      if(match!==-1)return match;
      const floor=possible[0];
      if(possible.length!==1||!sameSwipe(floor))return -1;
      const root=doc.querySelector('#chat .mes[mesid="'+floor+'"] .mes_text');
      const visible=compact(root?.textContent);
      return root&&lines.every(l=>l&&visible.includes(l))?floor:-1;
    }
    function archive(row){
      backScroll=view().scrollTop;focusId=row.id;render();
    }
    function showArchive(wrap,row){
      const actions=add(wrap,'div','','nt-actions');
      action(actions,'‹ 返回',async()=>{focusId='';await render();view().scrollTop=backScroll},'nt-main');
      const card=add(wrap,'article','','nt-card nt-info');
      add(card,'b','段落存档');add(card,'small',[row.name,date(row.time)].join(' · '));
      const text=row.lines.join('\n\n');
      const area=add(card,'textarea');area.value=text;area.readOnly=true;
      area.style.cssText='height:42dvh;font-size:16px;line-height:1.75;resize:none';
      action(actions,'复制全文',async()=>{
        try{await w.navigator.clipboard.writeText(text)}
        catch{area.focus();area.select();if(!doc.execCommand('copy'))return notify('已选中，请长按复制')}
        notify('已复制存档全文');
      });
    }
    async function locate(row){
      const floor=resolveFloor(row,indexChat());
      if(floor<0)return archive(row);
      const ctx=context(),msg=ctx.chat[floor],ticket=version;
      const find=()=>doc.querySelector('#chat .mes[mesid="'+floor+'"] .mes_text');
      try{
        if(!find())await ctx.executeSlashCommandsWithOptions?.('/chat-jump '+floor);
        for(let i=0;i<10&&!find();i++)await sleep(60);
      }catch{return archive(row)}
      if(ticket!==version||!here(row)||context()?.chat?.[floor]!==msg)return;
      const root=find();
      if(!root||(msg.swipe_id??0)!==row.swipe)return archive(row);

      const walk=doc.createTreeWalker(root,4),parts=new Map();
      let node;
      while((node=walk.nextNode())){
        if(!node.data.trim()||node.parentElement.closest('button,script,style,[hidden],.nai-no-scene,#nai-scene-picker,.st-chatu8-image-container'))continue;
        const it=paragraphFromNode(root,node);
        if(it?.text)parts.set(it.node,it);
      }
      const chosen=row.lines.map(line=>{
        const found=[...parts.values()].filter(it=>compact(it.text)===compact(line));
        return found.length===1?found[0]:null;
      });
      if(chosen.includes(null)||new Set(chosen).size!==chosen.length)return archive(row);
      const el=chosen[0].node.nodeType===3?chosen[0].node.parentElement:chosen[0].node;
      doc.getElementById('nai-lib-panel-v2')._nlClosePresetSwitcherPanel();
      el.scrollIntoView({block:'center',behavior:'smooth'});
      el.animate?.([{backgroundColor:tint()+'80'},{backgroundColor:'transparent'}],2200);
    }
    const add=(p,tag,text='',cls='')=>{const el=make(tag,text);el.className=cls;p.append(el);return el};
    function action(p,label,fn,cls=''){
      const b=button(add(p,'button',label,cls));
      b.onclick=()=>Promise.resolve().then(fn).catch(()=>notify('操作未完成，请检查当前聊天与本地存储'));
      return b;
    }
    const date=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});

    let period=0;
    function stats(parent,rows){
      const periods=add(parent,'div','','nt-actions');
      for(const [days,label] of [[0,'累计'],[1,'今天'],[7,'近 7 天'],[30,'近 30 天']]){
        action(periods,label,()=>{period=days;limit=20;render()},days===period?'nt-main':'');
      }
      const map=new Map(),cut=period?day(Date.now()-(period-1)*86400000):'';
      let total=0;
      const names=new Map(),unique=new Map(),current=scope();
      for(const e of presets()){
        const id=String(e.id),name=e.name.trim();
        names.set(id,e.name);
        unique.set(name,unique.has(name)?'':id);
      }
      for(const row of rows){
        const bucket=row.zone||row.count!==1?row.day:day(row.last);
        if(bucket<cut||(!all&&(row.chat!==current.chat||row.card!==current.card)))continue;
        total+=row.count;
        const id=row.presetId||unique.get(row.artist),key=id?'id:'+id:'name:'+row.artist;
        const prev=map.get(key);
        map.set(key,{artist:names.get(id)||row.artist,count:(prev?.count||0)+row.count,last:Math.max(prev?.last||0,row.last)});
      }
      const result=[...map.values()].sort((a,b)=>b.count-a.count||b.last-a.last);
      const head=add(parent,'div','','nt-summary');
      add(head,'b',total.toLocaleString()+' 张');add(head,'span',map.size+' 个画师预设');
      if(!total)add(parent,'div','这个时间范围还没有成功出图的记录。','nt-empty');
      result.slice(0,limit).forEach((r,i)=>{
        const line=add(parent,'div','','nt-rank'),top=add(line,'div','','nt-line');
        add(top,'span',String(i+1).padStart(2,'0'));add(top,'b',r.artist);add(top,'strong',r.count.toLocaleString()+' 张');
        const meter=add(line,'div','','nt-meter');
        add(meter,'div').style.width=(100*r.count/result[0].count)+'%';
        add(line,'small','占 '+(100*r.count/total).toFixed(1)+'%   ·   最近 '+date(r.last));
      });
      if(result.length>limit)action(parent,'显示更多',()=>{limit+=20;render()});
      add(parent,'small','按成功出图累计 · 不含缓存命中和失败请求 · 按北京时间分日','nt-note');
    }
    function promptBox(box,item){
      const p=item.prompt;
      const detail=add(box,'details');
      add(detail,'summary',p.full?'查看生成提示词':'查看图片标签');
      for(const [label,text] of [['正向',p.positive],['负向',p.negative]]){
        if(!text)continue;
        const bar=add(detail,'div','','nt-actions');
        add(bar,'b',label);
        const area=add(detail,'textarea');area.value=text;area.readOnly=true;
        action(bar,'复制'+label,async()=>{
          try{await w.navigator.clipboard.writeText(text)}
          catch{area.focus();area.select();if(!doc.execCommand('copy'))return notify('已选中，请长按复制')}
          notify('已复制'+label+'提示词');
        });
      }
    }
    function remove(parent,items,label){
      action(parent,label,async()=>{
        if(!await nlDelete('仅删除足迹中的 '+items.length+' 条配图记录？聊天原文、图片、提示词收藏和统计都会保留。'))return;
        await store(s=>{for(const row of items)deleteRow(s,row)});repaint();
      },'nt-remove');
    }

    let focusId='',backScroll=0;
    function paintRow(parent,items,index){
      const row=items[0];
      if(row.star){
        const tile=action(parent,'',()=>{backScroll=view().scrollTop;focusId=row.id;render()},'nt-tile');
        tile.setAttribute('aria-label','查看提示词 · '+(row.style?.artist||date(row.time)));
        if(row.thumb){const img=add(tile,'img');img.loading='lazy';img.alt='';img.src=row.thumb}
        else add(tile,'i','','fa-regular fa-image');
        return;
      }
      const card=add(parent,'article','','nt-card nt-brief');
      add(card,'div',row.lines.join(' ').replace(/\s+/g,' '),'nt-lines');
      const toolbar=add(card,'div','','nt-actions');
      if(!here(row))add(toolbar,'small',row.name);
      const found=resolveFloor(row,index)>=0;action(toolbar,found?'回到原文':'查看存档',()=>found?locate(row):archive(row));
      remove(toolbar,items,'删除段落');
    }
    function showDetail(wrap,row){
      const top=add(wrap,'div','','nt-actions');
      action(top,'‹ 返回',async()=>{focusId='';await render();view().scrollTop=backScroll},'nt-main');
      const star=action(top,'★ 取消收藏',()=>toggleStar(row),'nt-gold');
      const card=add(wrap,'article','','nt-card nt-info');
      if(row.thumb){const img=add(card,'img');img.src=row.thumb;img.alt='收藏预览'}
      add(card,'b',row.style?.artist||'图片提示词');
      add(card,'small',[row.name,row.chat,date(row.time),row.style?.vibe&&'Vibe · '+row.style.vibe].filter(Boolean).join(' · '));
      promptBox(card,row);card.querySelector('details').open=true;
      if(!row.prompt.negative)add(card,'small','这张图未记录负向提示词');
    }

    async function render(){
      const panel=view();if(!panel)return;
      const ticket=++version;
      let rows;
      try{
        await migrate();
        if(tab==='artist')rows=await store(s=>s.getAll(w.IDBKeyRange.bound('count:','count:\uffff')),false);
        else if(tab==='scene'){
          rows=[];
          const keys=await store(s=>readScenes(s,row=>rows.push(row)),false);
          if(ticket===version)applyStars(keys);
        }else{
          rows=await store(s=>s.getAll(w.IDBKeyRange.bound('star:prompt:','star:prompt:\uffff')),false);
          rows=rows.filter(r=>r.star&&!r.deleted).sort((a,b)=>a.time-b.time);
          if(ticket===version)applyStars(rows.map(r=>r.id));
        }
      }catch{panel.textContent='无法读取足迹，请检查浏览器是否允许本地存储';return}
      if(ticket!==version)return;
      const scroll=panel.scrollTop;
      panel.replaceChildren();
      const wrap=add(panel,'section','','nt-wrap'),nav=add(wrap,'div','','nt-nav');
      const change=fn=>()=>{fn();limit=20;panel.scrollTop=0;render()};
      for(const [id,label] of [['scene','段落记录'],['artist','画师统计'],['star','提示词收藏']]){
        const b=action(nav,label,change(()=>{focusId='';tab=id;all=id!=='scene'}),id===tab?'nt-current':'');
        b.setAttribute('aria-pressed',String(id===tab));
      }
      if(focusId){
        const chosen=rows.find(r=>r.id===focusId);
        if(chosen){if(chosen.lines&&!chosen.star)showArchive(wrap,chosen);else showDetail(wrap,chosen);panel.scrollTop=0;return}
        focusId='';
      }
      const meta=add(wrap,'div','','nt-meta');add(meta,'small',status,'nt-sync');
      action(meta,all?'全部聊天 ▾':'当前聊天 ▾',change(()=>all=!all));
      if(tab==='artist'){stats(wrap,rows);panel.scrollTop=scroll;return}
      const list=rows.reverse().filter(r=>(all||here(r))&&(tab==='star'?r.star&&r.prompt:!r.star&&r.lines));
      const sets=new Map();
      for(const row of list){
        const key=tab==='scene'?keyFor(row):row.id;
        if(!sets.has(key))sets.set(key,[]);
        sets.get(key).push(row);
      }
      add(meta,'small',sets.size+(tab==='star'?' 条收藏':' 组段落'));
      if(!list.length){
        const empty=add(wrap,'div','','nt-empty');
        add(empty,'i','',tab==='star'?'fa-regular fa-star':'fa-regular fa-images');
        add(empty,'b',tab==='scene'?'还没有段落配图':'收藏喜欢的图片提示词');
        add(empty,'span',tab==='scene'?'选段配图后，可在这里回到原文。':'点击聊天配图右上角的 ☆，即可在这里查看和复制提示词。');
        if(tab==='scene'&&enabled()&&scope().chat)action(empty,'去选段',()=>enter(),'nt-main');
      }
      const index=tab==='scene'?indexChat():[];const grid=tab==='star'?add(wrap,'div','','nt-grid'):wrap;for(const items of [...sets.values()].slice(0,limit))paintRow(grid,items,index);
      if(limit<sets.size)action(wrap,'显示更多',()=>{limit+=20;render()});
      if(tab==='scene')add(wrap,'small','保留最近 100 条段落记录','nt-note');
      panel.scrollTop=scroll;
    }
    return {event,render,repaint,submit,failed,watchImages,sync,backupRows,restore,validBackup};
  })();

const trailStyle=make("style","#nai-scene-picker .tools button[aria-label^=\"收藏\"]{font-size:20px;color:var(--accent);padding:0}\n#nai-lib-panel-v2 .nt-wrap{--ink:#374a54;--dim:#617581;--accent:#2a695d;--soft:#e5f2ec;--paper:#ffffffa8;--edge:#85989638;color:var(--ink);max-width:780px;margin:auto;font:14px/1.65 system-ui;overflow-wrap:anywhere;text-shadow:none}\n#nai-lib-panel-v2.nl-dark .nt-wrap{--ink:#e6edec;--dim:#abbdbd;--accent:#b3e2ce;--soft:#294a40;--paper:#202c3399}\n.nt-wrap :is(.nt-nav,.nt-meta,.nt-actions,.nt-line){display:flex;align-items:center;gap:6px;flex-wrap:wrap}\n.nt-wrap .nt-nav{background:var(--paper);border-radius:14px;padding:4px;border:1px solid var(--edge)}\n.nt-wrap button{border:0;border-radius:10px;padding:6px 10px;background:transparent;color:var(--dim);font:inherit;font-size:13px;min-height:34px;cursor:pointer;text-shadow:none;box-shadow:none;margin:0}\n.nt-wrap .nt-nav button{flex:1;padding:7px 1px;font-weight:600;white-space:nowrap}\n.nt-wrap button:is(:hover,.nt-current,.nt-main){color:var(--accent);background:var(--soft)}\n.nt-wrap .nt-meta{margin:8px 0}\n.nt-wrap small{color:var(--dim);font-size:12px}\n.nt-wrap .nt-meta small,.nt-wrap .nt-line small,.nt-wrap .nt-remove{margin-left:auto}\n.nt-wrap .nt-card{background:var(--paper);border:1px solid var(--edge);padding:15px;margin-bottom:12px;border-radius:16px}\n.nt-wrap .nt-line b{color:var(--accent)}\n.nt-wrap .nt-copy{border-left:3px solid #96bcaf;padding:1px 12px;margin:13px 0}\n.nt-wrap summary{cursor:pointer;color:var(--dim);font-size:13px}\n.nt-wrap .nt-copy summary{color:var(--ink);font-size:14px;line-height:1.8}\n.nt-wrap details div{white-space:pre-wrap;max-height:30vh;overflow:auto;margin:6px 0}\n.nt-wrap .nt-copy[open] summary{font-size:0}\n.nt-wrap .nt-copy[open] summary:after{content:'收起原文 ▴';font-size:12px;color:var(--dim)}\n.nt-wrap .nt-strip{display:flex;gap:12px;overflow:auto;padding-top:10px;border-top:1px solid var(--edge);margin-top:9px;scroll-snap-type:x proximity}\n.nt-wrap .nt-strip .nt-piece{flex:0 0 min(220px,85%);scroll-snap-align:start}\n.nt-wrap .nt-strip .nt-wide{flex-basis:min(440px,100%)}\n.nt-wrap img{display:block;width:100%;height:205px;object-fit:contain;background:#84989c11;border-radius:9px;cursor:zoom-in;margin-bottom:7px}\n.nt-wrap .nt-wide img{height:auto;cursor:zoom-out}\n.nt-wrap .nt-piece b{font-size:13px}\n.nt-wrap .nt-strip .nt-piece:only-child{flex-basis:100%}\n.nt-wrap .nt-strip .nt-piece:only-child:not(.nt-wide) img{width:min(38%,172px);height:145px;float:left;margin:0 16px 0 0}\n.nt-wrap .nt-strip .nt-piece:only-child:not(.nt-wide) b{display:block;padding:9px 0}\n.nt-wrap .nt-strip .nt-piece:only-child:not(.nt-wide) details{overflow:hidden}\n.nt-wrap .nt-card>details:not(.nt-copy){margin:8px 0}\n.nt-wrap .nt-empty{display:flex;align-items:center;flex-direction:column;text-align:center;margin:20px auto;padding:44px 14px;color:var(--dim);gap:12px}\n.nt-wrap .nt-empty i{font-size:24px;color:var(--accent);background:var(--soft);padding:17px;border-radius:20px}\n.nt-wrap .nt-empty b{font-size:17px;color:var(--ink)}\n.nt-wrap .nt-note{display:block;text-align:center;margin:18px 0}\n\n#nai-scene-picker .tools>div button:first-child{font-size:13px!important;color:var(--accent);white-space:nowrap}\n#nai-scene-picker .tools>div button:last-child{background:none;border:0}\n@media(max-width:600px){\n#nai-lib-panel-v2 [data-view=\"trail\"]{padding:10px}\n.nt-wrap .nt-card{padding:11px}\n.nt-wrap .nt-actions{gap:2px}\n.nt-wrap button{padding:6px 8px;min-height:37px}\n.nt-wrap .nt-strip .nt-piece:only-child:not(.nt-wide) img{margin-right:9px;height:125px}\n.nt-wrap .nt-strip .nt-piece{flex-basis:70%}\n.nt-wrap .nt-strip .nt-wide{flex-basis:100%}\n.nt-wrap .nt-copy{margin:10px 0;padding-left:9px}\n}");trailStyle.textContent+=".nt-star-anchor,.nt-wrap .nt-piece{position:relative}\n.nt-wrap .nt-summary{display:flex;align-items:baseline;gap:14px;padding:16px 10px;color:var(--dim)}\n.nt-summary b{font-size:26px;color:var(--accent)}\n.nt-wrap .nt-rank{padding:13px 12px;border-top:1px solid var(--edge)}\n.nt-rank .nt-line span{font-size:12px;opacity:.6}\n.nt-rank strong{margin-left:auto;color:var(--accent)}\n.nt-meter{height:7px;border-radius:6px;background:var(--edge);margin:9px 0}\n.nt-meter>div{border-radius:inherit;height:100%;min-width:3px;background:#8bbcac}\n.nt-rank:nth-child(3n) .nt-meter>div{background:#94b8d6}\n.nt-rank:nth-child(3n+1) .nt-meter>div{background:#dfacc0}\n.nt-wrap .nt-piece details{padding-right:32px}\n.nt-wrap textarea{width:100%;height:108px;font-size:14px;background:var(--paper);color:var(--ink);border:1px solid var(--edge);border-radius:8px;padding:8px}\n.nt-wrap .nt-piece:has(details[open]) img{float:none!important}\n.nt-wrap .nt-piece .nt-image-star,#chat .st-chatu8-image-container button.nt-image-star{display:grid!important;place-items:center;position:absolute!important;top:6px;right:6px;z-index:4;width:36px;height:36px;min-height:36px;padding:0!important;border:none!important;border-radius:50%;background:#24313a9c!important;color:#ffe192!important;font:24px/1 system-ui;box-shadow:0 1px 5px #10263320;cursor:pointer;touch-action:manipulation;pointer-events:auto!important}\n.nt-wrap .nt-piece .nt-image-star[aria-pressed=true],#chat .st-chatu8-image-container button.nt-image-star[aria-pressed=true]{color:#ffcb38!important;background:#473918bf!important}\n.nt-wrap .nt-piece>b{padding-right:42px!important}\n.nt-wrap .nt-actions .nt-remove{color:#b16b75}\n.nt-wrap .nt-piece{min-height:48px}\n";trailStyle.textContent+=".nt-wrap .nt-brief{padding:9px 12px 5px;margin-bottom:7px}\n.nt-brief .nt-lines{font-size:13px;line-height:1.56;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}\n.nt-wrap .nt-brief button{font-size:12px;min-height:32px;padding:4px 0}\n.nt-wrap .nt-brief .nt-actions{gap:12px}\n.nt-wrap .nt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(30%,132px),1fr));gap:5px}\n.nt-wrap button.nt-tile{padding:0;aspect-ratio:3/4;width:100%;overflow:hidden;background:var(--soft);border-radius:9px;display:grid;place-items:center}\n.nt-wrap .nt-tile img{width:100%;height:100%;min-height:0;object-fit:cover;margin:0}\n.nt-wrap .nt-tile i{font-size:24px}\n.nt-wrap .nt-info{margin-top:10px}\n.nt-wrap .nt-info img{height:auto;max-height:40dvh;object-fit:contain;margin:0 auto 10px;cursor:auto}\n.nt-wrap .nt-info small{display:block;margin:6px 0}\n.nt-wrap .nt-gold{color:#ad7910;margin-left:auto}\n.nl-dark .nt-wrap .nt-gold{color:#ffcf61}\n";trailStyle.textContent+='.nt-wrap .nt-meta .nt-sync{font-size:11px;color:var(--accent);padding:3px 5px;order:2}.nt-wrap .nt-meta small{margin-left:auto}.nt-wrap .nt-meta{gap:2px}';doc.head.append(trailStyle);


  function openTrail(){trail.render();trail.sync()}
  function initTrail(){
    if(closed)return;
    const ctx=context();
    if(ctx?.eventSource?.on && ctx.eventTypes?.CHAT_CHANGED && ctx.eventSource!==chatEvents){
      if(chatEvent)(chatEvents?.removeListener||chatEvents?.off)?.call(chatEvents,chatEvent,onChat);
      chatEvents=ctx.eventSource;chatEvent=ctx.eventTypes.CHAT_CHANGED;
      chatEvents.on(chatEvent,onChat);onChat();
    }
    const chat=doc.getElementById('chat'), source=ctx?.eventSource;
    if(slotChat!==chat || slotSource!==source || !available()){
      stopSlots?.();stopSlots=null;
      slotChat=chat;slotSource=source;
    }
    if(!stopSlots&&chat&&available())stopSlots=watchImageSlots(chat,source);
    if(!stopImages&&doc.getElementById('chat')&&context()?.accountStorage)stopImages=trail.watchImages();
    if(typeof w.__naiTrailMobileV1==='function')w.__naiTrailMobileV1();
  }
  initTrail();
  w[key]=cleanup;
  function cleanup(){
    if(w[key]!==cleanup)return;
    if(chatEvent)(chatEvents?.removeListener||chatEvents?.off)?.call(chatEvents,chatEvent,onChat);
    closed=true;stopSlots?.();stopImages?.();trailStyle.remove();controller.abort();dismiss();skin.remove();
    observer.disconnect();doc.removeEventListener('click',click,true);doc.removeEventListener('touchstart',begin,true);doc.removeEventListener('touchend',end,true);css.remove();cancel();delete w[key];
  }
  window.addEventListener('pagehide',ev=>{if(!ev.persisted)cleanup()});
  return {bindBall,renderOptions,openTrail,trail,initTrail};
})();

    setTimeout(ce, 500), setTimeout(nlRefreshFloatingBall, 800), setTimeout(nlRefreshFloatingBall, 2200);
    setInterval(()=>{if(s.hidden)return;ce();nlInstallPerGenerationRandomizer();nlScenes.initTrail()}, 2e3), setTimeout(nlInstallPerGenerationRandomizer, 600);
    /* 启动时执行旧数据迁移 */
    setTimeout(function() { nlEnsureMigration()?.catch(function(e) { console.log("[NAI] 迁移旧数据失败:", e); }); }, 1000);
    /* 首次无参数组时自动建「默认」组 */
    setTimeout(function() { try { nlEnsureDefaultParamGroup(); } catch (e) {} }, 3000);
    setTimeout(()=>{if(!_naiSettingsReady) nlEnsureMigration()?.catch(console.warn); else if(!nlRecovery && W()) _syncVibeImageMirror().catch(console.warn)},1800);
}();
