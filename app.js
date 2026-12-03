(function () {
  "use strict";

  var state = {
    manifest: null,
    filter: "all",
    detectedArch: "win-x64",
    isWindows: true
  };

  function showToast(message) {
    var toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(function () {
      toast.classList.remove("show");
    }, 2200);
  }

  function detectClientEnvironment() {
    var ua = navigator.userAgent || "";
    var isWin = /Windows/i.test(ua);
    var is64 = /Win64|WOW64|x86_64|x64|AMD64/i.test(ua);

    state.isWindows = isWin;
    state.detectedArch = is64 ? "win-x64" : "win-x86";

    if (navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === "function") {
      return navigator.userAgentData.getHighEntropyValues(["platform", "architecture", "bitness"]).then(function (info) {
        if (info.platform) {
          state.isWindows = /Windows/i.test(info.platform);
        }
        if (info.bitness === "64") {
          state.detectedArch = "win-x64";
        } else if (info.bitness === "32") {
          state.detectedArch = "win-x86";
        }
      }).catch(function () {});
    }
    return Promise.resolve();
  }

  function formatDate(iso) {
    if (!iso) return "-";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function formatSize(item) {
    if (typeof item.sizeMB === "number" && item.sizeMB > 0) {
      return item.sizeMB.toFixed(2) + " MB";
    }
    if (typeof item.sizeBytes === "number" && item.sizeBytes > 0) {
      return (item.sizeBytes / (1024 * 1024)).toFixed(2) + " MB";
    }
    return "待发布";
  }

  function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(function () {
        showToast("已复制 SHA256 校验值");
      }).catch(function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
      showToast("已复制 SHA256 校验值");
    } catch (e) {
      showToast("复制失败，请手动选中复制");
    }
    document.body.removeChild(area);
  }

  function pickRecommendedDownload(downloads) {
    if (!downloads || !downloads.length) return null;
    var exactExe = downloads.find(function (d) {
      return d.arch === state.detectedArch && d.format === "exe";
    });
    if (exactExe) return exactExe;
    var marked = downloads.find(function (d) { return d.recommended; });
    return marked || downloads[0];
  }

  function renderHeader(manifest) {
    var titleEl = document.getElementById("app-title");
    var versionEl = document.getElementById("version-badge");
    var pubEl = document.getElementById("published-at");
    var envEl = document.getElementById("detected-env");
    var notesEl = document.getElementById("release-notes");
    var footerRepoEl = document.getElementById("footer-repo");

    if (manifest.appName) {
      titleEl.textContent = "✚ " + manifest.appName;
      document.title = manifest.appName + " v" + manifest.version + " - 官方下载";
    }
    versionEl.textContent = "v" + manifest.version + (manifest.prerelease ? " (预发布)" : "");
    pubEl.textContent = formatDate(manifest.publishedAt);
    envEl.textContent = state.isWindows
      ? ("已识别系统：" + (state.detectedArch === "win-x64" ? "Windows 64位 (x64)" : "Windows 32位 (x86)"))
      : "当前非 Windows 系统，以下提供 Windows 安装包";

    notesEl.textContent = manifest.releaseNotes || "暂无更新说明。";

    var checksumsLink = document.getElementById("checksums-link");
    if (manifest.checksumsUrl) {
      checksumsLink.href = manifest.checksumsUrl;
      checksumsLink.classList.remove("hidden");
    }

    var allReleasesLink = document.getElementById("all-releases-link");
    if (manifest.releasesIndexUrl) {
      allReleasesLink.href = manifest.releasesIndexUrl;
      allReleasesLink.classList.remove("hidden");
    }

    var releasePageLink = document.getElementById("release-page-link");
    if (manifest.releaseUrl) {
      releasePageLink.href = manifest.releaseUrl;
      releasePageLink.classList.remove("hidden");
    }

    if (manifest.repository) {
      footerRepoEl.textContent = "仓库：" + manifest.repository;
    }

    var rec = pickRecommendedDownload(manifest.downloads);
    var primaryBtn = document.getElementById("primary-download-btn");
    var primaryTitle = document.getElementById("primary-btn-title");
    var primaryMeta = document.getElementById("primary-btn-meta");
    if (rec && rec.url && rec.url !== "#") {
      primaryBtn.href = rec.url;
      primaryBtn.setAttribute("download", rec.fileName || "");
      primaryTitle.textContent = "立即下载 v" + manifest.version + "（推荐）";
      primaryMeta.textContent = rec.archLabel + " · " + rec.formatLabel + " · " + formatSize(rec);
    } else {
      primaryBtn.href = "#downloads";
      primaryTitle.textContent = "等待首次 GitHub Actions 发版";
      primaryMeta.textContent = "推送 v1.0.0 标签后自动生成全部下载直链";
    }
  }

  function renderCards() {
    var grid = document.getElementById("download-grid");
    var manifest = state.manifest;
    if (!manifest || !Array.isArray(manifest.downloads) || !manifest.downloads.length) {
      grid.innerHTML = '<div class="loading-box">暂未找到可下载产物。请先通过 GitHub Actions 发布版本（推送 v1.0.0 Tag）。</div>';
      return;
    }

    var recommended = pickRecommendedDownload(manifest.downloads);
    var list = manifest.downloads.filter(function (item) {
      if (state.filter === "all") return true;
      return item.arch === state.filter || item.format === state.filter;
    });

    grid.innerHTML = "";
    list.forEach(function (item) {
      var isRec = recommended && recommended.id === item.id;
      var card = document.createElement("article");
      card.className = "dl-card" + (isRec ? " recommended" : "");

      var head = document.createElement("div");
      head.className = "dl-card-head";

      var titleWrap = document.createElement("div");
      var h3 = document.createElement("h3");
      h3.className = "dl-title";
      h3.textContent = item.archLabel;
      var sub = document.createElement("p");
      sub.className = "dl-subtitle";
      sub.textContent = item.formatLabel;
      titleWrap.appendChild(h3);
      titleWrap.appendChild(sub);

      var badge = document.createElement("span");
      badge.className = "pill " + (isRec ? "pill-rec" : "pill-fmt");
      badge.textContent = isRec ? "当前系统推荐" : (item.format === "exe" ? "安装版" : "绿色免安装");

      head.appendChild(titleWrap);
      head.appendChild(badge);
      card.appendChild(head);

      var meta = document.createElement("div");
      meta.className = "dl-meta";
      meta.textContent = "架构：" + item.arch + "  |  大小：" + formatSize(item);
      card.appendChild(meta);

      var fname = document.createElement("div");
      fname.className = "dl-filename";
      fname.textContent = item.fileName;
      card.appendChild(fname);

      var actions = document.createElement("div");
      actions.className = "dl-actions";

      var dlBtn = document.createElement("a");
      dlBtn.className = "btn btn-download";
      dlBtn.textContent = item.format === "exe" ? "下载安装程序 (.exe)" : "下载绿色版 (.zip)";
      if (item.url && item.url !== "#") {
        dlBtn.href = item.url;
        dlBtn.setAttribute("download", item.fileName || "");
      } else {
        dlBtn.href = "javascript:void(0)";
        dlBtn.style.opacity = "0.6";
        dlBtn.addEventListener("click", function () {
          showToast("请先推送 Git Tag（如 v1.0.0）触发 GitHub Actions 发布");
        });
      }
      actions.appendChild(dlBtn);

      if (item.mirrorUrl) {
        var mirrorBtn = document.createElement("a");
        mirrorBtn.className = "btn btn-outline";
        mirrorBtn.href = item.mirrorUrl;
        mirrorBtn.textContent = "GitHub 备用链接";
        mirrorBtn.target = "_blank";
        mirrorBtn.rel = "noopener";
        actions.appendChild(mirrorBtn);
      }
      card.appendChild(actions);

      if (item.sha256) {
        var shaRow = document.createElement("div");
        shaRow.className = "sha-row";

        var shaSpan = document.createElement("span");
        shaSpan.className = "sha-value";
        shaSpan.title = item.sha256;
        shaSpan.textContent = "SHA256: " + item.sha256;

        var copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "btn btn-ghost";
        copyBtn.textContent = "复制校验值";
        copyBtn.addEventListener("click", function () {
          copyText(item.sha256);
        });

        shaRow.appendChild(shaSpan);
        shaRow.appendChild(copyBtn);
        card.appendChild(shaRow);
      }

      grid.appendChild(card);
    });
  }

  function bindTabs() {
    var tabs = document.querySelectorAll(".filter-tabs .tab");
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        tabs.forEach(function (t) { t.classList.remove("active"); });
        tab.classList.add("active");
        state.filter = tab.getAttribute("data-filter") || "all";
        renderCards();
      });
    });
  }

  function init() {
    bindTabs();
    Promise.all([
      detectClientEnvironment(),
      fetch("./latest.json", { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
    ]).then(function (results) {
      state.manifest = results[1];
      renderHeader(state.manifest);
      renderCards();
    }).catch(function (err) {
      var grid = document.getElementById("download-grid");
      grid.innerHTML = '<div class="loading-box">加载最新版本清单失败（' + err.message + '）。请通过 HTTP 静态服务器或 GitHub Pages 访问本页面。</div>';
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
