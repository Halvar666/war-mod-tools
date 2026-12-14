
// WMT 2.0.2 — AMO self-distribution preparation; moderation behavior preserved.
// Focus: functional parity + reliability (serialized network operations).

(() => {
  'use strict';

  /****************************
   * Linkchecker idle helpers *
   ****************************/
  const LC_QUIET_MS = 12000;      // how long without relevant requests counts as "idle"
  const LC_POLL_MS  = 4000;       // poll interval (does not block UI)
  const LC_TIMEOUT_MS = 6 * 60 * 1000; // safety: never wait longer than 6 minutes

  let WMT_cleaningStarted = false;
  let WMT_deadTextareaDirty = false;

  async function WMT_getLinkcheckerIdle() {
    try {
      if (typeof browser === 'undefined' || !browser.runtime || !browser.runtime.sendMessage) return true;
      const r = await browser.runtime.sendMessage({ cmd: 'wmt_get_lc_idle', quietMs: LC_QUIET_MS });
      return !!(r && r.idle);
    } catch (_) {
      // If background is missing / permission denied, fall back to "idle" so we don't block.
      return true;
    }
  }

  function WMT_runWhenLinkcheckerIdle(cb) {
    const start = Date.now();
    const tick = async () => {
      const idle = await WMT_getLinkcheckerIdle();
      if (idle) { try { cb(); } catch (_) {} return; }
      if (Date.now() - start >= LC_TIMEOUT_MS) { try { cb(); } catch (_) {} return; }
      setTimeout(tick, LC_POLL_MS);
    };
    setTimeout(tick, 0);
  }


  /**********************
   * Tiny storage layer *
   **********************/
  // IMPORTANT: keep prefix STABLE across builds so user settings persist.
  // Do NOT include version numbers here.
  const LS_PREFIX = 'wmt__';
  const storage = {
    get(key, defVal) {
      try {
        const v = window.localStorage.getItem(LS_PREFIX + key);
        if (v === null || v === undefined) return defVal;
        return JSON.parse(v);
      } catch (e) {
        return defVal;
      }
    },
    set(key, val) {
      try {
        window.localStorage.setItem(LS_PREFIX + key, JSON.stringify(val));
      } catch (e) {
        // ignore
      }
    }
  };

  /******************************
   * Split candidate detection  *
   * (ported from previous beta)*
   ******************************/

  // Hosts used only for screenshots/images. These must NOT block split candidate selection.
  function isImageHostUrl(url) {
    try {
      const u = String(url || '').trim().toLowerCase();
      if (!u) return false;
      // common image-only hosts used on warforum posts
      const hosts = [
        'pixhost.', 'imagebam.', 'imgbox.', 'imgbb.', 'postimg.', 'imagevenue.',
        'picload.', 'imgur.com', 'prnt.sc'
      ];
      for (const h of hosts) if (u.includes(h)) return true;
      return false;
    } catch (_) { return false; }
  }

  // Detect "already cleaned" posts even after reload (no URLs left).
  function hasRemovedDeadLinksMarker(text) {
    try {
      const t = String(text || '').toLowerCase();
      if (!t) return false;
      // tolerant (works even if cp1250/utf-8 diacritics get messy)
      const r1 = /(nefunk|mrtv).*(odkaz|link).*(odstran|smaz)/i;
      const r2 = /(\*{2,}\s*)?(smaz|smaza|odstran).*(\*{2,})?/i;
      const r3 = /(nefunk|mrtv).*(odstran|smaz)/i;
      return r1.test(t) || r2.test(t) || r3.test(t);
    } catch (_) { return false; }
  }

  let __wmt_split_done = false;
  function WMT_markSplitDone(){ __wmt_split_done = true; }
  function WMT_isSplitDone(){ return __wmt_split_done; }

  // Minimal safe status output (reuses existing progressLabel if present)
  function WMT_safeStatus(msg){
    try{
      if (typeof progressLabel !== 'undefined' && progressLabel) {
        progressLabel.textContent = msg;
      }
    }catch(_){ }
  }

  // Split toolbar progress (ported from RC8; no new buttons, just a status label)
  let splitProgressTop = null;
  let splitProgressBottom = null;
  function WMT_setSplitProgress(checked, total) {
    try {
      const msg = `WMT: vybrano ${checked} / ${total}`;
      if (splitProgressTop) splitProgressTop.textContent = msg;
      if (splitProgressBottom) splitProgressBottom.textContent = msg;
    } catch (_) {}
  }

  // DOM-first candidate proposing for MODCP split.
  // Candidate = (adead_link OR "cleaned" marker) AND no alive/unava/prem/processing non-image link.
  function proposeSplitCandidatesFromDOM() {
    try {
      // LC-signal: if Linkchecker markers are absent, we cannot propose reliably.
      // This is not a WMT error; Linkchecker may not have started or may have crashed.
      try {
        if (!window.__WMT_LC_SIGNAL_ONCE__) {
          const lcCount = document.querySelectorAll('.adead_link, .alive_link, .unava_link, .processing_link').length;
          if (lcCount === 0) {
            window.__WMT_LC_SIGNAL_ONCE__ = true;
            console.log('WMT: Linkchecker neběží.');
          }
        }
      } catch (_) {}

      const cbs = document.querySelectorAll("input[name='post_id_list[]']");
      if (!cbs || !cbs.length) return { checked: 0, total: 0, deadPosts: 0, alivePosts: 0 };

      let checked = 0;
      let deadPosts = 0;
      let alivePosts = 0;

      for (let i = 0; i < cbs.length; i++) {
        const cb = cbs[i];
        const cont = cb.closest('tr') || cb.closest('table') || cb.parentElement;
        if (!cont) continue;

        const aliveEls = cont.querySelectorAll(
          'a.alive_link, span.alive_link, ' +
          'a.unava_link, span.unava_link, ' +
          'a.prem_link, span.prem_link, ' +
          'a.processing_link, span.processing_link'
        );

        let hasAliveNonImage = false;
        for (let j = 0; j < aliveEls.length; j++) {
          const elA = aliveEls[j];
          const hrefA = elA.getAttribute ? (elA.getAttribute('href') || '') : '';
          const tA = (elA.textContent || '').trim();
          const uA = hrefA || tA;
          if (!uA) continue;
          if (isImageHostUrl(uA)) continue;
          hasAliveNonImage = true;
          break;
        }
        if (hasAliveNonImage) alivePosts++;

        const deadEls = cont.querySelectorAll('a.adead_link, span.adead_link');
        let hasDeadNonImage = false;
        for (let k = 0; k < deadEls.length; k++) {
          const elD = deadEls[k];
          const hrefD = elD.getAttribute ? (elD.getAttribute('href') || '') : '';
          const tD = (elD.textContent || '').trim();
          const uD = hrefD || tD;
          if (!uD) continue;
          if (isImageHostUrl(uD)) continue;
          hasDeadNonImage = true;
          break;
        }

        const hasMarker = hasRemovedDeadLinksMarker(cont.textContent || '');

        if (!hasAliveNonImage && (hasDeadNonImage || hasMarker)) {
          deadPosts++;
          cb.checked = true;
          checked++;
        }
      }

      return { checked, total: cbs.length, deadPosts, alivePosts };
    } catch (e) {
      return { checked: 0, total: 0, deadPosts: 0, alivePosts: 0, error: String(e) };
    }
  }

  function waitForPostsLoadedThen(doneCb) {
    try {
      if ((WF.firstPost == null) || (WF.firstPost.status == null)) { setTimeout(() => waitForPostsLoadedThen(doneCb), 200); return; }
      for (let i = 0; i < WF.posts.length; i++) {
        if (WF.posts[i].status == null) { setTimeout(() => waitForPostsLoadedThen(doneCb), 200); return; }
      }
      if (typeof doneCb === 'function') doneCb();
    } catch (_) {
      setTimeout(() => waitForPostsLoadedThen(doneCb), 200);
    }
  }

  function autoProposeSplitCandidates() {
    try {
      const splitCandidatesEnabled = storage.get('split_candidates_enabled', false);
      if (!splitCandidatesEnabled) return;

      // Run only after Linkchecker becomes idle (based on share-host network activity), with safety timeout.
      WMT_runWhenLinkcheckerIdle(() => {
        waitForPostsLoadedThen(() => {
        if (WMT_isSplitDone()) return;

        const cbs = document.querySelectorAll("input[name='post_id_list[]']");
        const total = cbs ? cbs.length : 0;
        if (!total) { WMT_setSplitProgress(0, 0); WMT_markSplitDone(); return; }

        let idx = 0;
        let checked = 0;

        // Chunked DOM scan so the progress label can update smoothly.
        const step = () => {
          const end = Math.min(idx + 25, total);
          for (; idx < end; idx++) {
            const cb = cbs[idx];
            const cont = cb.closest('tr') || cb.closest('table') || cb.parentElement;
            if (!cont) continue;

            const aliveEls = cont.querySelectorAll(
              'a.alive_link, span.alive_link, ' +
              'a.unava_link, span.unava_link, ' +
              'a.prem_link, span.prem_link, ' +
              'a.processing_link, span.processing_link'
            );

            let hasAliveNonImage = false;
            for (let j = 0; j < aliveEls.length; j++) {
              const elA = aliveEls[j];
              const hrefA = elA.getAttribute ? (elA.getAttribute('href') || '') : '';
              const tA = (elA.textContent || '').trim();
              const uA = hrefA || tA;
              if (!uA) continue;
              if (isImageHostUrl(uA)) continue;
              hasAliveNonImage = true;
              break;
            }

            const deadEls = cont.querySelectorAll('a.adead_link, span.adead_link');
            let hasDeadNonImage = false;
            for (let k = 0; k < deadEls.length; k++) {
              const elD = deadEls[k];
              const hrefD = elD.getAttribute ? (elD.getAttribute('href') || '') : '';
              const tD = (elD.textContent || '').trim();
              const uD = hrefD || tD;
              if (!uD) continue;
              if (isImageHostUrl(uD)) continue;
              hasDeadNonImage = true;
              break;
            }

            const hasMarker = hasRemovedDeadLinksMarker(cont.textContent || '');

            if (!hasAliveNonImage && (hasDeadNonImage || hasMarker)) {
              cb.checked = true;
              checked++;
            }
          }

          WMT_setSplitProgress(checked, total);

          if (idx < total) {
            setTimeout(step, 0);
          } else {
            WMT_markSplitDone();
          }
        };

        // Initialize label immediately
        WMT_setSplitProgress(0, total);
        setTimeout(step, 0);
      });
      });
    } catch (_) {}
  }

  // One-time migration from older experimental prefixes.
  // We copy any known keys from legacy prefixes into the stable LS_PREFIX.
  (function migrateLegacySettings() {
    try {
      const legacyPrefixes = [
        'wmt_rebuild_010__',
        'wmt_rebuild_011__',
        'wmt_rebuild_0101__',
        'wmt_rebuild__'
      ];
      const keysWeCare = new Set([
        'REPLACEMENT_STRING',
        'COMPACT_REPLACE',
        'TEXTAREA_HEIGHT',
        'warmt_split_note',
        'warmt_split_post',
        'warmt_clean_note',
        'warmt_clean_post',
        'warmt_move_post',
        'warmt_split_note_enabled',
        'warmt_split_post_enabled',
        'warmt_clean_note_enabled',
        'warmt_clean_post_enabled',
        'warmt_move_post_enabled',
        'split_candidates_enabled',
        'warmt_refresh_enabled'
      ]);

      // If stable keys already exist, do nothing.
      let stableHasAny = false;
      for (const k of keysWeCare) {
        if (window.localStorage.getItem(LS_PREFIX + k) != null) { stableHasAny = true; break; }
      }
      if (stableHasAny) return;

      // Find first legacy prefix that has at least one key and migrate.
      for (const p of legacyPrefixes) {
        let found = false;
        for (const k of keysWeCare) {
          const v = window.localStorage.getItem(p + k);
          if (v != null) {
            window.localStorage.setItem(LS_PREFIX + k, v);
            found = true;
          }
        }
        if (found) break;
      }
    } catch (e) {
      // ignore
    }
  })();

  // Extension version for UI titles
  const EXT_VERSION = (() => {
    try {
      if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.getManifest) {
        return browser.runtime.getManifest().version;
      }
    } catch (e) {}
    return '0.1.x';
  })();

  const log = (...args) => {
    // keep quiet in production; uncomment if needed
    // console.log('[WMT]', ...args);
  };

  /*****************
   * Request queue *
   *****************/
  class RequestQueue {
    constructor(concurrency = 1) {
      this.concurrency = Math.max(1, concurrency);
      this.running = 0;
      this.queue = [];
    }
    enqueue(task) {
      return new Promise((resolve, reject) => {
        this.queue.push({ task, resolve, reject });
        this._dequeue();
      });
    }
    _dequeue() {
      while (this.running < this.concurrency && this.queue.length > 0) {
        const { task, resolve, reject } = this.queue.shift();
        this.running++;
        Promise.resolve()
          .then(task)
          .then((res) => resolve(res))
          .catch((err) => reject(err))
          .finally(() => {
            this.running--;
            this._dequeue();
          });
      }
    }
  }

  const netQ = new RequestQueue(1); // IMPORTANT: serialize network mutations to avoid 200+ regressions.

  /**********************
   * Defaults from 1.1.7 *
   **********************/
  storage.set("warmt_split_note", storage.get("warmt_split_note", "[size=9]// #NICK# Téma rozděleno » [url=#URL#]ZDE[/url] (#DATUM#)[/size]"));
  storage.set("warmt_split_post", storage.get("warmt_split_post", "Téma rozděleno » [url=#URL#]ZDE[/url]."));
  storage.set("warmt_clean_note", storage.get("warmt_clean_note", "[size=9]// #NICK# Téma pročištěno (#DATUM#)[/size]"));
  storage.set("warmt_clean_post", storage.get("warmt_clean_post", "Téma pročištěno."));
  storage.set("warmt_move_post", storage.get("warmt_move_post", "Přesunuto » #DEST_NAME#."));

  const REQUEST_TIMEOUT = 1000;
  const UNIQUE_STRING = "5f2cE3BaQ414PEL7KaVa";

  let REPLACEMENT_STRING = storage.get("REPLACEMENT_STRING", "\\ #NICK# *** SMAZÁNO *** #DATUM#");
  let REPLACEMENT_STRING_SAFE = toRegexSafe(REPLACEMENT_STRING);
  let COMPACT_REPLACE = storage.get("COMPACT_REPLACE", false);

  let unfinishedCounter = 0;
  let submitBtn = null;

  /********
   * Mode *
   ********/
  const Modes = {
    UNDEFINED: 0,
    VIEWTOPIC: 1,
    SEARCH: 2,
    MODCP_SPLIT: 3,
    MODCP_MOVE: 4
  };

  const WF = {
    topnav: null,
    user: {},
    url: document.location.href,
    splittedUrl: "",
    destName: "",
    mode: Modes.UNDEFINED,
    topicId: 0,
    forumId: 0,
    archiveId: 0,
    firstPost: null,
    posts: [],
    sid: "",

    setMode() {
      if (this.url.match(/viewtopic/)) { this.mode = Modes.VIEWTOPIC; return; }
      if (this.url.match(/modcp.+?mode=split/)) { this.mode = Modes.MODCP_SPLIT; return; }
      if (this.url.match(/modcp.+?mode=move/)) { this.mode = Modes.MODCP_MOVE; return; }
      if (this.url.match(/search_author|search_id/)) { this.mode = Modes.SEARCH; return; }
      this.mode = Modes.UNDEFINED;
    },

    init() {
      this.setMode();

      // Session id
      const sidElm = document.querySelector('input[name="sid"]');
      this.sid = sidElm ? sidElm.value : "";

      // user nick (best-effort)
      this.user.nick = detectNick() || "MOD";

      // topic id (best-effort)
      try {
        if (this.mode === Modes.VIEWTOPIC) {
          const cat = document.getElementsByClassName("cat")[0];
          if (cat && cat.children && cat.children[0] && cat.children[0].action) {
            const m = cat.children[0].action.match(/t=(\d+)/);
            if (m) this.topicId = m[1];
          }
        } else if (this.mode === Modes.MODCP_SPLIT || this.mode === Modes.MODCP_MOVE) {
          const m = this.url.match(/modcp\.php\?(?:|.+&)*t=(\d+)/);
          if (m) this.topicId = m[1];
          const fElm = document.querySelector('input[name="f"], select[name="f"], input[name="f"]');
          const fNameElm = document.getElementsByName("f")[0];
          this.forumId = fNameElm ? fNameElm.value : 0;
          this.assignArchive();
        }
      } catch (e) {
        log('WF.init partial fail', e);
      }

      // split mode: load first post async like 1.1.7
      if (this.mode === Modes.MODCP_SPLIT && this.topicId) {
        // Load first post id from topic start=0
        fetch(`${location.origin}/viewtopic.php?t=${this.topicId}&start=0`, { credentials: 'include' })
          .then(r => r.arrayBuffer())
          .then(buf => decodeCp1250(buf))
          .then(res => {
            const m = res.match(/postdetails"><a href="viewtopic\.php\?p=(\d+)/);
            if (m) {
              const firstPostId = m[1];
              WF.firstPost = WF.loadPost(firstPostId);
            }
          })
          .catch(() => {});
      }
    },

    loadPosts() {
      switch (this.mode) {
        case Modes.VIEWTOPIC: {
          const names = document.getElementsByClassName("name");
          if (names.length > 0) {
            this.firstPost = this.loadPost(names[0].children[0].id);
            for (let i = 1; i < names.length; i++) {
              this.posts.push(this.loadPost(names[i].children[0].id));
            }
          }
          break;
        }
        case Modes.SEARCH: {
          const details = Array.prototype.filter.call(
            document.getElementsByClassName("postdetails"),
            (elm) => elm.nodeName === 'A'
          );
          if (details.length > 0) {
            const postId0 = details[0].parentNode.nextSibling.nextSibling.children[0].href.match(/p=(\d+)/)[1];
            this.firstPost = this.loadPost(postId0);
            for (let i = 1; i < details.length; i++) {
              const postId = details[i].parentNode.nextSibling.nextSibling.children[0].href.match(/p=(\d+)/)[1];
              this.posts.push(this.loadPost(postId));
            }
          }
          break;
        }
        case Modes.MODCP_SPLIT: {
          const cbList = document.getElementsByName("post_id_list[]");
          for (let i = 0; i < cbList.length; i++) {
            this.posts.push(this.loadPost(cbList[i].value));
          }
          break;
        }
        case Modes.MODCP_MOVE: {
          const fNameElm = document.getElementsByName("f")[0];
          this.forumId = fNameElm ? fNameElm.value : 0;
          this.assignArchive();
          break;
        }
        default:
          break;
      }
    },

    deletePost(postId) {
      unfinishedCounter++;
      return netQ.enqueue(async () => {
        try {
          await fetch(`${location.origin}/posting.php?mode=delete&p=${postId}`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `mode=delete&confirm=Ano&p=${postId}`
          });
        } finally {
          unfinishedCounter--;
        }
      });
    },

    split() {
      const subjectElm = document.getElementsByName("subject")[0];
      const destElm = document.getElementsByName("new_forum_id")[0];
      const subject = normalizeSplitSubject(subjectElm ? subjectElm.value : "");
      const destId = destElm ? destElm.value : "";
      const posts = this.selectedPosts();
      unfinishedCounter++;
      this.splittedUrl = `${location.origin}/viewtopic.php?p=${posts[0]}`;
      return netQ.enqueue(async () => {
        try {
          const data =
            `subject=${formEncodeCp1250KeepSlash(subject)}` +
            `&new_forum_id=${destId}` +
            `&post_id_list%5B%5D=${posts.join("&post_id_list%5B%5D=")}` +
            `&sid=${this.sid}` +
            `&f=${this.forumId}` +
            `&t=${this.topicId}` +
            `&mode=split&split_type_all=Rozd%EClit+vybran%E9+p%F8%EDsp%ECvky`;
          await fetch(`${location.origin}/modcp.php`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: data
          });
        } finally {
          unfinishedCounter--;
        }
      });
    },

    move(destId) {
      unfinishedCounter++;
      return netQ.enqueue(async () => {
        try {
          const data =
            `new_forum=${destId}` +
            `&sid=${this.sid}` +
            `&f=${this.forumId}` +
            `&t=${this.topicId}` +
            `&mode=move&confirm=Ano`;
          await fetch(`${location.origin}/modcp.php`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: data
          });
        } finally {
          unfinishedCounter--;
        }
      });
    },

    appendNote(note) {
      if (this.firstPost == null) return;
      this.firstPost.bbCode += "\n" + replaceMacros(note);
      this.editPost(this.firstPost);
    },

    loadPost(postId) {
      const postData = { id: postId, status: null };
      fetch(`${location.origin}/posting.php?mode=editpost&p=${postId}`, { credentials: 'include' })
        .then(async (r) => {
          postData.status = String(r.status);
          if (r.status === 404) return null;
          const res = decodeCp1250(await r.arrayBuffer());
          try {
            const bb = res.match(/onkeyup="storeCaret\(this\);">((?:\r\n|\n|.)*)<\/textarea>/);
            const subj = res.match(/name="subject" size="\d+" maxlength="\d+" style="width:\d+px" tabindex="2" class="post" value="(.*?)" \/>/);
            postData.bbCode = bb ? bb[1] : "";
            postData.subject = subj ? subj[1] : "";

            // decode minimal entities like original
            postData.bbCode = decodePhpBB(postData.bbCode);
            postData.subject = decodePhpBB(postData.subject);

            postData.disableBBCode = !!res.match(/name="disable_bbcode" checked="checked"/);
            postData.disableSmilies = !!res.match(/name="disable_smilies" checked="checked"/);
            postData.attachSig = !!res.match(/name="attach_sig" checked="checked"/);
            postData.notify = !!res.match(/name="notify" checked="checked"/);
          } catch (err) {
            postData.status = "404";
          }
          return null;
        })
        .catch(() => { postData.status = "404"; });
      return postData;
    },

    editPost(post) {
      if (post.status !== "200") return;
      const encodedbbCode = formEncodeCp1250(post.bbCode);
      const encodedSubject = formEncodeCp1250(post.subject);

      let settings = "";
      if (post.disableBBCode) settings += 'disable_bbcode=ON&';
      if (post.disableSmilies) settings += 'disable_smilies=ON&';
      if (post.attachSig) settings += 'attach_sig=ON&';
      if (post.notify) settings += 'notify=ON&';

      unfinishedCounter++;
      return netQ.enqueue(async () => {
        try {
          const data =
            `subject=${encodedSubject}` +
            `&addbbcode20=%23&addbbcode22=12&helpbox=Typ%3A+Styl+m%F9%9Eete+aplikovat+rychleji+na+ozna%E8en%E9m+textu` +
            `&message=${encodedbbCode}` +
            `&topictype=0&${settings}` +
            `mode=editpost&p=${post.id}&post=Odeslat`;
          await fetch(`${location.origin}/posting.php`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: data
          });
        } finally {
          unfinishedCounter--;
        }
      });
    },

    addPost(msg) {
      const encoded = formEncodeCp1250(replaceMacros(msg));
      unfinishedCounter++;
      return netQ.enqueue(async () => {
        try {
          const data =
            `input=${encoded}&message=${encoded}` +
            `&quick_quote=&attach_sig=on&mode=reply&notify=0&post=Odeslat` +
            `&sid=${this.sid}&t=${this.topicId}`;
          const r = await fetch(`${location.origin}/posting.php`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: data
          });
          const txt = decodeCp1250(await r.arrayBuffer());
          if (txt.match(/SpamControl/) != null) {
            // retry with non-breaking space like 1.1.7
            await new Promise(res => setTimeout(res, 350));
            return WF.addPost(msg + " ");
          }
          return null;
        } finally {
          unfinishedCounter--;
        }
      });
    },

    selectedPosts() {
      if (this.mode !== Modes.MODCP_SPLIT) return [];
      const cbSnapshot = document.evaluate("//input[@type='checkbox' and contains(@name,'post_id_list')]", document, null, XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE, null);
      const arr = [];
      for (let i = 0; i < cbSnapshot.snapshotLength; i++) {
        const it = cbSnapshot.snapshotItem(i);
        if (it && it.checked === true) arr.push(it.value);
      }
      return arr;
    },

    assignArchive() {
      const archive = {
        Software: 246, Games: 247, Music: 248, Movie: 249, Mobile: 242, XXX: 250, Other: 251
      };
      switch (parseInt(this.forumId, 10)) {
        case 113: case 105: case 106: case 107: case 108: case 321: case 109: case 110: case 111: case 229: case 320: case 230: case 349: case 350: case 112:
          this.archiveId = archive.XXX; break;
        case 67: case 237: case 41: case 66: case 238: case 239: case 240: case 337: case 317: case 241: case 49: case 79: case 78: case 80: case 210: case 211: case 212: case 231: case 163: case 288: case 289: case 290: case 331: case 332: case 333: case 330: case 319:
          this.archiveId = archive.Mobile; break;
        case 347: case 148: case 149: case 150: case 151: case 152: case 153: case 198: case 154: case 232: case 155: case 262: case 156: case 345: case 353: case 354: case 356: case 204: case 205: case 272: case 25: case 192: case 226: case 227: case 26:
          this.archiveId = archive.Games; break;
        case 352: case 135: case 168: case 136: case 137: case 138: case 139: case 140: case 141: case 190: case 175: case 181: case 314: case 191: case 351: case 199: case 233: case 193: case 340: case 343: case 142: case 326: case 322: case 323: case 324: case 325: case 327: case 338: case 341:
          this.archiveId = archive.Movie; break;
        case 119: case 122: case 132: case 120: case 123: case 265: case 124: case 182: case 133: case 146: case 125: case 145: case 143: case 348: case 172: case 134: case 147: case 167: case 126: case 127: case 128: case 195: case 259: case 129: case 292: case 294: case 295: case 299: case 300: case 301: case 302: case 306: case 303: case 298: case 304: case 308: case 305:
          this.archiveId = archive.Music; break;
        case 2: case 54: case 28: case 101: case 176: case 177: case 178: case 179: case 180: case 34: case 293: case 209: case 16:
          this.archiveId = archive.Software; break;
        default:
          this.archiveId = archive.Other;
      }
    }
  };

  /*****************
   * UI + behavior *
   *****************/
  WF.init();

  // Split toolbar injection (baseline 1.1.7)
  if (WF.mode === Modes.MODCP_SPLIT) {
    WF.loadPosts();
    injectSplitToolbar();
    // Auto-select split candidates based on Linkchecker DOM classes + "already cleaned" markers.
    // (No green custom button needed; this is baseline UI behavior.)
    autoProposeSplitCandidates();
  }

  if (WF.mode === Modes.MODCP_MOVE) {
    try {
      const sbDest = document.getElementsByName("new_forum")[0];
      if (sbDest) sbDest.value = WF.archiveId;
      const btnConfirm = document.createElement('input');
      btnConfirm.type = 'button';
      btnConfirm.value = 'Ano';
      btnConfirm.name = 'warmt_confirm';
      btnConfirm.className = 'mainoption';
      btnConfirm.addEventListener("click", move, false);

      const oldConfirm = document.getElementsByName("confirm")[0];
      if (oldConfirm && oldConfirm.parentNode) oldConfirm.parentNode.replaceChild(btnConfirm, oldConfirm);
    } catch (_) {}
  }

  // Insert navbar links (baseline 1.1.7)
  try {
    const navTd = document.evaluate("//td[@class='nav']", document, null, XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE, null).snapshotItem(0);
    if (navTd) {
      const warmtLink = document.createElement('a');
      warmtLink.innerHTML = "W.A.R. MOD TOOLS";
      warmtLink.href = "#";
      warmtLink.addEventListener("click", showGUI, false);

      const warmtSettings = document.createElement('a');
      warmtSettings.innerHTML = "NASTAVENÍ";
      warmtSettings.href = "#";
      warmtSettings.addEventListener("click", showSettings, false);

      navTd.appendChild(document.createElement("br"));
      navTd.appendChild(warmtLink);
      navTd.appendChild(document.createTextNode(' » '));
      navTd.appendChild(warmtSettings);
    }
  } catch (_) {}

  /***********************
   * Split toolbar helpers
   ***********************/
  function injectSplitToolbar() {
    try {
      const nlFormularek = document.createElement("td");
      nlFormularek.className = "cat";
      nlFormularek.colSpan = "3";
      nlFormularek.align = "center";

      const btnDelete = document.createElement("input");
      btnDelete.type = "button";
      btnDelete.style.backgroundColor = "red";
      btnDelete.name = "warmt_del_selected";
      btnDelete.className = "catbutton";
      btnDelete.value = "SMAZAT";
      btnDelete.addEventListener("click", deleteSelected, false);

      const btnSplit = document.createElement("input");
      btnSplit.type = "button";
      btnSplit.style.backgroundColor = "blue";
      btnSplit.name = "warmt_split_selected";
      btnSplit.className = "catbutton";
      btnSplit.value = "ROZDĚLIT";
      btnSplit.addEventListener("click", splitSelected, false);

      const btnDeleteFrom = document.createElement("input");
      btnDeleteFrom.type = "button";
      btnDeleteFrom.style.backgroundColor = "red";
      btnDeleteFrom.name = "warmt_del_from";
      btnDeleteFrom.className = "catbutton";
      btnDeleteFrom.value = "SMAZAT";
      btnDeleteFrom.addEventListener("click", deleteFrom, false);

      const btnSplitFrom = document.createElement("input");
      btnSplitFrom.type = "button";
      btnSplitFrom.style.backgroundColor = "blue";
      btnSplitFrom.name = "warmt_split_from";
      btnSplitFrom.className = "catbutton";
      btnSplitFrom.value = "ROZDĚLIT";
      btnSplitFrom.addEventListener("click", splitFrom, false);

      const btnSelectAll = document.createElement("input");
      btnSelectAll.type = "button";
      btnSelectAll.className = "catbutton";
      btnSelectAll.value = "VŠE";
      btnSelectAll.onclick = function () {
        const elm = document.getElementsByTagName('input');
        for (let i = 0; i < elm.length; i++) if (elm[i].type === 'checkbox') elm[i].checked = 1;
      };

      const btnSelectInvert = document.createElement("input");
      btnSelectInvert.type = "button";
      btnSelectInvert.className = "catbutton";
      btnSelectInvert.value = "INVERTOVAT";
      btnSelectInvert.onclick = function () {
        const elm = document.getElementsByTagName('input');
        for (let i = 0; i < elm.length; i++) if (elm[i].type === 'checkbox') elm[i].checked = !elm[i].checked;
      };

      nlFormularek.appendChild(document.createTextNode("Vybrané: "));
      nlFormularek.appendChild(btnSplit);
      nlFormularek.appendChild(document.createTextNode(" "));
      nlFormularek.appendChild(btnDelete);
      nlFormularek.appendChild(document.createTextNode(" | "));

      nlFormularek.appendChild(document.createTextNode("Od vybraného: "));
      nlFormularek.appendChild(btnSplitFrom);
      nlFormularek.appendChild(document.createTextNode(" "));
      nlFormularek.appendChild(btnDeleteFrom);
      nlFormularek.appendChild(document.createTextNode(" | "));

      nlFormularek.appendChild(document.createTextNode("Označit: "));
      nlFormularek.appendChild(btnSelectAll);
      nlFormularek.appendChild(document.createTextNode(" "));
      nlFormularek.appendChild(btnSelectInvert);

      // Progress label (no extra UI controls)
      const splitProgressSpan = document.createElement('span');
      splitProgressSpan.className = 'wmt_split_progress';
      splitProgressSpan.dataset.pos = 'top';
      splitProgressSpan.style.color = 'Lime';
      splitProgressSpan.style.fontWeight = 'bold';
      splitProgressSpan.style.marginLeft = '12px';
      splitProgressSpan.textContent = 'WMT: vybrano 0 / 0';
      nlFormularek.appendChild(document.createTextNode(' | '));
      nlFormularek.appendChild(splitProgressSpan);

      const nlFormularekBottom = nlFormularek.cloneNode(true);
      const bottomCatButtons = nlFormularekBottom.getElementsByClassName("catbutton");
      if (bottomCatButtons[0]) bottomCatButtons[0].addEventListener("click", splitSelected, false);
      if (bottomCatButtons[1]) bottomCatButtons[1].addEventListener("click", deleteSelected, false);
      if (bottomCatButtons[2]) bottomCatButtons[2].addEventListener("click", splitFrom, false);
      if (bottomCatButtons[3]) bottomCatButtons[3].addEventListener("click", deleteFrom, false);
      if (bottomCatButtons[4]) bottomCatButtons[4].onclick = btnSelectAll.onclick;
      if (bottomCatButtons[5]) bottomCatButtons[5].onclick = btnSelectInvert.onclick;

      // Wire progress spans (top + bottom)
      try {
        splitProgressTop = nlFormularek.querySelector('span.wmt_split_progress');
        splitProgressBottom = nlFormularekBottom.querySelector('span.wmt_split_progress');
        if (splitProgressBottom) splitProgressBottom.dataset.pos = 'bottom';
      } catch (_) {}

      const tdCats = document.getElementsByClassName("cat");
      if (tdCats.length >= 2) {
        tdCats[0].parentNode.replaceChild(nlFormularek, tdCats[0]);
        tdCats[1].parentNode.replaceChild(nlFormularekBottom, tdCats[1]);
      } else {
        // fallback: try to find first two td.cat inside the form table
        const cats = Array.from(document.querySelectorAll("td.cat"));
        if (cats.length >= 2) {
          cats[0].parentNode.replaceChild(nlFormularek, cats[0]);
          cats[1].parentNode.replaceChild(nlFormularekBottom, cats[1]);
        }
      }

      // reset checkbox selection
      const cbSnapshot = document.evaluate("//input[@type='checkbox' and contains(@name,'post_id_list')]", document, null, XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE, null);
      for (let i = 0; i < cbSnapshot.snapshotLength; i++) cbSnapshot.snapshotItem(i).checked = false;

      // Fill select box (archive)
      const sbDest = document.getElementsByName("new_forum_id")[0];
      if (sbDest) sbDest.value = WF.archiveId;

      // Fill subject from first post label
      try {
        const postDetailsSnapshot = document.evaluate("//td[@class='postdetails']", document, null, XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE, null);
        const tbSubject = document.getElementsByName("subject")[0];
        if (tbSubject && postDetailsSnapshot.snapshotItem(0)) {
          const m = postDetailsSnapshot.snapshotItem(0).innerHTML.match(/P.edm.t: (.+)/);
          if (m) tbSubject.value = normalizeSplitSubject(m[1]);
        }
      } catch (_) {}

      // Linkify minipost icons (best-effort)
      try {
        const minipostSnapshot = document.evaluate("//img[contains(@src,'icon_minipost')]", document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        if (minipostSnapshot.snapshotLength > 0) {
          const iconElm0 = minipostSnapshot.snapshotItem(0);
          const aElm0 = document.createElement('a');
          aElm0.href = `${location.origin}/viewtopic.php?t=${WF.topicId}`;
          iconElm0.parentNode.insertBefore(aElm0, iconElm0);
          aElm0.appendChild(iconElm0);

          for (let postIdx = 1; postIdx < minipostSnapshot.snapshotLength; postIdx++) {
            const iconElm = minipostSnapshot.snapshotItem(postIdx);
            const aElm = document.createElement('a');
            const post = WF.posts[postIdx - 1];
            if (post) aElm.href = `${location.origin}/viewtopic.php?p=${post.id}#${post.id}`;
            iconElm.parentNode.insertBefore(aElm, iconElm);
            aElm.appendChild(iconElm);
          }
        }
      } catch (_) {}

    } catch (e) {
      log('injectSplitToolbar failed', e);
    }
  }

  function move() {
    const sbDest = document.getElementsByName("new_forum")[0];
    if (!sbDest) return;
    WF.destName = sbDest.options[sbDest.selectedIndex].text;
    WF.move(sbDest.value);
    if (storage.get('warmt_move_post_enabled', 0)) {
      WF.addPost(replaceMacros(storage.get('warmt_move_post', '')));
    }
    reloadWhenFinished(1);
  }

  /***********************
   * Replace GUI (baseline)
   ***********************/
  let linksToReplace = "";
  let linksToReplaceSafe = "";
  let linksAliveSafe = "";
  let formElm = null;
  let formSettings = null;
  let textareaElm = null;
  let progressLabel = null;
  let cbElm1 = null;
  let textElm = null;

  function showGUI() {
    if (formElm != null) { formElm.style.visibility = 'visible'; return; }
    if (WF.mode !== Modes.MODCP_SPLIT) WF.loadPosts();

    formElm = document.createElement("form");
    formElm.style.position = 'fixed';
    formElm.style.top = formElm.style.left = '0px';
    formElm.style.backgroundColor = '#383838';
    formElm.style.padding = '3px';
    formElm.style.border = "1px solid #09f";
    formElm.style.boxShadow = "0px 0px 3px 3px #ccc";
    formElm.style.marginLeft = '20%';
    formElm.style.width = '60%';
    formElm.name = 'warmt_form';
    document.body.appendChild(formElm);

    const spanTitle = document.createElement("span");
    spanTitle.textContent = `WMT 2.0 BETA ${EXT_VERSION} (base 1.1.7)`;
    spanTitle.style.fontWeight = 'bold';
    spanTitle.style.fontSize = 'smaller';
    formElm.appendChild(spanTitle);

    const HideBtn = document.createElement("input");
    HideBtn.type = "button";
    HideBtn.value = "X";
    HideBtn.style.fontWeight = 'bold';
    HideBtn.style.color = "red";
    HideBtn.style.backgroundColor = "transparent";
    HideBtn.style.border = "none";
    HideBtn.style.position = "absolute";
    HideBtn.style.right = "0px";
    HideBtn.addEventListener("click", hideForm, true);
    formElm.appendChild(HideBtn);

    formElm.appendChild(document.createElement("br"));

    cbElm1 = document.createElement("input");
    cbElm1.type = "checkbox";
    cbElm1.style.borderStyle = "solid";
    cbElm1.style.borderWidth = "1px";
    cbElm1.checked = COMPACT_REPLACE;
    cbElm1.addEventListener("change", updateCbElm1, false);
    formElm.appendChild(cbElm1);
    formElm.appendChild(document.createTextNode("Slučovat nahrazené | "));

    textElm = document.createElement("input");
    textElm.type = "text";
    textElm.style.color = "black";
    textElm.style.borderStyle = "solid";
    textElm.style.borderWidth = "1px";
    textElm.value = storage.get("REPLACEMENT_STRING", "\\ #NICK# *** SMAZÁNO *** #DATUM#");
    textElm.addEventListener("keyup", updateTextElm, false);
    formElm.appendChild(document.createTextNode("Čím nahradit "));
    formElm.appendChild(textElm);

    textareaElm = document.createElement("textarea");
    textareaElm.style.width = '100%';
    textareaElm.style.height = storage.get('TEXTAREA_HEIGHT', '50px');
    textareaElm.style.resize = 'vertical';
    textareaElm.style.maxHeight = '400px';
    textareaElm.style.borderStyle = 'solid';
    textareaElm.style.borderWidth = '1px';
    textareaElm.className = 'code';
    textareaElm.value = grabDeadLinks();

    // If Linkchecker is still working, we may be missing some dead links.
    // Refresh the textarea ONCE when Linkchecker becomes idle, but only if user hasn't edited and cleaning hasn't started.
    WMT_deadTextareaDirty = false;
    textareaElm.addEventListener('input', () => { WMT_deadTextareaDirty = true; }, { passive: true });
    WMT_runWhenLinkcheckerIdle(() => {
      try {
        if (WMT_cleaningStarted || WMT_deadTextareaDirty) return;
        textareaElm.value = grabDeadLinks();
      } catch (_) {}
    });
    textareaElm.addEventListener("mouseup", setTextareaSize, false);
    formElm.appendChild(document.createElement("br"));
    formElm.appendChild(textareaElm);

    submitBtn = document.createElement("input");
    submitBtn.type = "button";
    submitBtn.className = 'catbutton';
    submitBtn.value = "NAHRADIT";
    submitBtn.addEventListener("click", startCleaning, false);

    progressLabel = document.createElement("span");
    progressLabel.style.color = 'Lime';
    progressLabel.style.fontWeight = 'bold';
    formElm.appendChild(progressLabel);

    REPLACEMENT_STRING = replaceMacros(textElm.value);
    REPLACEMENT_STRING_SAFE = toRegexSafe(REPLACEMENT_STRING);

    progressLabel.innerHTML = 'Vyčkejte, probíhá načítání dat příspěvků.';
    waitForPostsLoaded();
  }

  function showSettings() {
    if (formSettings != null) { formSettings.style.visibility = 'visible'; return; }

    formSettings = document.createElement("form");
    formSettings.style.position = 'fixed';
    formSettings.style.top = formSettings.style.left = '0px';
    formSettings.style.backgroundColor = '#383838';
    formSettings.style.padding = '3px';
    formSettings.style.border = "1px solid #09f";
    formSettings.style.boxShadow = "0px 0px 3px 3px #ccc";
    formSettings.style.marginLeft = '20%';
    formSettings.style.width = '60%';
    formSettings.name = "warmt_form";
    document.body.appendChild(formSettings);

    formSettings.innerHTML =
      `<span style='font-weight: bold; font-size: smaller;'>WMT 2.0 BETA</span>\
      <input style='font-weight: bold; color: red; background-color: transparent; border: medium none; position: absolute; right: 0px;' value='X' type='button' name='settings_hide'><br>\
      <br>\
      <table border='1' class='forumline' width='100%'>\
        <span style='font-size: smaller'>V textových polích lze použít výrazy<br>\
        <b>#URL#</b> - URL adresa nového tématu po rozdělení<br>\
        <b>#DEST_NAME#</b> - Název cílového fóra po přesunu tématu<br>\
        <b>#NICK#</b> - přezdívka uživatele<br>\
        <b>#DATUM#</b> - aktuální datum</span><br><br>\
        <tbody>\
        <tr><th>Operace</th><th>Vložit poznámku</th><th>Přidat nový příspěvek</th></tr>\
        <tr>\
          <td class='row1' align='center'>Rozdělení</td>\
          <td class='row1'>\
            <input type='checkbox' name='warmt_split_note_enabled'>\
            <input type='textbox' name='warmt_split_note' class='code' style='width: 80%'>\
          </td>\
          <td class='row1'>\
            <input type='checkbox' name='warmt_split_post_enabled'>\
            <input type='textbox' name='warmt_split_post' class='code' style='width: 80%'>\
          </td>\
        </tr>\
        <tr>\
          <td class='row1' align='center'>Nahrazení</td>\
          <td class='row1'>\
            <input type='checkbox' name='warmt_clean_note_enabled'>\
            <input type='textbox' name='warmt_clean_note' class='code' style='width: 80%'>\
          </td>\
          <td class='row1'>\
            <input type='checkbox' name='warmt_clean_post_enabled'>\
            <input type='textbox' name='warmt_clean_post' class='code' style='width: 80%'>\
          </td>\
        </tr>\
        <tr>\
          <td class='row1' align='center'>Přesun</td>\
          <td class='row1'></td>\
          <td class='row1'>\
            <input type='checkbox' name='warmt_move_post_enabled'>\
            <input type='textbox' name='warmt_move_post' class='code' style='width: 80%'>\
          </td>\
        </tr>\
        </tbody>\
      </table>\
      <br>\
      <input type='checkbox' name='split_candidates_enabled'> Navrhovat příspěvky pro rozdělení\
      <br>\
      <input type='checkbox' name='warmt_refresh_enabled'> Obnovit stránku po nahrazení příspěvků`;

    if (formSettings.firstElementChild) formSettings.firstElementChild.textContent = `WMT 2.0 BETA ${EXT_VERSION} - Nastavení`;

    document.getElementsByName("settings_hide")[0].addEventListener("click", hideForm, false);

    const inputElms = formSettings.getElementsByTagName("input");
    for (let i = 0; i < inputElms.length; i++) {
      if (inputElms[i].type === 'checkbox') inputElms[i].checked = storage.get(inputElms[i].name, 0);
      if (inputElms[i].type === 'text') inputElms[i].value = storage.get(inputElms[i].name, "");
      inputElms[i].addEventListener("change", saveValue, false);
    }
  }

  function saveValue(e) {
    const t = e.currentTarget;
    if (!t || !t.name) return;
    if (t.type === 'text') storage.set(t.name, t.value);
    if (t.type === 'checkbox') storage.set(t.name, t.checked);
  }

  function hideForm(e) {
    e.currentTarget.parentNode.style.visibility = 'hidden';
  }

  function waitForPostsLoaded() {
    if ((WF.firstPost == null) || (WF.firstPost.status == null)) { setTimeout(waitForPostsLoaded, 200); return; }
    for (let i = 0; i < WF.posts.length; i++) {
      if (WF.posts[i].status == null) { setTimeout(waitForPostsLoaded, 200); return; }
    }
    progressLabel.innerHTML = '';
    formElm.insertBefore(submitBtn, progressLabel);
  }

  function updateCbElm1() {
    storage.set("COMPACT_REPLACE", cbElm1.checked);
    COMPACT_REPLACE = cbElm1.checked;
  }

  function updateTextElm() {
    storage.set("REPLACEMENT_STRING", textElm.value);
    REPLACEMENT_STRING = replaceMacros(textElm.value);
    REPLACEMENT_STRING_SAFE = toRegexSafe(REPLACEMENT_STRING);
  }

  function setTextareaSize() {
    storage.set("TEXTAREA_HEIGHT", textareaElm.style.height);
  }

  function startCleaning() {
    WMT_cleaningStarted = true;
    if (!textareaElm.value) return;

    linksToReplace = parseLinks(textareaElm.value, 1);
    linksToReplaceSafe = toRegexSafe(textareaElm.value).replace(/\n/g, "|").replace(/\|$/, "");
    linksAliveSafe = toRegexSafe(grabNonDeadLinks()).replace(/\n/g, "|").replace(/\|$/, "");

    textareaElm.disabled = true;

    processPost(WF.firstPost);
    const splitCandidatesEnabled = storage.get("split_candidates_enabled", false);

    for (let i = 0; i < WF.posts.length; i++) {
      if ((WF.mode === Modes.MODCP_SPLIT) && splitCandidatesEnabled && isSplitCandidate(WF.posts[i])) {
        const cb = document.evaluate(`//input[@type='checkbox' and @value=${WF.posts[i].id}]`, document, null, XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE, null).snapshotItem(0);
        if (cb) cb.checked = true;
      }
      processPost(WF.posts[i]);
    }

    updateProgress();
    if (formElm.contains(submitBtn)) formElm.removeChild(submitBtn);
    textareaElm.disabled = false;

    function isSplitCandidate(post) {
      return (post.bbCode.match(linksToReplaceSafe) != null) && (post.bbCode.match(linksAliveSafe) == null);
    }

    function decodeBasicEntities(s) {
      return s
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ');
    }

    function expandLinkVariants(url) {
      // Phase 2: tolerate small textual differences between Linkchecker DOM strings and stored BBCode.
      // Keep this SAFE: we still only replace things that Linkchecker marked as dead.
      const out = new Set();

      const u0 = url;
      const u1 = decodeBasicEntities(u0);
      const u2 = u1.replace(/\r/g, '').trim();
      const u3 = u2.replace(/\s+/g, ' ');
      const u4 = u3.replace(/\/$/, '');

      const core = [u0, u1, u2, u3, u4].filter(Boolean);

      for (const u of core) {
        out.add(u);
        out.add(' ' + u);
        // Some posts contain prefixes inside [code], e.g. "LINK:https://..."
        out.add('LINK:' + u);
        out.add('LINK: ' + u);
      }

      // If the DOM provided the URL but the BBCode includes a "LINK:" prefix *without* space, keep both.
      // Also strip an existing leading "LINK:" if Linkchecker included it (rare).
      for (const u of Array.from(out)) {
        if (u.toUpperCase().startsWith('LINK:')) {
          out.add(u.replace(/^LINK:\s*/i, ''));
        }
      }

      // Prefer longer matches first to avoid partial substitutions.
      return Array.from(out).sort((a, b) => b.length - a.length);
    }

    function parseLinks(text, linksOnly) {
      const arr = text.split('\n');
      const variants = [];
      const seen = new Set();

      for (let i = 0; i < arr.length; i++) {
        if (!arr[i]) continue;
        const line = arr[i].replace(/\s*$/, '');

        // Accept URLs with or without trailing slash.
        if (linksOnly && (line.match(/https?:\/\/\S+/) == null)) {
          log('Zahozen nebezpečný výraz:', line);
          continue;
        }

        const ex = expandLinkVariants(line);
        for (const v of ex) {
          if (!v) continue;
          if (seen.has(v)) continue;
          seen.add(v);
          variants.push(v);
        }
      }

      return variants;
    }
  }

  function processPost(post) {
    if (!post || !post.bbCode) return;
    if (replaceLinks(post)) WF.editPost(post);

    function replaceLinks(post) {
      const links = linksToReplace;
      const before = post.bbCode;
      if (links.length > 0) {
        for (let i = 0; i < links.length; i++) {
          // Replace all occurrences safely (exact string match).
          const needle = links[i];
          if (!needle) continue;
          if (post.bbCode.indexOf(needle) === -1) continue;
          post.bbCode = post.bbCode.split(needle).join(UNIQUE_STRING);
        }
        if (COMPACT_REPLACE) {
          post.bbCode = post.bbCode.replace(new RegExp(UNIQUE_STRING + "(?:\\s+" + UNIQUE_STRING + ")*", "g"), UNIQUE_STRING);
        }
        post.bbCode = post.bbCode.replace(new RegExp(UNIQUE_STRING, "g"), REPLACEMENT_STRING);
        return before !== post.bbCode;
      }
      return false;
    }
  }

  function updateProgress() {
    if (unfinishedCounter > 0) {
      progressLabel.textContent = 'Vyčkejte, probíhá zpracování... Zbývá: ' + unfinishedCounter;
      setTimeout(updateProgress, 200);
    } else {
      progressLabel.innerHTML = 'OK.';
      if (storage.get('warmt_clean_note_enabled', 0)) WF.appendNote(storage.get('warmt_clean_note', ''));
      if (storage.get('warmt_clean_post_enabled', 0)) WF.addPost(storage.get('warmt_clean_post', ''));
      reloadWhenFinished(0);
    }
  }

  function reloadWhenFinished(loc) {
    if (unfinishedCounter > 0) { setTimeout(() => reloadWhenFinished(loc), 200); return; }
    if (loc === 0) {
      if (storage.get("warmt_refresh_enabled", false)) window.location.reload();
    }
    if (loc === 1) {
      window.location = `${location.origin}/viewtopic.php?t=${WF.topicId}`;
    }
  }

  function selectAllFrom() {
    let selectFlag = false;
    const cbSnapshot = document.evaluate("//input[@type='checkbox' and contains(@name,'post_id_list')]", document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    for (let i = 0; i < cbSnapshot.snapshotLength; i++) {
      const it = cbSnapshot.snapshotItem(i);
      if (selectFlag) it.checked = true;
      else if (it.checked) selectFlag = true;
    }
  }

  function deleteSelected() {
    if ((WF.mode !== Modes.MODCP_SPLIT) || (WF.selectedPosts().length === 0)) return;
    const posts = WF.selectedPosts();
    for (let i = 0; i < posts.length; i++) WF.deletePost(posts[i]);
    reloadWhenFinished(1);
  }

  function deleteFrom() {
    const selected = WF.selectedPosts();
    if (selected.length === 0) return;
    selectAllFrom();
    deleteSelected();
  }

  function splitSelected() {
    if ((WF.mode !== Modes.MODCP_SPLIT) || (WF.selectedPosts().length === 0)) return;
    WF.split();
    if (storage.get('warmt_split_note_enabled', 0)) WF.appendNote(storage.get('warmt_split_note', ''));
    if (storage.get('warmt_split_post_enabled', 0)) WF.addPost(storage.get('warmt_split_post', ''));
    reloadWhenFinished(1);
  }

  function splitFrom() {
    const selected = WF.selectedPosts();
    if (selected.length === 0) return;
    selectAllFrom();
    splitSelected();
  }

  /*********************
   * Link grabbers (1.1.7)
   *********************/
  function grabDeadLinks() {
    const xpath = "//a[@class='adead_link'] | //span[@class='adead_link']";
    const linksSnapshot = document.evaluate(xpath, document, null, XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE, null);
    let linksResult = '';
    for (let i = 0; i < linksSnapshot.snapshotLength; i++) {
      const it = linksSnapshot.snapshotItem(i);
      if (!it) continue;
      if (it.innerHTML.match(/^(?:QS|HS|FF|UT|MS|hs|SR|CS|RS)$/) == null) {
        linksResult += it.innerHTML.replace(/\[\/hide:\w+\]/, "") + '\n';
      }
    }
    return linksResult;
  }

  function grabNonDeadLinks() {
    const xpath = "//a[@class='alive_link'] | //span[@class='alive_link'] | //a[@class='unava_link'] | //span[@class='unava_link']\
                  | //a[@class='processing_link'] | //span[@class='processing_link']";
    const linksSnapshot = document.evaluate(xpath, document, null, XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE, null);
    let linksResult = '';
    for (let i = 0; i < linksSnapshot.snapshotLength; i++) {
      const it = linksSnapshot.snapshotItem(i);
      if (!it) continue;
      if (it.innerHTML.match(/^(?:QS|HS|FF|UT|MS|hs|SR|CS|RS)$/) == null) {
        linksResult += it.innerHTML.replace(/\[\/hide:\w+\]/, "") + '\n';
      }
    }
    return linksResult;
  }

  /*********************
   * Macros / encoding *
   *********************/

  // --- CP1250 helpers (from previous project fix) ---
  // Warforum/phpBB commonly uses windows-1250. In WebExtensions, fetch().text() can decode as UTF-8
  // depending on headers, which later causes mojibake when we re-save posts.
  function decodeCp1250(buf) {
    try {
      // Most modern browsers support this label.
      return new TextDecoder('windows-1250').decode(buf);
    } catch (_) {
      try {
        // Fallback that often exists.
        return new TextDecoder('iso-8859-2').decode(buf);
      } catch (__) {
        // Last resort: naive Latin-1 style.
        const u8 = new Uint8Array(buf);
        let s = '';
        for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
        return s;
      }
    }
  }

  const CP1250_BYTE_TO_U = [
    0x20AC,0xFFFD,0x201A,0xFFFD,0x201E,0x2026,0x2020,0x2021,0xFFFD,0x2030,0x0160,0x2039,0x015A,0x0164,0x017D,0x0179,
    0xFFFD,0x2018,0x2019,0x201C,0x201D,0x2022,0x2013,0x2014,0xFFFD,0x2122,0x0161,0x203A,0x015B,0x0165,0x017E,0x017A,
    0x00A0,0x02C7,0x02D8,0x0141,0x00A4,0x0104,0x00A6,0x00A7,0x00A8,0x00A9,0x015E,0x00AB,0x00AC,0x00AD,0x00AE,0x017B,
    0x00B0,0x00B1,0x02DB,0x0142,0x00B4,0x00B5,0x00B6,0x00B7,0x00B8,0x0105,0x015F,0x00BB,0x013D,0x02DD,0x013E,0x017C,
    0x0154,0x00C1,0x00C2,0x0102,0x00C4,0x0139,0x0106,0x00C7,0x010C,0x00C9,0x0118,0x00CB,0x011A,0x00CD,0x00CE,0x010E,
    0x0110,0x0143,0x0147,0x00D3,0x00D4,0x0150,0x00D6,0x00D7,0x0158,0x016E,0x00DA,0x0170,0x00DC,0x00DD,0x0162,0x00DF,
    0x0155,0x00E1,0x00E2,0x0103,0x00E4,0x013A,0x0107,0x00E7,0x010D,0x00E9,0x0119,0x00EB,0x011B,0x00ED,0x00EE,0x010F,
    0x0111,0x0144,0x0148,0x00F3,0x00F4,0x0151,0x00F6,0x00F7,0x0159,0x016F,0x00FA,0x0171,0x00FC,0x00FD,0x0163,0x02D9
  ];

  let _cp1250UToByte = null;
  function cp1250UToByte() {
    if (_cp1250UToByte) return _cp1250UToByte;
    const m = new Map();
    for (let b = 0; b < 0x80; b++) m.set(b, b);
    for (let i = 0; i < CP1250_BYTE_TO_U.length; i++) {
      const u = CP1250_BYTE_TO_U[i];
      const b = 0x80 + i;
      if (u !== 0xFFFD) m.set(u, b);
    }
    _cp1250UToByte = m;
    return m;
  }

  function formEncodeCp1250(str) {
    const s = String(str ?? '');
    const map = cp1250UToByte();
    const bytes = [];
    for (let i = 0; i < s.length; i++) {
      const cp = s.codePointAt(i);
      if (cp > 0xFFFF) i++; // surrogate pair
      const b = map.get(cp);
      bytes.push(b === undefined ? 0x3F : b); // '?' fallback
    }

    let out = '';
    for (const b of bytes) {
      if (b === 0x20) { out += '+'; continue; }
      const isAZ = (b >= 0x41 && b <= 0x5A) || (b >= 0x61 && b <= 0x7A);
      const is09 = (b >= 0x30 && b <= 0x39);
      const isSafe = isAZ || is09 || b === 0x2D || b === 0x2E || b === 0x5F || b === 0x7E;
      if (isSafe) {
        out += String.fromCharCode(b);
      } else {
        out += '%' + b.toString(16).toUpperCase().padStart(2, '0');
      }
    }
    return out;
  }
  function formEncodeCp1250KeepSlash(str) {
    // Subject used by old phpBB MODCP split is sensitive to double-encoded slashes.
    // Slash is legal in application/x-www-form-urlencoded values, so keep it literal.
    return formEncodeCp1250(str).replace(/%2F/gi, '/');
  }

  function normalizeSplitSubject(str) {
    // MODCP sometimes exposes topic titles with percent-escaped slash (%2F).
    // If we submit it again normally, phpBB may save it as literal %2F.
    // Normalize only the split subject, not post bodies.
    return decodePhpBB(String(str || ''))
      .replace(/&nbsp;|\u00a0/g, ' ')
      .replace(/%2F/gi, '/')
      .replace(/\s+/g, ' ')
      .trim();
  }


  function replaceMacros(str) {
    let s = str;
    const d = new Date();
    s = s.split('#DATUM#').join(d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear());
    s = s.split('#NICK#').join(WF.user.nick || "MOD");
    s = s.split('#URL#').join(WF.splittedUrl || "");
    s = s.split('#DEST_NAME#').join(WF.destName || "");
    return s;
  }

  function toRegexSafe(str) {
    let safeString = str;
    safeString = safeString.replace(/\\/g, '\\\\').replace(/\^/g, '\\^').replace(/\$/g, '\\$').replace(/\*/g, '\\*');
    safeString = safeString.replace(/\+/g, '\\+').replace(/\?/g, '\\?').replace(/\./g, '\\.').replace(/\(/g, '\\(');
    safeString = safeString.replace(/\)/g, '\\)').replace(/\|/g, '\\|').replace(/\{/g, '\\{').replace(/\}/g, '\\}');
    safeString = safeString.replace(/\[/g, '\\[').replace(/\]/g, '\\]').replace(/\'/g, "\\'").replace(/\"/g, '\\"');
    safeString = safeString.replace(/\//g, '\\/').replace(/\-/g, '\\-');
    return safeString;
  }

  function decodePhpBB(s) {
    return String(s || "")
      .replace(/&#58;/g, ":").replace(/&quot;/g, '"').replace(/&gt;/g, '>')
      .replace(/&lt;/g, '<').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .replace(/&#40;/g, "(").replace(/&#41;/g, ")")
      .replace(/&#91;/g, "[").replace(/&#93;/g, "]");
  }

  function encodeUri_1250(text) {
    // from 1.1.7
    const _1250 = ['%21','%22','%23','%24','%26','%27','%28','%29','%2A','%2B','%2C','%2F','%3A'
      ,'%3B','%3C','%3D','%3E','%3F','%40','%5B','%5C','%5D','%5E','%60','%7B','%7C','%7D','%7E','%80','%82','%84'
      ,'%85','%86','%87','%89','%8A','%8B','%8C','%8D','%8E','%8F','%91','%92','%93','%94','%95','%96','%97','%99','%9A'
      ,'%9B','%9C','%9D','%9E','%9F','%A0','%A1','%A2','%A3','%A4','%A5','%A6','%A7','%A8','%A9','%AA','%AB','%AC','%AD'
      ,'%AE','%AF','%B0','%B1','%B2','%B3','%B4','%B5','%B6','%B7','%B8','%B9','%BA','%BB','%BC','%BD','%BE','%BF','%C0'
      ,'%C1','%C2','%C3','%C4','%C5','%C6','%C7','%C8','%C9','%CA','%CB','%CC','%CD','%CE','%CF','%D0','%D1','%D2','%D3'
      ,'%D4','%D5','%D6','%D7','%D8','%D9','%DA','%DB','%DC','%DD','%DE','%DF','%E0','%E1','%E2','%E3','%E4','%E5','%E6'
      ,'%E7','%E8','%E9','%EA','%EB','%EC','%ED','%EE','%EF','%F0','%F1','%F2','%F3','%F4','%F5','%F6','%F7','%F8','%F9'
      ,'%FA','%FB','%FC','%FD','%FE','%FF','%0D','%0A','%25'];

    const unicode = ['u0021','u0022','u0023','u0024','u0026','u0027','u0028','u0029','u002A','u002B','u002C',
      'u002F','u003A','u003B','u003C','u003D','u003E','u003F','u0040','u005B','u005C','u005D','u005E',
      'u0060','u007B','u007C','u007D','u007E','u20AC','u201A','u201E','u2026','u2020','u2021','u2030','u0160',
      'u2039','u015A','u0164','u017D','u0179','u2018','u2019','u201C','u201D','u2022','u2013','u2014','u2122','u0161',
      'u203A','u015B','u0165','u017E','u017A','u00A0','u02C7','u02D8','u0141','u00A4','u0104','u00A6','u00A7','u00A8',
      'u00A9','u015E','u00AB','u00AC','u00AD','u00AE','u017B','u00B0','u00B1','u02DB','u0142','u00B4','u00B5','u00B6',
      'u00B7','u00B8','u0105','u015F','u00BB','u013D','u02DD','u013E','u017C','u0154','u00C1','u00C2','u0102','u00C4',
      'u0139','u0106','u00C7','u010C','u00C9','u0118','u00CB','u011A','u00CD','u00CE','u010E','u0110','u0143','u0147',
      'u00D3','u00D4','u0150','u00D6','u00D7','u0158','u016E','u00DA','u0170','u00DC','u00DD','u0162','u00DF','u0155',
      'u00E1','u00E2','u0103','u00E4','u013A','u0107','u00E7','u010D','u00E9','u0119','u00EB','u011B','u00ED','u00EE',
      'u010F','u0111','u0144','u0148','u00F3','u00F4','u0151','u00F6','u00F7','u0159','u016F','u00FA','u0171','u00FC',
      'u00FD','u0163','u02D9','u000D','u000A','u0025'];

    let out = String(text ?? "");
    for (let i = 0; i < unicode.length; i++) {
      out = out.replace(new RegExp("\\" + unicode[i], "g"), _1250[i]);
    }
    out = out.replace(/\u0020/g, "+");
    return out;
  }

  function detectNick() {
    // Best-effort: try classic .topnav [...] format, else user link.
    try {
      const top = document.getElementsByClassName("topnav")[0];
      if (top && top.children && top.children.length) {
        const html = top.children[top.children.length - 1].innerHTML;
        const m = html && html.match(/\[ (.+) \]/);
        if (m) return m[1];
      }
    } catch (_) {}
    try {
      const a = Array.from(document.querySelectorAll('a')).find(x => x.href && x.href.includes('profile.php') && x.textContent);
      if (a) return a.textContent.trim();
    } catch (_) {}
    return null;
  }

})();
