/* ============================================
   Portfolio renderer + tiny hash router.

   All content lives as JSON in the #site-data <script> tag in
   index.html. This file reads it once and renders three views —
   home, about, project — switching between them on the URL hash.
   Nothing here needs a server: it works opened directly from disk
   or hosted (e.g. GitHub Pages).
   ============================================ */

(function () {
  "use strict";

  // Warm up the About page's fonts early so the bubbles and notes are measured
  // with the real letterforms rather than a fallback font.
  if (document.fonts && document.fonts.load) {
    ["600 24px 'Overused Grotesk'", "500 13px 'Overused Grotesk'", "400 15px 'Overused Grotesk'"].forEach(function (f) {
      document.fonts.load(f).catch(function () {});
    });
  }

  var DATA = readData();
  var els = {
    home: document.getElementById("home-view"),
    about: document.getElementById("about-view"),
    project: document.getElementById("project-view"),
    contact: document.getElementById("contact-view"),
    contactPageEmail: document.getElementById("contact-page-email"),
    contactPageLinkedin: document.getElementById("contact-page-linkedin"),
    contactIntro: document.getElementById("contact-intro"),
    navRight: document.querySelector(".nav-right"),
    homeFooter: document.getElementById("home-footer"),
    toTop: document.getElementById("to-top"),
    list: document.getElementById("project-list"),
    empty: document.getElementById("empty-state"),
    emptyMessage: document.getElementById("empty-message"),
    categoryFilter: document.getElementById("category-filter"),
    aboutContent: document.getElementById("about-content"),
    projectTitle: document.getElementById("project-title"),
    projectMeta: document.getElementById("project-meta"),
    projectDescription: document.getElementById("project-description"),
    projectDescriptionFirst: document.getElementById("project-description-first"),
    projectLink: document.getElementById("project-link"),
    projectMedia: document.getElementById("project-media"),
    nextProject: document.getElementById("next-project"),
    nextProjectTitle: document.getElementById("next-project-title"),
    navCenter: document.querySelector(".nav-center"),
    navLeft: document.querySelector(".nav-left"),
    contactToggle: document.getElementById("contact-toggle"),
    contactMenu: document.getElementById("contact-menu"),
    contactEmailLink: document.getElementById("contact-email-link"),
    contactLinkedinLink: document.getElementById("contact-linkedin-link"),
    lightbox: document.getElementById("lightbox"),
    lightboxStage: document.getElementById("lightbox-stage"),
    lightboxClose: document.getElementById("lightbox-close"),
    lightboxPrev: document.getElementById("lightbox-prev"),
    lightboxNext: document.getElementById("lightbox-next"),
    lightboxCounter: document.getElementById("lightbox-counter"),
    cursorStar: document.getElementById("cursor-star"),
  };

  function readData() {
    var tag = document.getElementById("site-data");
    var fallback = { site: { name: "Portfolio", tagline: "", email: "", about: "", categories: [] }, projects: [] };
    if (!tag) return fallback;
    try {
      var parsed = JSON.parse(tag.textContent);
      parsed.site = parsed.site || fallback.site;
      parsed.site.categories = Array.isArray(parsed.site.categories) ? parsed.site.categories : [];
      parsed.projects = Array.isArray(parsed.projects) ? parsed.projects : [];
      return parsed;
    } catch (e) {
      console.error("Couldn't parse site data:", e);
      return fallback;
    }
  }

  // Which single category the home page filter is currently narrowed
  // to. null = show everything ("All"). One at a time, not a
  // multi-select — lives at module scope (not reset per render) so it
  // survives clicking into a project and back.
  var activeCategory = null;
  // Touch screens: where the selected filter pill was before a tap, so the
  // ring can slide from it to the newly tapped pill (renderCategoryFilter).
  var lastPillRing = null;
  var slideRingNext = false;

  // Every category pill / tag gets its own color, spread across a
  // cool-toned range (green -> blue -> violet) by the category's
  // position in site.categories — so the same category always reads
  // as the same color, and reordering categories in admin.html
  // reshuffles the palette accordingly.
  var HUE_START = 212; // blue
  var HUE_END = 285; // violet/purple
  function categoryColor(name) {
    var cats = DATA.site.categories || [];
    var idx = cats.indexOf(name);
    if (idx === -1) idx = 0;
    var n = cats.length;
    var hue = n <= 1 ? (HUE_START + HUE_END) / 2 : HUE_START + (HUE_END - HUE_START) * (idx / (n - 1));
    // Mid-tone so it reads clearly against the white page (used for the
    // droplets when a card pops; the pills themselves are navy in CSS).
    return "hsl(" + Math.round(hue) + ", 72%, 56%)";
  }

  // Most recent year first; a missing/non-numeric year sorts last
  // rather than jumping to the top. Projects sharing a year fall back
  // to "order" (admin's manual up/down arrows), so that still controls
  // arrangement within a year.
  function yearValue(project) {
    var n = parseInt(project.year, 10);
    return isNaN(n) ? -Infinity : n;
  }

  // Optional month (1-12, set in admin, never shown on the site) orders
  // projects inside a year, newest first; projects without one come after
  // the ones that have one.
  function monthValue(project) {
    var n = parseInt(project.month, 10);
    return n >= 1 && n <= 12 ? n : 0;
  }

  function sortedProjects() {
    return DATA.projects.slice().sort(function (a, b) {
      var byYear = yearValue(b) - yearValue(a);
      if (byYear !== 0) return byYear;
      var byMonth = monthValue(b) - monthValue(a);
      if (byMonth !== 0) return byMonth;
      return (a.order || 0) - (b.order || 0);
    });
  }

  function findProject(id) {
    for (var i = 0; i < DATA.projects.length; i++) {
      if (DATA.projects[i].id === id) return DATA.projects[i];
    }
    return null;
  }

  /* ---------- chrome (nav bits that come from site data) ---------- */

  function renderChrome() {
    document.title = DATA.site.name ? DATA.site.name + " — Design" : "Design";
    // The name is drawn twice (a small and a big version, crossfaded by
    // CSS when the about page toggles body.is-about), so set both.
    if (els.navCenter) {
      var nameText = DATA.site.name || "Portfolio";
      els.navCenter.querySelectorAll(".nav-name").forEach(function (span) {
        span.textContent = nameText;
      });
    }
    setUpContactMenu();
  }

  /* ---------- contact dropdown ---------- */
  /* Shown on hover via plain CSS (see .nav-right:hover .contact-menu),
     and toggled open/closed by click via the .is-open class — click
     is what makes it usable on touch, and keeps it open once opened
     even if the pointer drifts off the button. */

  function closeContactMenu() {
    var toggle = els.contactToggle, menu = els.contactMenu;
    if (!menu || !menu.classList.contains("is-open")) return;
    menu.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("click", onOutsideClick);
    document.removeEventListener("keydown", onContactKeydown);
  }

  function onOutsideClick(e) {
    var menu = els.contactMenu, toggle = els.contactToggle;
    if (!menu.contains(e.target) && e.target !== toggle) closeContactMenu();
  }
  function onContactKeydown(e) {
    if (e.key === "Escape") { closeContactMenu(); els.contactToggle.focus(); }
  }

  function setUpContactMenu() {
    var toggle = els.contactToggle, menu = els.contactMenu;
    if (!toggle || !menu) return;

    if (DATA.site.email) {
      els.contactEmailLink.href = "mailto:" + DATA.site.email;
      els.contactEmailLink.hidden = false;
    } else if (els.contactEmailLink) {
      els.contactEmailLink.hidden = true;
    }

    if (DATA.site.linkedin) {
      els.contactLinkedinLink.href = DATA.site.linkedin;
      els.contactLinkedinLink.hidden = false;
    } else if (els.contactLinkedinLink) {
      els.contactLinkedinLink.hidden = true;
    }

    // The short line above the links on the Contact page (editable in admin).
    if (els.contactIntro) {
      els.contactIntro.textContent = DATA.site.contactIntro ||
        "Want to work together? I'm currently looking for internships, and I'm open to freelance projects and collaborations too.";
    }

    // The same links, on the Contact page.
    if (els.contactPageEmail) {
      if (DATA.site.email) { els.contactPageEmail.href = "mailto:" + DATA.site.email; els.contactPageEmail.hidden = false; }
      else els.contactPageEmail.hidden = true;
    }
    if (els.contactPageLinkedin) {
      if (DATA.site.linkedin) { els.contactPageLinkedin.href = DATA.site.linkedin; els.contactPageLinkedin.hidden = false; }
      else els.contactPageLinkedin.hidden = true;
    }

    toggle.addEventListener("click", function (e) {
      // Clicking Contact opens its own little page (on a computer, hovering
      // still previews the pills in a dropdown; on a phone there is no
      // dropdown, it would cover the filter pills).
      e.preventDefault();
      if (location.hash !== "#contact") location.hash = "#contact";
      e.stopPropagation();
      if (true) return;
      if (menu.classList.contains("is-open")) {
        closeContactMenu();
      } else {
        menu.classList.add("is-open");
        toggle.setAttribute("aria-expanded", "true");
        document.addEventListener("click", onOutsideClick);
        document.addEventListener("keydown", onContactKeydown);
      }
    });
  }

  /* ---------- media element builder (shared by thumbnails + detail) ---------- */

  /* Once a thumbnail's real proportions are known, its frame takes exactly
     that shape (CSS .has-ar): the thumbnail height, or narrower and shorter
     together when that would be wider than the screen. Without this, a
     wide video squeezed to fit a phone's width kept the full height and
     showed blank bands above and below inside its box (and its outline). */
  function fitFrame(wrap, frame, media, eventName, size) {
    function apply() {
      var wh = size();
      if (!wh[0] || !wh[1]) return false;
      frame.style.setProperty("--ar", (wh[0] / wh[1]).toFixed(5));
      frame.classList.add("has-ar");
      wrap.classList.add("has-ar");
      return true;
    }
    if (!apply()) media.addEventListener(eventName, apply, { once: true });
  }

  function buildThumbMedia(project) {
    var thumb = project.thumbnail;
    if (!thumb || !thumb.src) return null;
    var wrap = document.createElement("div");
    wrap.className = "project-image";
    // Tight box around the image itself: clips the hover zoom so it
    // stays inside the thumbnail's own edges.
    var frame = document.createElement("div");
    frame.className = "project-frame";
    wrap.appendChild(frame);

    if (thumb.type === "video") {
      var video = document.createElement("video");
      video.src = thumb.src;
      if (thumb.poster) video.poster = thumb.poster;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "metadata";
      frame.appendChild(video);
      autoplayInView(video, wrap);
      fitFrame(wrap, frame, video, "loadedmetadata", function () { return [video.videoWidth, video.videoHeight]; });
    } else {
      var img = document.createElement("img");
      img.src = thumb.src;
      img.alt = project.title || "";
      img.loading = "lazy";
      frame.appendChild(img);
      fitFrame(wrap, frame, img, "load", function () { return [img.naturalWidth, img.naturalHeight]; });
    }
    return wrap;
  }

  /* ---------- project page media (with skinny-pair grouping) ---------- */

  /* Builds one <figure> for a single media item — same video/image/
     caption logic that used to sit directly inline in renderProject's
     media loop, just pulled out so both the normal one-per-row path
     and the side-by-side "skinny pair" path (below) can share it.
     `index` is always the item's position in the FULL media array,
     never its position within a paired row, so lightbox prev/next
     navigation (openLightbox(media, index)) keeps working exactly as
     before regardless of how things are visually grouped. */
  /* A group of images shown as one smaller grid (item.type === "grid":
     { images: [{src, caption?}], columns, caption? }), set up in admin with
     "Add images as a grid" / "Add a folder as a grid". Every image still
     opens the lightbox, in order: `startIndex` is the first image's
     position in the flattened lightbox list built by renderProjectMedia.
     `d` is the first image's real size (probed); the gallery guesses the
     same shape for all of them until each one loads, so the page doesn't
     jump around while a long set streams in. */
  function buildGridFigure(item, startIndex, flat, project, d) {
    var figure = document.createElement("figure");
    figure.className = "media-grid-figure";
    var grid = document.createElement("div");
    grid.className = "media-grid";
    var cols = Math.max(1, Math.min(8, parseInt(item.columns, 10) || 3));
    grid.style.setProperty("--cols", cols);
    grid.style.setProperty("--cols-m", Math.min(cols, 2));
    (item.images || []).forEach(function (im, k) {
      var img = document.createElement("img");
      img.src = im.src;
      img.alt = im.caption || item.caption || project.title || "";
      img.loading = "lazy";
      if (d && d.w > 0 && d.h > 0) {
        img.style.aspectRatio = d.w + " / " + d.h;
        img.addEventListener("load", function () { img.style.aspectRatio = ""; });
      }
      img.addEventListener("click", function () { openLightbox(flat, startIndex + k); });
      grid.appendChild(img);
    });
    figure.appendChild(grid);
    if (item.caption) {
      var figcaption = document.createElement("figcaption");
      figcaption.textContent = item.caption;
      figure.appendChild(figcaption);
    }
    return figure;
  }

  function buildMediaFigure(item, index, media, project) {
    var figure = document.createElement("figure");
    var el;
    if (item.type === "video") {
      el = document.createElement("video");
      el.src = item.src;
      if (item.poster) el.poster = item.poster;
      el.muted = true;
      el.loop = true;
      el.controls = true;
      el.playsInline = true;
      el.preload = "metadata";
      figure.appendChild(el);
      autoplayInView(el);
      // No separate "view larger" button: the video's own controls already
      // have a full-screen button. (Videos still show up in the lightbox when
      // you swipe/arrow through from an image.)
    } else {
      el = document.createElement("img");
      el.src = item.src;
      el.alt = item.caption || project.title || "";
      el.loading = "lazy";
      el.addEventListener("click", function () { openLightbox(media, index); });
      figure.appendChild(el);
    }
    if (item.caption) {
      var figcaption = document.createElement("figcaption");
      figcaption.textContent = item.caption;
      figure.appendChild(figcaption);
    }
    return figure;
  }

  /* A plain image or video stretched to the column's full width (see
     .project-media img/video, width: 100%) turns any narrow/tall one
     into something very long on the page. When two such "skinny"
     items fall right next to each other in the list — any mix of
     images and videos — put them side by side in one row instead —
     each one ends up smaller, but both are visible at once without
     the long scroll. Never pairs a skinny item next to a non-skinny
     one: needs each item's real pixel dimensions to know what's
     skinny, so every item is probed first -- a throwaway Image() for
     a still image (same URL the real <img> will use, so no extra
     bytes, just means layout waits for that load instead of images
     streaming in one by one), or a throwaway <video preload="metadata">
     for a video (this only needs to fetch enough of the file for its
     dimensions, not the whole thing, so it's cheap). */
  var mediaRenderToken = 0;

  function descriptionParagraphs(text) {
    return String(text || "").split(/\n\s*\n/).map(function (t) { return t.trim(); }).filter(Boolean);
  }

  function renderProjectMedia(media, project) {
    // Phones: paragraph 2 goes after the first image (or group), paragraph 3
    // after the second, and so on; any left over after the last one. A
    // "unit" is one image/video, one grid, or one side-by-side pair.
    // (Hidden on wide screens by css, where the whole description sits in
    // the side column.)
    var extraText = descriptionParagraphs(project.description).slice(1);
    var textPlaced = 0;
    function placeText(finalIndex) {
      var n = finalIndex >= media.length - 1 ? extraText.length - textPlaced : 1;
      while (n-- > 0 && textPlaced < extraText.length) {
        var p = document.createElement("p");
        p.className = "project-description media-text";
        p.textContent = extraText[textPlaced++];
        els.projectMedia.appendChild(p);
      }
    }

    var SKINNY_RATIO = 4 / 3; // height:width -- counts as "skinny" once taller than this relative to its own width

    function probeImage(src) {
      return new Promise(function (resolve) {
        var probe = new Image();
        probe.onload = function () {
          resolve({ w: probe.naturalWidth, h: probe.naturalHeight });
        };
        probe.onerror = function () { resolve(null); };
        probe.src = src;
      });
    }

    function probeVideo(src) {
      return new Promise(function (resolve) {
        var probe = document.createElement("video");
        probe.preload = "metadata";
        probe.muted = true;
        probe.onloadedmetadata = function () {
          resolve({ w: probe.videoWidth, h: probe.videoHeight });
        };
        probe.onerror = function () { resolve(null); };
        probe.src = src;
      });
    }

    // Items are appended in order as soon as the probes they depend on
    // finish (all probes start at once), rather than waiting for every
    // item on the page: the first image shows up as soon as it is known,
    // even when a later one is huge. The token drops late results if the
    // visitor has already moved on to another project.
    var token = ++mediaRenderToken;
    // The lightbox walks one flat list: a grid contributes each of its
    // images in turn. offsets[i] = where media item i starts in that list.
    var flat = [], offsets = [];
    media.forEach(function (item) {
      offsets.push(flat.length);
      if (item.type === "grid") {
        (item.images || []).forEach(function (im) {
          flat.push({ type: "image", src: im.src, caption: im.caption || item.caption || "" });
        });
      } else {
        flat.push(item);
      }
    });
    var probes = media.map(function (item) {
      // A grid is probed by its first image only.
      var src = item.type === "grid" ? (item.images && item.images[0] && item.images[0].src) : item.src;
      if (!src) return Promise.resolve(null);
      return item.type === "video" ? probeVideo(src) : probeImage(src);
    });
    function skinny(d) { return !!d && d.w > 0 && d.h / d.w > SKINNY_RATIO; }

    function appendSingle(i, d) {
      var figure = buildMediaFigure(media[i], offsets[i], flat, project);
      var el = figure.querySelector("img, video");
      // Reserve the right height straight away (no collapsed box while
      // the file streams in), which is also what lets the gallery ->
      // project transition know where the first image will land.
      if (el && d && d.w > 0 && d.h > 0) el.style.aspectRatio = d.w + " / " + d.h;
      // A phone-shaped video that stands alone (no skinny neighbour to pair
      // with, not part of a grid) is shown at half width, left-aligned, on
      // wide screens, as if it sat in a two-column grid. See .is-half in css.
      if (media[i].type === "video" && skinny(d)) figure.classList.add("is-half");
      els.projectMedia.appendChild(figure);
      placeText(i);
    }

    function step(i) {
      if (token !== mediaRenderToken) return;
      if (i >= media.length) { layoutMediaRows(); return; }
      probes[i].then(function (d0) {
        if (token !== mediaRenderToken) return;
        if (media[i].type === "grid") {
          els.projectMedia.appendChild(buildGridFigure(media[i], offsets[i], flat, project, d0));
          placeText(i);
          step(i + 1);
          return;
        }
        if (!skinny(d0) || i + 1 >= media.length || media[i + 1].type === "grid") {
          appendSingle(i, d0);
          step(i + 1);
          return;
        }
        probes[i + 1].then(function (d1) {
          if (token !== mediaRenderToken) return;
          if (skinny(d1)) {
            var row = document.createElement("div");
            row.className = "media-row";
            // Natural width:height ratio of each paired item, stashed on
            // the row itself so layoutMediaRows() can size them without
            // re-probing — it already has everything it needs right here.
            row.dataset.ratios = (d0.w / d0.h) + "," + (d1.w / d1.h);
            row.appendChild(buildMediaFigure(media[i], offsets[i], flat, project));
            row.appendChild(buildMediaFigure(media[i + 1], offsets[i + 1], flat, project));
            els.projectMedia.appendChild(row);
            placeText(i + 1);
            layoutMediaRows();
            step(i + 2);
          } else {
            appendSingle(i, d0);
            step(i + 1);
          }
        });
      });
    }
    step(0);
  }

  /* Sizes every paired row currently on the project page so its two
     images/videos match in HEIGHT rather than just width — the same
     "justified" idea the home gallery already uses for its thumbnails
     (shared height, width whatever that works out to for each item's
     own ratio), just applied to a two-item row instead of a whole
     grid. Flexbox alone can't solve for this (growing/shrinking width
     to fill a row doesn't know to keep each item's height in sync with
     the other), so this does the math directly: read the row's
     rendered width and the gap between its two items, then divide that
     available width across both items in proportion to their ratios
     — the height that falls out of that is exactly the shared height
     that makes their combined width fill the row. Runs once right
     after a project's media is built, and again (debounced) on window
     resize, since the available width changes with the viewport (and,
     at the 600px breakpoint, media-row itself switches to a stacked
     column — handled below by just clearing the explicit sizing and
     letting the plain width: 100% rule for that state take back over). */
  function layoutMediaRows() {
    if (!els.projectMedia) return;
    var rows = els.projectMedia.querySelectorAll(".media-row");
    rows.forEach(function (row) {
      var figures = row.querySelectorAll(":scope > figure");
      var parts = (row.dataset.ratios || "").split(",").map(Number);
      if (figures.length !== 2 || parts.length !== 2 || !parts[0] || !parts[1]) return;

      var stacked = getComputedStyle(row).flexDirection === "column";
      if (stacked) {
        figures.forEach(function (figure) {
          var el = figure.querySelector("img, video");
          if (el) {
            el.style.width = "";
            el.style.height = "";
          }
        });
        return;
      }

      var gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      var available = row.getBoundingClientRect().width - gap;
      if (available <= 0) return;
      var sharedHeight = available / (parts[0] + parts[1]);

      figures.forEach(function (figure, index) {
        var el = figure.querySelector("img, video");
        if (!el) return;
        el.style.height = sharedHeight + "px";
        el.style.width = sharedHeight * parts[index] + "px";
      });
    });
  }

  /* Videos play automatically (muted, looped) as soon as they're on
     screen — no hover or click needed — and pause again once
     scrolled out of view, so we're not running dozens of videos at
     once further down the page. `container`, if given, gets an
     "is-playing" class toggled to drive the existing hover-zoom
     effect on gallery cards. */
  function autoplayInView(video, container) {
    video.muted = true;
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              if (container) container.classList.add("is-playing");
              video.play().catch(function () {});
            } else {
              if (container) container.classList.remove("is-playing");
              video.pause();
            }
          });
        },
        { threshold: 0.15 }
      );
      io.observe(video);
    } else {
      if (container) container.classList.add("is-playing");
      video.play().catch(function () {});
    }
  }

  /* ---------- home ---------- */

  function renderHome() {
    renderCategoryFilter();
    buildProjectCards();
    applyCategoryFilter();
  }

  /* Pill row: "All" plus one pill per category from site data.
     Single-select — clicking a category shows only that category,
     replacing whatever was active; clicking the already-active one
     (or "All") clears back to showing everything. Filter clicks only
     ever call applyCategoryFilter() below, never rebuild the cards —
     see the comment on buildProjectCards(). */
  function renderCategoryFilter() {
    var bar = els.categoryFilter;
    if (!bar) return;
    var categories = DATA.site.categories || [];

    if (categories.length === 0) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }
    bar.hidden = false;
    // The row can scroll sideways on phones; rebuilding it must not snap it back.
    var keepScroll = bar.scrollLeft;
    bar.innerHTML = "";

    // Single ring shared by every pill in this row — moved and resized
    // (rather than recreated) on each pill's mouseenter, which is what
    // makes it glide from one pill to the next instead of popping in and
    // out. Sized --ring-off px past each pill's own edge on every side, matching
    // how far the colored .is-active ring already sits outside a pill,
    // so hovering the selected pill shows both rings at once rather than
    // one swallowing the other.
    var hoverRing = document.createElement("div");
    hoverRing.className = "pill-hover-ring";
    bar.appendChild(hoverRing);

    function trackHover(pill) {
      pill.addEventListener("mouseenter", function () {
        // How far the thin ring sits past the pill (set in CSS per screen size).
        var RING_MARGIN = parseFloat(getComputedStyle(bar).getPropertyValue("--ring-off")) || 2.5;
        hoverRing.style.left = pill.offsetLeft - RING_MARGIN + "px";
        hoverRing.style.top = pill.offsetTop - RING_MARGIN + "px";
        hoverRing.style.width = pill.offsetWidth + RING_MARGIN * 2 + "px";
        hoverRing.style.height = pill.offsetHeight + RING_MARGIN * 2 + "px";
        hoverRing.style.opacity = "1";
      });
    }
    bar.addEventListener("mouseleave", function () {
      hoverRing.style.opacity = "0";
    });

    var allPill = makePill("All", activeCategory === null, "var(--ink)", function () {
      slideRingNext = true;
      activeCategory = null;
      renderCategoryFilter();
      applyCategoryFilter(true);
    });
    bar.appendChild(allPill);
    trackHover(allPill);

    categories.forEach(function (cat) {
      var isActive = activeCategory === cat;
      var pill = makePill(cat, isActive, categoryColor(cat), function () {
        slideRingNext = true;
        activeCategory = isActive ? null : cat;
        renderCategoryFilter();
        applyCategoryFilter(true);
      });
      bar.appendChild(pill);
      trackHover(pill);
    });

    bar.scrollLeft = keepScroll;
    // Keep the selected pill fully in view (it may have been half off-screen).
    var sel = bar.querySelector(".pill.is-active");
    if (sel && bar.scrollWidth > bar.clientWidth) {
      var pad = 24;
      if (sel.offsetLeft - pad < bar.scrollLeft) bar.scrollLeft = Math.max(0, sel.offsetLeft - pad);
      else if (sel.offsetLeft + sel.offsetWidth + pad > bar.scrollLeft + bar.clientWidth) {
        bar.scrollLeft = sel.offsetLeft + sel.offsetWidth + pad - bar.clientWidth;
      }
    }

    // Touch screens have no hover, so after a tap the ring glides from the
    // previously selected pill to the new one instead, then fades out
    // (the selected pill keeps its own ring).
    var RING_OFF = parseFloat(getComputedStyle(bar).getPropertyValue("--ring-off")) || 2.5;
    function ringRect(pill) {
      return {
        left: pill.offsetLeft - RING_OFF, top: pill.offsetTop - RING_OFF,
        width: pill.offsetWidth + RING_OFF * 2, height: pill.offsetHeight + RING_OFF * 2
      };
    }
    function placeRing(r) {
      hoverRing.style.left = r.left + "px";
      hoverRing.style.top = r.top + "px";
      hoverRing.style.width = r.width + "px";
      hoverRing.style.height = r.height + "px";
    }
    var noHover = !(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
    if (noHover && sel && slideRingNext && lastPillRing && !prefersReducedMotion()) {
      hoverRing.style.transition = "none";
      placeRing(lastPillRing);
      hoverRing.style.opacity = "1";
      void hoverRing.offsetWidth; // start from the old spot
      hoverRing.style.transition = "";
      placeRing(ringRect(sel));
      setTimeout(function () { hoverRing.style.opacity = "0"; }, 220);
    }
    slideRingNext = false;
    lastPillRing = sel ? ringRect(sel) : null;
  }

  function makePill(label, isActive, color, onClick) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pill" + (isActive ? " is-active" : "");
    btn.textContent = label;
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    if (color) btn.style.setProperty("--tag-color", color);
    btn.addEventListener("click", onClick);
    return btn;
  }

  function buildTagPill(label) {
    var span = document.createElement("span");
    span.className = "pill-tag";
    span.textContent = label;
    span.style.setProperty("--tag-color", categoryColor(label));
    return span;
  }

  // Orders a project's own categories to match the filter bar's order
  // (DATA.site.categories), so tags always read left-to-right the same
  // way the filter pills do, regardless of the order they were added
  // to the project in admin.html.
  function sortByCategoryOrder(cats) {
    var order = DATA.site.categories || [];
    return cats.slice().sort(function (a, b) {
      var ia = order.indexOf(a);
      var ib = order.indexOf(b);
      if (ia === -1) ia = order.length;
      if (ib === -1) ib = order.length;
      return ia - ib;
    });
  }

  // Two per row, media-first: small category pills + a modest title
  // below each thumbnail — no meta row, no blurb. The full write-up
  // lives on the project's own page.
  //
  // Builds every project's card ONCE, regardless of the active
  // filter — called only when the home view itself is (re)entered,
  // never on a filter click. Switching filters just shows/hides these
  // same cards (applyCategoryFilter, below). Earlier this wiped and
  // rebuilt the whole list on every filter click, which threw away
  // each <img> and made a fresh one — since the image's box has no
  // reserved size until it loads, that produced a visible pop/resize
  // each time (worse for whichever thumbnail takes longest to decode)
  // and would fight any future enter/exit animation on the cards.
  function buildProjectCards() {
    var allProjects = sortedProjects();
    els.list.innerHTML = "";

    if (allProjects.length === 0) {
      els.list.hidden = true;
      els.empty.hidden = false;
      if (els.emptyMessage) els.emptyMessage.textContent = "Nothing posted yet — new work will show up here.";
      return;
    }

    allProjects.forEach(function (project) {
      var card = document.createElement("a");
      card.className = "project-card" + (project.outline ? " has-outline" : "");
      card.href = "#p/" + encodeURIComponent(project.id);

      var cats = project.categories || [];
      card.dataset.categories = cats.join("|");

      var media = buildThumbMedia(project);
      if (media) card.appendChild(media);

      var caption = document.createElement("div");
      caption.className = "project-caption";

      var topRow = document.createElement("div");
      topRow.className = "project-caption-top";

      var name = document.createElement("span");
      name.className = "name";
      // The gallery can show a shorter/different name than the project page.
      name.textContent = project.galleryTitle || project.title || "Untitled";
      topRow.appendChild(name);

      if (cats.length) {
        var tags = document.createElement("div");
        tags.className = "project-tags";
        sortByCategoryOrder(cats).forEach(function (cat) { tags.appendChild(buildTagPill(cat)); });
        topRow.appendChild(tags);
      }

      caption.appendChild(topRow);

      if (project.summary) {
        var summary = document.createElement("span");
        summary.className = "summary";
        summary.textContent = project.summary;
        caption.appendChild(summary);
      }

      card.appendChild(caption);
      els.list.appendChild(card);
    });
  }

  // Shows/hides the already-built cards to match activeCategory —
  // no DOM is created or destroyed, so no image ever reloads/redecodes
  // and no card ever changes size. Safe to call on every filter click.
  /* Show/hide the cards for the active category. With animate=true (a
     filter was just clicked) the change "pops": cards leaving swell and
     burst into droplets, the cards that stay glide to their new spots,
     and cards arriving pop in — the same language as the About bubbles.
     Without it (first render) cards simply appear. */
  var filterTimer = 0;

  /* One card swells and bursts into a ring of droplets in its category
     colour (used by the filter pops and by the gallery -> about leave). */
  function burstCard(card) {
    card.classList.add("is-popping-out");
    var w = card.offsetWidth, h = card.offsetHeight;
    var cats = card.dataset.categories ? card.dataset.categories.split("|") : [];
    var color = cats.length ? categoryColor(cats[0]) : "var(--ink)";
    for (var k = 0; k < 12; k++) {
      var th = (k / 12) * Math.PI * 2 + Math.random() * 0.4;
      var dist = 10 + Math.random() * 14;
      var bit = document.createElement("span");
      bit.className = "card-pop-bit";
      bit.style.background = color;
      var s = 5 + Math.random() * 8;
      bit.style.width = bit.style.height = s + "px";
      bit.style.setProperty("--cx", (w / 2 + Math.cos(th) * w / 2 - s / 2).toFixed(1) + "px");
      bit.style.setProperty("--cy", (h / 2 + Math.sin(th) * h / 2 - s / 2).toFixed(1) + "px");
      bit.style.setProperty("--dx", (Math.cos(th) * dist).toFixed(1) + "px");
      bit.style.setProperty("--dy", (Math.sin(th) * dist).toFixed(1) + "px");
      card.appendChild(bit);
    }
  }


  function applyCategoryFilter(animate) {
    var cards = Array.prototype.slice.call(els.list.querySelectorAll(".project-card"));
    if (cards.length === 0) return; // nothing built (no projects at all)

    // Stop whatever a previous click had in flight (it leaves cards in a
    // consistent visible/hidden state, which is all we read below).
    clearTimeout(filterTimer);
    cards.forEach(function (card) {
      card.getAnimations().forEach(function (a) { a.cancel(); });
      card.classList.remove("is-popping-out", "is-popping-in", "is-pre-pop");
      Array.prototype.forEach.call(card.querySelectorAll(".card-pop-bit"), function (b) { b.remove(); });
    });

    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var showFlags = cards.map(function (card) {
      var cats = card.dataset.categories ? card.dataset.categories.split("|") : [];
      return activeCategory === null || cats.indexOf(activeCategory) !== -1;
    });
    var anyVisible = showFlags.some(Boolean);

    function setListVisibility() {
      if (anyVisible) {
        els.list.hidden = false;
        els.empty.hidden = true;
      } else {
        els.list.hidden = true;
        els.empty.hidden = false;
        if (els.emptyMessage) els.emptyMessage.textContent = "No projects in this category yet.";
      }
    }

    if (!animate || reduceMotion || els.list.hidden) {
      cards.forEach(function (card, i) { card.hidden = !showFlags[i]; });
      setListVisibility();
      return;
    }

    var leaving = [], staying = [], entering = [];
    cards.forEach(function (card, i) {
      if (!card.hidden && !showFlags[i]) leaving.push(card);
      else if (!card.hidden && showFlags[i]) staying.push(card);
      else if (card.hidden && showFlags[i]) entering.push(card);
    });

    // Phase 1: leaving cards swell and burst.
    leaving.forEach(burstCard);

    // Phase 2 (after the pops, or at once if nothing is leaving): hide the
    // leavers, glide the stayers to their new places (FLIP), pop in newcomers.
    function phaseTwo() {
      var first = staying.map(function (c) { return c.getBoundingClientRect(); });
      leaving.forEach(function (card) {
        card.hidden = true;
        card.classList.remove("is-popping-out");
        Array.prototype.forEach.call(card.querySelectorAll(".card-pop-bit"), function (b) { b.remove(); });
      });
      entering.forEach(function (card, i) {
        card.hidden = false;
        card.style.setProperty("--pop-delay", (i * 0.05).toFixed(2) + "s");
        card.classList.add("is-popping-in");
      });
      setListVisibility();
      staying.forEach(function (card, i) {
        var last = card.getBoundingClientRect();
        var dx = first[i].left - last.left, dy = first[i].top - last.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        card.animate(
          [{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }],
          { duration: 420, easing: "cubic-bezier(0.22, 0.8, 0.25, 1)" }
        );
      });
      filterTimer = setTimeout(function () {
        entering.forEach(function (card) { card.classList.remove("is-popping-in"); });
      }, 450 + entering.length * 50);
    }

    if (leaving.length) filterTimer = setTimeout(phaseTwo, 300);
    else phaseTwo();
  }

  /* ---------- about ---------- */

  /* ---------- About page: floating bubbles ----------
     Each bio paragraph is a circle that drifts slowly around the window,
     bounces off the window edges and off the other bubbles (equal-ish
     "balloon" collisions: momentum is exchanged by mass, so big bubbles
     shove small ones), and can be grabbed, dragged and thrown. Bubble
     colors are spread across the same hue range as the gallery filter
     pills (HUE_START..HUE_END, categoryColor above). The markup is built
     by renderAbout(); startAboutBubbles() sizes and animates it once the
     about view is actually visible (so the layer has real dimensions). */

  var aboutBubbles = null;

  function stopAboutBubbles() {
    if (aboutBubbles) {
      aboutBubbles.stop();
      aboutBubbles = null;
    }
  }

  var NOTE_DARKEST = 0.5; // how far the darkest note leans toward the ink colour
  function noteShade(t) {
    var cs = getComputedStyle(document.documentElement);
    function rgb(v, fallback) {
      var h = (v || "").trim().replace("#", "");
      if (h.length === 3) h = h.replace(/./g, "$&$&");
      if (!/^[0-9a-f]{6}$/i.test(h)) h = fallback;
      return [0, 2, 4].map(function (k) { return parseInt(h.substr(k, 2), 16); });
    }
    var a = rgb(cs.getPropertyValue("--accent"), "2573fb");
    var d = rgb(cs.getPropertyValue("--ink"), "000b69");
    var k = Math.max(0, Math.min(1, t || 0)) * NOTE_DARKEST;
    return "#" + a.map(function (c, j) {
      return ("0" + Math.round(c + (d[j] - c) * k).toString(16)).slice(-2);
    }).join("");
  }

  function startAboutBubbles(intro) {
    stopAboutBubbles();
    var layer = els.aboutContent.querySelector(".about-bubbles");
    if (!layer) return;
    var els2 = Array.prototype.slice.call(layer.querySelectorAll(".about-bubble"));
    if (!els2.length) return;

    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var RESTITUTION = 0.9; // how bouncy bubble-bubble and bubble-wall hits are
    var COVERAGE = 0.34; // share of the window the bubbles may fill
    var MIN_FONT = 9;
    var MAX_FONT = 24;
    var INNER = 1.3; // text box side as a share of the diameter. The box is bigger than the bubble (a circle only fits a 0.707 square) so the text runs right up to the rim on every side; the lens squeezes the overshoot in and the rim clips the far corners.
    var W = layer.clientWidth;
    var H = layer.clientHeight;
    var rafId = 0;
    var lastT = 0;
    var held = null;

    var bodies = els2.map(function (el, i) {
      var n = els2.length;
      var hue = n <= 1 ? (HUE_START + HUE_END) / 2 : HUE_START + (HUE_END - HUE_START) * (i / (n - 1));
      // All bubbles are the accent blue (also used for their pop droplets).
      el.style.setProperty("--bubble-color", "var(--accent)");
      var textEl = el.firstChild;
      // Split the paragraph into words made of one inline-block span per
      // letter, so each letter can be bent individually (warpBubble). The
      // bubble itself carries the real text for screen readers.
      var lensCanvas = document.createElement("canvas");
      lensCanvas.className = "about-bubble-lens";
      lensCanvas.setAttribute("aria-hidden", "true");
      el.insertBefore(lensCanvas, textEl);
      var fullText = textEl.textContent;
      el.setAttribute("aria-label", fullText);
      textEl.setAttribute("aria-hidden", "true");
      textEl.textContent = "";
      var glyphs = [];
      fullText.split(" ").forEach(function (word, wi) {
        if (wi > 0) textEl.appendChild(document.createTextNode(" "));
        var w = document.createElement("span");
        w.className = "w";
        for (var ci = 0; ci < word.length; ci++) {
          var g = document.createElement("span");
          g.className = "g";
          g.textContent = word.charAt(ci);
          w.appendChild(g);
          glyphs.push(g);
        }
        textEl.appendChild(w);
      });
      return { el: el, hue: hue, shade: n <= 1 ? 0 : i / (n - 1), text: fullText, short: el.getAttribute("data-short") || "", glyphs: glyphs, canvas: lensCanvas, ctx: null, imgData: null, lut: null, lensOn: false, textEl: textEl, chars: fullText.length, x: 0, y: 0, vx: 0, vy: 0, r: 40, m: 1600, cruise: 26 + Math.random() * 16, tx: 0, ty: 0, pvx: 0, pvy: 0 };
    });

    // Pick the largest base font (bubble diameters follow it) at which all
    // the bubbles together fit in COVERAGE of the window, then give each
    // bubble the largest font its own text fits at, so the text size varies
    // with the bubble's size and how much it says.
    function sizeBubbles() {
      var f, total;
      for (f = MAX_FONT; f >= MIN_FONT; f -= 0.5) {
        total = 0;
        bodies.forEach(function (b) {
          var d = diameterFor(b, f);
          total += Math.PI * d * d / 4;
        });
        if (total <= W * H * COVERAGE) break;
      }
      bodies.forEach(function (b) {
        var d = diameterFor(b, f);
        b.glyphs.forEach(function (g) { g.style.transform = ""; }); // measure the flat text
        b.el.style.width = b.el.style.height = d + "px";
        var box = d * INNER;
        b.textEl.style.width = box + "px";
        b.textEl.style.lineHeight = "";
        // Largest font whose text block still fits the box's height
        // (binary search; short paragraphs may grow up to 3.2x the base size)...
        var lo = 7.5, hi = f * 3.2;
        for (var it = 0; it < 12; it++) {
          var mid = (lo + hi) / 2;
          b.textEl.style.fontSize = mid + "px";
          if (b.textEl.scrollHeight <= box) lo = mid; else hi = mid;
        }
        var fs = lo;
        b.textEl.style.fontSize = fs + "px";
        // ...then spread the lines so the block is exactly as tall as the box:
        // no empty band above or below the text.
        var natural = b.textEl.scrollHeight;
        var lines = Math.max(1, Math.round(natural / (fs * 1.2)));
        var lh = box / lines;
        b.textEl.style.lineHeight = Math.min(Math.max(lh, fs * 1.15), fs * 2.1) + "px";
        b.r = d / 2;
        b.m = b.r * b.r;
        warpBubble(b);
      });
    }

    // Bend the text as if it sat inside a glass sphere: letters near the
    // middle are magnified a little, and the further out they are the more
    // they get squeezed toward the rim (radially) and spread around it
    // (tangentially), like looking through a fish-eye lens. Each letter
    // gets one rigid transform (position, rotation, squeeze), which is
    // computed once per layout, not per frame.
    function warpBubble(b) {
      b.glyphs.forEach(function (g) { g.style.transform = ""; });
      var br = b.el.getBoundingClientRect();
      var cx = br.left + br.width / 2, cy = br.top + br.height / 2, R = br.width / 2;
      b.glyphs.forEach(function (g) {
        var gr = g.getBoundingClientRect();
        var px = gr.left + gr.width / 2 - cx, py = gr.top + gr.height / 2 - cy;
        var rho = Math.sqrt(px * px + py * py) / R;
        if (rho < 1e-3) return;
        // q: how far out the letter is, as a share of the part of the flat
        // text the bubble shows (LENS_REACH radii). Letters past the rim
        // (q > 1) are hidden; they're cut off by the bubble's edge.
        var q = rho / LENS_REACH;
        g.style.visibility = q > 1.04 ? "hidden" : "";
        var lens = lensAt(Math.min(q, 0.9999));
        var th = Math.atan2(py, px);
        var ox = Math.cos(th) * lens.out * R, oy = Math.sin(th) * lens.out * R;
        var deg = th * 180 / Math.PI;
        g.style.transform =
          "translate(" + (ox - px).toFixed(2) + "px," + (oy - py).toFixed(2) + "px) " +
          "rotate(" + deg.toFixed(2) + "deg) scale(" + lens.radial.toFixed(3) + "," + lens.tangent.toFixed(3) + ") rotate(" + (-deg).toFixed(2) + "deg)";
      });
    }
    // Lens profile. Going from the bubble's rim inward, source radius is
    // s(u) = (1-A)u + A(2/pi)asin(u) (A=0 is no warp, A=1 a full sphere);
    // we need the inverse (where a letter at source radius rho lands), which
    // is tabulated once and looked up by linear interpolation.
    var LENS_A = 0.85; // photo lens strength (used further down)
    var TEXT_LENS_A = 0.93; // text warp strength: 0 = flat, 1 = full sphere
    var LENS_FIT = 1; // output radius multiplier (1 = the lens fills the whole bubble)
    var LENS_REACH = 1.3; // flat-text radius (in bubble radii) that lands on the rim
    var lensTable = [];
    for (var li = 0; li <= 800; li++) {
      var u = li / 800 * 0.99995;
      lensTable.push([(1 - TEXT_LENS_A) * u + TEXT_LENS_A * (2 / Math.PI) * Math.asin(u), u]);
    }
    function lensAt(rho) {
      var lo = 0, hi = lensTable.length - 1;
      while (hi - lo > 1) {
        var mid = (lo + hi) >> 1;
        if (lensTable[mid][0] < rho) lo = mid; else hi = mid;
      }
      var a = lensTable[lo], c = lensTable[hi];
      var t = (rho - a[0]) / (c[0] - a[0] || 1);
      var u = a[1] + (c[1] - a[1]) * t;
      var slope = (c[1] - a[1]) / (c[0] - a[0] || 1); // du/drho
      return {
        out: u * LENS_FIT,
        radial: Math.max(0.15, slope / LENS_REACH) * LENS_FIT,
        tangent: (u / rho / LENS_REACH) * LENS_FIT
      };
    }
    // Bubble sizes: each bubble gets its own size factor (SIZE_MIN..SIZE_MAX),
    // half from how much text it holds (more text, bigger) and half chance,
    // so every visit has a real mix of big and small bubbles. Text grows
    // the bubble only gently (SIZE_EXP), so the text size inside varies too:
    // a big bubble with a short paragraph gets big type, a small bubble with
    // a long one gets small type.
    var SIZE_EXP = 0.25;
    var SIZE_MIN = 0.6, SIZE_MAX = 1.55;
    var avgChars = bodies.reduce(function (s, b) { return s + b.chars; }, 0) / Math.max(1, bodies.length);
    (function () {
      var byLen = bodies.slice().sort(function (a, b) { return a.chars - b.chars; });
      var n = byLen.length;
      byLen.forEach(function (b, i) {
        var rank = n <= 1 ? 0.5 : i / (n - 1);
        var mix = 0.5 * rank + 0.5 * Math.random();
        b.sizeK = SIZE_MIN + (SIZE_MAX - SIZE_MIN) * mix;
      });
    })();
    function diameterFor(b, f) {
      var textArea = avgChars * 0.72 * f * 1.4 * f * 1.15; // 0.72em: average width of a bold all-caps letter
      var d = Math.sqrt(textArea) / INNER * Math.pow(b.chars / avgChars, SIZE_EXP) * (b.sizeK || 1);
      d = Math.max(d, 5.5 * f, 88); // short paragraphs still get a bubble you can grab
      return Math.min(d, Math.min(W, H) * 0.85);
    }

    function clampToWindow(b) {
      if (b.x < b.r) b.x = b.r;
      if (b.x > W - b.r) b.x = Math.max(b.r, W - b.r);
      if (b.y < b.r) b.y = b.r;
      if (b.y > H - b.r) b.y = Math.max(b.r, H - b.r);
    }

    function placeBubbles() {
      var order = bodies.slice().sort(function (a, b) { return b.r - a.r; });
      var placed = [];
      order.forEach(function (b) {
        var best = null;
        for (var tries = 0; tries < 300; tries++) {
          var x = b.r + Math.random() * Math.max(1, W - 2 * b.r);
          var y = b.r + Math.random() * Math.max(1, H - 2 * b.r);
          var ok = placed.every(function (p) {
            var dx = p.x - x, dy = p.y - y, min = p.r + b.r + 6;
            return dx * dx + dy * dy >= min * min;
          });
          if (ok) { best = { x: x, y: y }; break; }
          if (!best) best = { x: x, y: y };
        }
        b.x = best.x;
        b.y = best.y;
        var ang = Math.random() * Math.PI * 2;
        var sp = reduceMotion ? 0 : b.cruise;
        b.vx = Math.cos(ang) * sp;
        b.vy = Math.sin(ang) * sp;
        placed.push(b);
      });
    }

    // Arriving from the gallery: the bubbles swell out of the middle of the
    // photo one after another and glide to wherever they actually are (the
    // physics runs underneath as normal). INTRO_MS is each bubble's flight.
    var INTRO_MS = 800, introStart = 0, introOrigin = { x: W / 2, y: H * 0.3 };
    function introDone() {
      return !introStart || performance.now() - introStart > INTRO_MS + 80 * bodies.length + 200;
    }

    function render() {
      var now = introStart ? performance.now() : 0;
      bodies.forEach(function (b, i) {
        var x = b.x, y = b.y, s = 1, op = "";
        if (introStart) {
          var k = (now - introStart - 120 - i * 80) / INTRO_MS;
          if (k < 1) {
            k = Math.max(0, k);
            var e = 1 - Math.pow(1 - k, 3);
            // ease-out-back for the swell, so it overshoots a touch
            var c1 = 1.7, kb = k - 1;
            s = 0.15 + 0.85 * (1 + (c1 + 1) * kb * kb * kb + c1 * kb * kb);
            x = introOrigin.x + (b.x - introOrigin.x) * e;
            y = introOrigin.y + (b.y - introOrigin.y) * e;
            op = Math.min(1, k * 3).toFixed(3);
          }
        }
        b.el.style.transform = "translate3d(" + (x - b.r).toFixed(2) + "px," + (y - b.r).toFixed(2) + "px,0)" + (s !== 1 ? " scale(" + s.toFixed(3) + ")" : "");
        b.el.style.opacity = op;
        if (!introStart || introDone() || s === 1) drawLens(b);
      });
      if (introStart && introDone()) introStart = 0;
    }

    // ----- seeing the photo through a bubble -----
    // While a bubble sits over the photo, its canvas shows that part of the
    // photo bent by the same glass-sphere lens as the text (magnified in
    // the middle, squeezed toward the rim, and lining up exactly with the
    // untouched photo at the rim so there is no seam). It is drawn per
    // pixel on a canvas, only for bubbles currently touching the photo.
    // If the browser won't let the page read the photo's pixels (e.g. the
    // site opened straight from disk), the effect quietly switches off.
    var photoEl = els.aboutContent.querySelector(".about-photo");
    var photoImg = photoEl && photoEl.querySelector("img");
    var LENS_SCALE = Math.min(window.devicePixelRatio || 1, 1.5);
    var photo = null;
    var photoFailed = !photoImg;

    function preparePhoto() {
      if (photoFailed || !photoImg.complete || !photoImg.naturalWidth) return;
      var r = photoEl.getBoundingClientRect();
      var w = Math.round(r.width * LENS_SCALE), h = Math.round(r.height * LENS_SCALE);
      if (!w || !h) return;
      try {
        var c = document.createElement("canvas");
        c.width = w; c.height = h;
        var cx = c.getContext("2d");
        var nw = photoImg.naturalWidth, nh = photoImg.naturalHeight;
        var sc = Math.max(w / nw, h / nh); // object-fit: cover
        cx.drawImage(photoImg, (w - nw * sc) / 2, (h - nh * sc) / 2, nw * sc, nh * sc);
        cx.getImageData(0, 0, 1, 1); // throws right here if the photo's pixels are off-limits
        photo = { left: r.left, top: r.top, cssW: r.width, cssH: r.height, canvas: c };
      } catch (err) {
        photoFailed = true;
      }
    }

    // For each pixel of a bubble's canvas: where (relative to the bubble's
    // centre, in CSS px) the lens takes its colour from.
    function buildLut(b) {
      var n = Math.max(2, Math.ceil(b.r * 2 * LENS_SCALE));
      var lx = new Float32Array(n * n), ly = new Float32Array(n * n), inside = new Uint8Array(n * n);
      for (var py = 0; py < n; py++) {
        for (var px = 0; px < n; px++) {
          var ox = (px + 0.5) / n * 2 - 1, oy = (py + 0.5) / n * 2 - 1; // -1..1 across the bubble
          var u = Math.sqrt(ox * ox + oy * oy), i = py * n + px;
          if (u >= 1) continue;
          var s = (1 - LENS_A) * u + LENS_A * (2 / Math.PI) * Math.asin(u); // source radius, in bubble radii
          var k = u > 1e-6 ? s / u : 1;
          lx[i] = ox * k * b.r;
          ly[i] = oy * k * b.r;
          inside[i] = 1;
        }
      }
      b.lut = { n: n, r: b.r, lx: lx, ly: ly, inside: inside };
      b.canvas.width = n;
      b.canvas.height = n;
      b.ctx = b.canvas.getContext("2d");
      b.imgData = b.ctx.createImageData(n, n);
    }

    // The lens looks at a small "backdrop" picture of whatever lies under
    // the bubble (the photo and any sticky notes, on the black page), drawn
    // fresh each frame on a scratch canvas, and bends that. Notes are DOM
    // text, so each one is drawn from a cached bitmap that copies its colors
    // and the position of every word.
    var patchCanvas = document.createElement("canvas");
    var patchCtx = patchCanvas.getContext("2d", { willReadFrequently: true });

    function noteBitmap(note) {
      if (note._bmp) return note._bmp;
      var w = note.offsetWidth, h = note.offsetHeight, S = LENS_SCALE;
      var c = document.createElement("canvas");
      c.width = Math.ceil(w * S);
      c.height = Math.ceil(h * S);
      var x = c.getContext("2d");
      x.scale(S, S);
      x.fillStyle = note.style.getPropertyValue("--note-color") || "#f6e58d";
      x.fillRect(0, 0, w, h);
      var cs = getComputedStyle(note);
      x.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      x.fillStyle = "#FFFFFF";
      x.textBaseline = "alphabetic";
      var asc = x.measureText("Hg").fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.95;
      // A hyphenated word wraps across lines, so one span has several line
      // boxes. Measure those on an untilted, unanimated clone (note's own
      // transform would skew the rects) and draw each piece plus its hyphen.
      var clone = null, crect = null;
      Array.prototype.forEach.call(note.querySelectorAll("span"), function (sp) {
        if (sp.getClientRects().length < 2) {
          x.fillText(sp.textContent, sp.offsetLeft, sp.offsetTop + asc);
          return;
        }
        if (!clone) {
          clone = note.cloneNode(true);
          clone.className = "about-note";
          clone.style.transform = "none";
          clone.style.animation = "none";
          clone.style.visibility = "hidden";
          clone.style.left = "0px";
          clone.style.top = "0px";
          note.parentNode.appendChild(clone);
          crect = clone.getBoundingClientRect();
        }
        var idx = Array.prototype.indexOf.call(note.querySelectorAll("span"), sp);
        var csp = clone.querySelectorAll("span")[idx];
        var tn = csp.firstChild, txt = csp.textContent, rg = document.createRange();
        var pieces = [], cur = null;
        for (var ci = 0; ci < txt.length; ci++) {
          rg.setStart(tn, ci); rg.setEnd(tn, ci + 1);
          var cr = rg.getClientRects()[0];
          if (!cr) continue;
          if (!cur || Math.abs(cr.top - cur.top) > 2) {
            cur = { top: cr.top, left: cr.left, text: "" };
            pieces.push(cur);
          }
          cur.text += txt.charAt(ci);
        }
        pieces.forEach(function (pc, pi) {
          x.fillText(pc.text + (pi < pieces.length - 1 ? "-" : ""), pc.left - crect.left, pc.top - crect.top + asc);
        });
      });
      if (clone) clone.remove();
      if (!document.fonts || document.fonts.status === "loaded") note._bmp = c; // else redo once fonts arrive
      return c;
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (notesLayer) Array.prototype.forEach.call(notesLayer.children, function (n) { n._bmp = null; });
      });
    }

    function drawLens(b) {
      if (!photo && !photoFailed) preparePhoto();
      var bl = b.x - b.r, bt = b.y - b.r, br = b.x + b.r, bb2 = b.y + b.r;
      var pr = photo ? { l: photo.left, t: photo.top, r: photo.left + photo.cssW, b: photo.top + photo.cssH }
             : photoEl ? (function (rc) { return { l: rc.left, t: rc.top, r: rc.right, b: rc.bottom }; })(photoEl.getBoundingClientRect())
             : null;
      var overPhoto = !!pr && !(br < pr.l || bl > pr.r || bb2 < pr.t || bt > pr.b);
      var over = [];
      if (notesLayer) {
        Array.prototype.forEach.call(notesLayer.children, function (n) {
          var nw = n._w, nh = n._h;
          if (n._x + nw > bl && n._x < br && n._y + nh > bt && n._y < bb2) over.push(n);
        });
      }
      // Over the photo but its pixels aren't readable (or not loaded yet):
      // no lens for this bubble rather than a wrong one.
      var usePhoto = overPhoto && !!photo;
      if ((overPhoto && !photo) || (!usePhoto && !over.length)) {
        if (b.lensOn) { b.canvas.style.display = "none"; b.lensOn = false; }
        return;
      }
      if (!b.lut || b.lut.r !== b.r) buildLut(b);
      var L = b.lut, n = L.n, out = b.imgData.data, S = n / (2 * b.r);

      // 1) paint the backdrop under the bubble
      if (patchCanvas.width !== n) { patchCanvas.width = n; patchCanvas.height = n; }
      patchCtx.setTransform(1, 0, 0, 1, 0, 0);
      patchCtx.fillStyle = "#FFFFFF";
      patchCtx.fillRect(0, 0, n, n);
      patchCtx.setTransform(S, 0, 0, S, -bl * S, -bt * S);
      if (usePhoto) patchCtx.drawImage(photo.canvas, photo.left, photo.top, photo.cssW, photo.cssH);
      over.sort(function (p, q) { return (parseInt(p.style.zIndex, 10) || 0) - (parseInt(q.style.zIndex, 10) || 0); });
      over.forEach(function (note) {
        var nw = note._w, nh = note._h;
        patchCtx.save();
        patchCtx.translate(note._x + nw / 2, note._y + nh / 2);
        patchCtx.rotate(note._tilt || 0);
        patchCtx.drawImage(noteBitmap(note), -nw / 2, -nh / 2, nw, nh);
        patchCtx.restore();
      });
      var d = patchCtx.getImageData(0, 0, n, n).data;

      // 2) bend it
      var lim = n - 1.001;
      for (var i = 0, o = 0; i < n * n; i++, o += 4) {
        if (!L.inside[i]) { out[o + 3] = 0; continue; }
        var fx = (b.r + L.lx[i]) * S, fy = (b.r + L.ly[i]) * S;
        fx = fx < 0 ? 0 : fx > lim ? lim : fx;
        fy = fy < 0 ? 0 : fy > lim ? lim : fy;
        var x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
        var p = (y0 * n + x0) * 4, q = p + n * 4;
        for (var c = 0; c < 3; c++) {
          var a = d[p + c], bq = d[p + 4 + c], cc = d[q + c], dd = d[q + 4 + c];
          out[o + c] = a + (bq - a) * tx + ((cc - a) + ((dd - cc) - (bq - a)) * tx) * ty;
        }
        out[o + 3] = 255;
      }
      b.ctx.putImageData(b.imgData, 0, 0);
      if (!b.lensOn) { b.canvas.style.display = "block"; b.lensOn = true; }
    }

    function collide() {
      for (var i = 0; i < bodies.length; i++) {
        for (var j = i + 1; j < bodies.length; j++) {
          var a = bodies[i], b = bodies[j];
          var dx = b.x - a.x, dy = b.y - a.y;
          var min = a.r + b.r;
          var d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          var dist = Math.sqrt(d2);
          var nx, ny;
          if (dist < 1e-4) { var ang = Math.random() * Math.PI * 2; nx = Math.cos(ang); ny = Math.sin(ang); dist = 0; }
          else { nx = dx / dist; ny = dy / dist; }
          var ia = a === held ? 0 : 1 / a.m;
          var ib = b === held ? 0 : 1 / b.m;
          var sum = ia + ib;
          if (sum === 0) continue;
          var overlap = min - dist;
          a.x -= nx * overlap * ia / sum; a.y -= ny * overlap * ia / sum;
          b.x += nx * overlap * ib / sum; b.y += ny * overlap * ib / sum;
          var rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rv < 0) {
            var imp = -(1 + RESTITUTION) * rv / sum;
            a.vx -= imp * ia * nx; a.vy -= imp * ia * ny;
            b.vx += imp * ib * nx; b.vy += imp * ib * ny;
          }
        }
      }
    }

    function step(dt) {
      var sub = 2, h = dt / sub;
      for (var s = 0; s < sub; s++) {
        bodies.forEach(function (b) {
          if (b === held) {
            // Follow the pointer; its velocity (for shoving others / the
            // throw on release) is derived from how far it moved.
            var nvx = (b.tx - b.x) / h, nvy = (b.ty - b.y) / h;
            b.vx = b.vx * 0.5 + nvx * 0.5;
            b.vy = b.vy * 0.5 + nvy * 0.5;
            b.x = b.tx; b.y = b.ty;
            return;
          }
          // Ease the speed back toward a slow cruise (so a throw settles
          // down after a couple of seconds) and let the heading wander a
          // little so the drift never looks mechanical.
          var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
          var target = reduceMotion ? 0 : b.cruise;
          if (sp < 0.5 && target > 0) {
            var a0 = Math.random() * Math.PI * 2;
            b.vx = Math.cos(a0) * target; b.vy = Math.sin(a0) * target;
            sp = target;
          }
          if (sp > 0) {
            var rate = reduceMotion ? 1.6 : 0.5;
            var ns = sp + (target - sp) * (1 - Math.exp(-rate * h));
            var turn = reduceMotion ? 0 : (Math.random() - 0.5) * 1.2 * h;
            var cos = Math.cos(turn), sin = Math.sin(turn);
            var ux = (b.vx * cos - b.vy * sin) / sp, uy = (b.vx * sin + b.vy * cos) / sp;
            b.vx = ux * ns; b.vy = uy * ns;
          }
          b.x += b.vx * h;
          b.y += b.vy * h;
          // Window edges: reflect.
          if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * RESTITUTION; }
          else if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * RESTITUTION; }
          if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * RESTITUTION; }
          else if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * RESTITUTION; }
        });
        collide();
        collide();
        bodies.forEach(function (b) { if (b !== held) clampToWindow(b); });
      }
    }

    function frame(t) {
      rafId = requestAnimationFrame(frame);
      var dt = lastT ? Math.min((t - lastT) / 1000, 1 / 30) : 1 / 60;
      lastT = t;
      if (dt <= 0) return;
      step(dt);
      render();
    }

    // ----- dragging -----
    var lastDown = { b: null, t: 0, x: 0, y: 0 };
    function onDown(e) {
      var el = e.target.closest && e.target.closest(".about-bubble");
      if (!el || held) return;
      var b = bodies.filter(function (x) { return x.el === el; })[0];
      if (!b) return;
      e.preventDefault();
      // Second press on the same bubble within ~0.4s and about the same
      // spot = double click / double tap: pop it.
      if (lastDown.b === b && e.timeStamp - lastDown.t < 400 &&
          Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < 16) {
        lastDown = { b: null, t: 0, x: 0, y: 0 };
        popBubble(b);
        return;
      }
      lastDown = { b: b, t: e.timeStamp, x: e.clientX, y: e.clientY };
      held = b;
      b.grabDX = e.clientX - b.x;
      b.grabDY = e.clientY - b.y;
      b.tx = b.x; b.ty = b.y;
      b.vx = b.vy = 0;
      b.lastMoveT = e.timeStamp;
      b.samples = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
      el.classList.add("is-held");
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    }
    function onMove(e) {
      if (!held || !held.el.hasPointerCapture || !held.el.hasPointerCapture(e.pointerId)) return;
      held.tx = Math.min(Math.max(e.clientX - held.grabDX, held.r), Math.max(held.r, W - held.r));
      held.ty = Math.min(Math.max(e.clientY - held.grabDY, held.r), Math.max(held.r, H - held.r));
      held.lastMoveT = e.timeStamp;
      held.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
      if (held.samples.length > 12) held.samples.shift();
    }
    function onUp(e) {
      if (!held) return;
      var b = held;
      held = null;
      b.el.classList.remove("is-held");
      // Throw velocity comes from the pointer's last ~120ms of travel (not
      // from the bubble's own smoothed speed, which dips between events).
      // If the pointer sat still before release, don't fling it.
      var recent = b.samples.filter(function (s) { return e.timeStamp - s.t <= 120; });
      var vx = 0, vy = 0;
      if (recent.length >= 2 && e.timeStamp - b.lastMoveT <= 90) {
        var first = recent[0], last = recent[recent.length - 1];
        var span = (last.t - first.t) / 1000;
        if (span > 0.004) { vx = (last.x - first.x) / span; vy = (last.y - first.y) / span; }
      }
      var sp = Math.sqrt(vx * vx + vy * vy), MAX = 900;
      if (sp > MAX) { vx *= MAX / sp; vy *= MAX / sp; }
      b.vx = vx;
      b.vy = vy;
    }
    layer.addEventListener("pointerdown", onDown);
    layer.addEventListener("pointermove", onMove);
    layer.addEventListener("pointerup", onUp);
    layer.addEventListener("pointercancel", onUp);

    // ----- popping: a double click bursts the bubble and leaves a sticky
    // note with the paragraph, flat and readable. Notes sit in their own
    // layer (under the bubbles) and can be dragged around the window.
    var notesLayer = els.aboutContent.querySelector(".about-notes");
    // Thin lines (one per note, in the note's colour) tie each sticky note
    // back to the photo. Each line is its own SVG in the notes layer, one
    // z-level under its note, so it passes over the notes that are below its
    // note and under the ones above it.
    var SVGNS = "http://www.w3.org/2000/svg";
    function updateNoteLine(note) {
      var ln = note._line;
      if (!ln || !photoEl) return;
      var pr = photoEl.getBoundingClientRect();
      var ncx = note._x + note._w / 2, ncy = note._y + note._h / 2;
      // No line while the note's centre sits on the photo itself.
      if (!pr.width || (ncx > pr.left && ncx < pr.right && ncy > pr.top && ncy < pr.bottom)) {
        ln.style.display = "none";
        return;
      }
      var dx = (pr.left + pr.width / 2) - ncx, dy = (pr.top + pr.height / 2) - ncy;
      // From the note's centre (the note covers its own end of the line) to
      // the point where the line meets the photo's edge.
      var tx = dx > 0 ? (pr.left - ncx) / dx : dx < 0 ? (pr.right - ncx) / dx : -Infinity;
      var ty = dy > 0 ? (pr.top - ncy) / dy : dy < 0 ? (pr.bottom - ncy) / dy : -Infinity;
      var t = Math.max(tx, ty, 0);
      ln.style.display = "";
      ln.setAttribute("x1", ncx.toFixed(1));
      ln.setAttribute("y1", ncy.toFixed(1));
      ln.setAttribute("x2", (ncx + dx * t).toFixed(1));
      ln.setAttribute("y2", (ncy + dy * t).toFixed(1));
    }
    var noteZ = 1;
    var dragNote = null;
    var NOTE_TOP_MARGIN = 64; // keep notes clear of the nav strip when they fit

    function popBubble(b, noNote) {
      var i = bodies.indexOf(b);
      if (i === -1) return;
      bodies.splice(i, 1);
      if (held === b) held = null;
      var x = b.x, y = b.y, r = b.r;
      b.el.style.setProperty("--px", (x - r).toFixed(1) + "px");
      b.el.style.setProperty("--py", (y - r).toFixed(1) + "px");
      b.el.classList.remove("is-held");
      b.el.style.transform = ""; // the .is-popping CSS takes over positioning
      if (reduceMotion) {
        b.el.remove();
      } else {
        b.el.classList.add("is-popping");
        setTimeout(function () { b.el.remove(); }, 260);
        // a ring of little droplets flying outward
        var color = b.el.style.getPropertyValue("--bubble-color");
        for (var k = 0; k < 14; k++) {
          var th = (k / 14) * Math.PI * 2 + Math.random() * 0.4;
          var dist = 28 + Math.random() * 46;
          var bit = document.createElement("span");
          bit.className = "about-pop-bit";
          bit.style.setProperty("--bubble-color", color);
          bit.style.setProperty("--s", (4 + Math.random() * 7).toFixed(1) + "px");
          bit.style.setProperty("--cx", (x + Math.cos(th) * r).toFixed(1) + "px");
          bit.style.setProperty("--cy", (y + Math.sin(th) * r).toFixed(1) + "px");
          bit.style.setProperty("--dx", (Math.cos(th) * dist).toFixed(1) + "px");
          bit.style.setProperty("--dy", (Math.sin(th) * dist).toFixed(1) + "px");
          layer.appendChild(bit);
          setTimeout((function (el) { return function () { el.remove(); }; })(bit), 600);
        }
      }
      if (notesLayer && !noNote) spawnNote(b, x, y);
      // First pop: the speech bubble has done its job (they get it now), so fade it out.
      var hintEl = els.aboutContent.querySelector(".about-hint");
      if (hintEl) hintEl.classList.add("is-gone");
    }

    function clampNote(note, x, y) {
      var w = note.offsetWidth, h = note.offsetHeight;
      note._w = w; note._h = h; // cached: drawLens reads these every frame
      var minY = (H - h - 8 >= NOTE_TOP_MARGIN) ? NOTE_TOP_MARGIN : 8;
      note._x = Math.min(Math.max(x, 8), Math.max(8, W - w - 8));
      note._y = Math.min(Math.max(y, minY), Math.max(minY, H - h - 8));
      note.style.left = note._x + "px";
      note.style.top = note._y + "px";
      updateNoteLine(note);
    }

    function spawnNote(b, x, y) {
      var note = document.createElement("div");
      note.className = "about-note";
      // One span per word (so the lens can copy where each word sits).
      // The last words are joined by non-breaking spaces so the final line
      // is never a single stray word (an "orphan"): two words, or three
      // when the last two are short.
      var noteText = (W < 600 && b.short) ? b.short : b.text;
      var noteWords = noteText.split(" ");
      var glue = noteWords.length;
      if (glue >= 3) {
        glue = noteWords.length - 2;
        if (noteWords[noteWords.length - 1].length + noteWords[noteWords.length - 2].length < 11 && noteWords.length >= 4) glue--;
      }
      noteWords.forEach(function (word, wi) {
        if (wi > 0) note.appendChild(document.createTextNode(wi > glue ? "\u00a0" : " "));
        var sp = document.createElement("span");
        sp.textContent = word;
        note.appendChild(sp);
      });
      // Notes run from the accent blue (lightest) to a deeper blue, one
      // step per bubble: the accent mixed with up to NOTE_DARKEST of the ink
      // colour. Worked out as a real hex value so the lens bitmap and the
      // connecting line can use it too.
      note.style.setProperty("--note-color", noteShade(b.shade));
      var tiltDeg = (Math.random() - 0.5) * 6;
      note._tilt = tiltDeg * Math.PI / 180;
      note.style.setProperty("--tilt", tiltDeg.toFixed(1) + "deg");
      // Width follows the length of the text, so a long note is roomy rather
      // than a tall thin strip and a short one stays compact. Never wider
      // than the screen allows.
      var nChars = noteText.length;
      var noteW = W < 600 ? 140 + nChars * 0.35 : 220 + nChars * 0.45;
      noteW = Math.max(W < 600 ? 150 : 250, Math.min(W < 600 ? 200 : 360, noteW));
      note.style.width = Math.min(noteW, W - 32) + "px";
      note.style.zIndex = (noteZ += 2);
      if (!reduceMotion) note.classList.add("is-new");
      notesLayer.appendChild(note);
      var lsvg = document.createElementNS(SVGNS, "svg");
      lsvg.setAttribute("class", "about-line-svg");
      lsvg.setAttribute("aria-hidden", "true");
      lsvg.style.zIndex = noteZ - 1;
      var ln = document.createElementNS(SVGNS, "line");
      ln.setAttribute("class", "about-line");
      ln.style.stroke = note.style.getPropertyValue("--note-color");
      lsvg.appendChild(ln);
      notesLayer.insertBefore(lsvg, note);
      note._line = ln;
      note._lineSvg = lsvg;
      clampNote(note, x - note.offsetWidth / 2, y - note.offsetHeight / 2);
    }

    function onNoteDown(e) {
      var note = e.target.closest && e.target.closest(".about-note");
      if (!note || dragNote) return;
      e.preventDefault();
      dragNote = note;
      note._gx = e.clientX - note._x;
      note._gy = e.clientY - note._y;
      note.style.zIndex = (noteZ += 2);
      if (note._lineSvg) note._lineSvg.style.zIndex = noteZ - 1;
      note.classList.remove("is-new");
      note.classList.add("is-dragging");
      try { note.setPointerCapture(e.pointerId); } catch (err) {}
    }
    function onNoteMove(e) {
      if (!dragNote) return;
      clampNote(dragNote, e.clientX - dragNote._gx, e.clientY - dragNote._gy);
    }
    function onNoteUp() {
      if (!dragNote) return;
      dragNote.classList.remove("is-dragging");
      dragNote = null;
    }
    if (notesLayer) {
      notesLayer.addEventListener("pointerdown", onNoteDown);
      notesLayer.addEventListener("pointermove", onNoteMove);
      notesLayer.addEventListener("pointerup", onNoteUp);
      notesLayer.addEventListener("pointercancel", onNoteUp);
    }

    // ----- resize -----
    var resizeQueued = false;
    // The hint is a speech bubble coming out of the photo: centred under it
    // (phones and desktop alike), tucked up so it overlaps the photo's bottom
    // edge, with its tail pointing up into the photo. It's on one line; on a
    // very narrow screen it just stays inside the viewport edges.
    var hintEl = els.aboutContent.querySelector(".about-hint");
    var HINT_OVERLAP = 12; // px of the bubble that sit over the photo
    function positionHint() {
      if (!hintEl || !photoEl) return;
      var pr = photoEl.getBoundingClientRect();
      if (!pr.width) return;
      var vw = window.innerWidth, edge = vw <= 600 ? 24 : 10;
      hintEl.classList.add("is-below");
      var bw = hintEl.offsetWidth;
      var cx = pr.left + pr.width / 2;
      var bx = Math.max(edge, Math.min(vw - bw - edge, cx - bw / 2));
      hintEl.style.left = bx + "px";
      hintEl.style.top = (pr.bottom - HINT_OVERLAP) + "px";
      hintEl.style.setProperty("--tail-x", Math.max(16, Math.min(bw - 16, cx - bx)) + "px");
    }

    function onResize() {
      if (resizeQueued) return;
      resizeQueued = true;
      requestAnimationFrame(function () {
        resizeQueued = false;
        var ow = W, oh = H;
        W = layer.clientWidth;
        H = layer.clientHeight;
        if (!W || !H) return;
        photo = null; // its position/size changed; re-read lazily
        positionHint();
        sizeBubbles();
        bodies.forEach(function (b) {
          b.x *= W / ow; b.y *= H / oh;
          clampToWindow(b);
          b.tx = b.x; b.ty = b.y;
        });
        collide(); collide();
        bodies.forEach(clampToWindow);
        if (notesLayer) Array.prototype.forEach.call(notesLayer.children, function (n) { if (n._lineSvg) clampNote(n, n._x, n._y); });
        render();
      });
    }
    window.addEventListener("resize", onResize);

    sizeBubbles();
    placeBubbles();
    if (intro && !reduceMotion) {
      var pr = photoEl && photoEl.getBoundingClientRect();
      if (pr && pr.width) introOrigin = { x: pr.left + pr.width / 2, y: pr.top + pr.height / 2 };
      introStart = performance.now();
    }
    if (hintEl) {
      // Appears once the bubbles have settled in (later when they're flying out of the photo).
      hintEl.style.setProperty("--hint-delay", (introStart ? 1.5 : 0.6) + "s");
      positionHint();
      // The bubble is centred using its own width, which changes when the web
      // font arrives, so centre it again then.
      if (document.fonts) {
        if (document.fonts.ready) document.fonts.ready.then(positionHint);
        if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", positionHint);
      }
    }
    render();
    rafId = requestAnimationFrame(frame);

    aboutBubbles = {
      // Leaving the page: pop every bubble (no sticky notes left behind).
      popAll: function () {
        bodies.slice().forEach(function (b) { popBubble(b, true); });
      },
      stop: function () {
        cancelAnimationFrame(rafId);
        window.removeEventListener("resize", onResize);
        layer.removeEventListener("pointerdown", onDown);
        layer.removeEventListener("pointermove", onMove);
        layer.removeEventListener("pointerup", onUp);
        layer.removeEventListener("pointercancel", onUp);
        if (notesLayer) {
          notesLayer.removeEventListener("pointerdown", onNoteDown);
          notesLayer.removeEventListener("pointermove", onNoteMove);
          notesLayer.removeEventListener("pointerup", onNoteUp);
          notesLayer.removeEventListener("pointercancel", onNoteUp);
        }
      }
    };
  }

  function renderAbout() {
    var site = DATA.site;
    els.aboutContent.innerHTML = "";

    var layout = document.createElement("div");
    layout.className = "about-layout";

    // Left: photo. (The name used to sit under it; on this page it now
    // lives up in the nav instead — see the body.is-about rules in
    // style.css.)
    var left = document.createElement("div");
    left.className = "about-left";

    var photoWrap = document.createElement("div");
    photoWrap.className = "about-photo";
    if (site.photo) {
      var photoImg = document.createElement("img");
      photoImg.src = site.photo;
      photoImg.alt = site.name ? site.name : "";
      photoWrap.appendChild(photoImg);
    } else {
      photoWrap.classList.add("is-empty");
      photoWrap.textContent = "Add a photo via admin.html";
    }
    left.appendChild(photoWrap);

    layout.appendChild(left);

    // The bio is no longer a text column: startAboutBubbles() (below)
    // turns each paragraph into a floating, draggable bubble inside this
    // fixed full-window layer. (No email here — the Contact menu in the
    // nav already covers that.)
    var bubbleLayer = document.createElement("div");
    bubbleLayer.className = "about-bubbles";
    bubbleLayer.setAttribute("role", "list");
    // Optional shorter wording for the sticky notes on phones: one paragraph
    // per bubble, in the same order (site.aboutShort, set in admin).
    var shortParas = (site.aboutShort || "").split(/\n\s*\n/).map(function (t) { return t.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    var paraIdx = 0;
    (site.about || "").split(/\n\s*\n/).forEach(function (para) {
      para = para.replace(/\s+/g, " ").trim();
      if (!para) return;
      var bubble = document.createElement("div");
      bubble.className = "about-bubble";
      if (shortParas[paraIdx]) bubble.setAttribute("data-short", shortParas[paraIdx]);
      paraIdx++;
      bubble.setAttribute("role", "listitem");
      var text = document.createElement("div");
      text.className = "about-bubble-text";
      text.textContent = para;
      bubble.appendChild(text);
      bubbleLayer.appendChild(bubble);
    });
    // Sticky notes left by popped bubbles live in their own layer, under
    // the bubbles (see startAboutBubbles).
    var notesLayer = document.createElement("div");
    notesLayer.className = "about-notes";
    els.aboutContent.appendChild(notesLayer);
    var hint = document.createElement("p");
    hint.className = "about-hint";
    var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    hint.textContent = coarse ? "double tap a bubble to pop it" : "double click a bubble to pop it";
    els.aboutContent.appendChild(hint);
    els.aboutContent.appendChild(bubbleLayer);

    els.aboutContent.appendChild(layout);
  }

  /* ---------- project detail ---------- */

  function renderProject(id) {
    var project = findProject(id);
    if (!project) {
      location.hash = "#";
      return false;
    }

    els.projectTitle.textContent = project.title || "";

    els.projectMeta.innerHTML = "";
    sortByCategoryOrder(project.categories || []).forEach(function (cat) {
      els.projectMeta.appendChild(buildTagPill(cat));
    });
    [project.year, project.client].forEach(function (bit) {
      if (!bit) return;
      var span = document.createElement("span");
      span.textContent = bit;
      els.projectMeta.appendChild(span);
    });

    els.projectDescription.textContent = project.description || "";
    // On phones the description is split: its first paragraph stays up here
    // under the title, the others are placed between the images further
    // down (see renderProjectMedia). Both versions exist in the page and
    // css shows the right one for the screen size.
    if (els.projectDescriptionFirst) els.projectDescriptionFirst.textContent = descriptionParagraphs(project.description)[0] || "";
    // New project: the text column starts at its top again.
    var sideEl = document.querySelector(".project-sidebar");
    if (sideEl) sideEl.scrollTop = 0;
    updateSidebarFade();

    if (project.website) {
      els.projectLink.href = project.website;
      els.projectLink.hidden = false;
    } else {
      els.projectLink.hidden = true;
      els.projectLink.removeAttribute("href");
    }

    var media = project.media || [];

    els.projectMedia.innerHTML = "";
    els.projectMedia.classList.toggle("has-outline", !!project.outline);
    renderProjectMedia(media, project);

    // Points to whatever's next going down the same date-ordered list
    // the gallery itself uses (sortedProjects — newest year first, then
    // manual order within a year), wrapping back to the first project
    // after the last one. Hidden entirely when there's nothing else to
    // link to.
    if (els.nextProject) {
      var order = sortedProjects();
      if (order.length > 1) {
        var currentIndex = 0;
        for (var i = 0; i < order.length; i++) {
          if (order[i].id === project.id) { currentIndex = i; break; }
        }
        var next = order[(currentIndex + 1) % order.length];
        els.nextProject.href = "#p/" + encodeURIComponent(next.id);
        els.nextProjectTitle.textContent = next.title || "Untitled";
        els.nextProject.hidden = false;
      } else {
        els.nextProject.hidden = true;
      }
    }

    return true;
  }

  /* On wide screens the project's text column scrolls on its own (see
     .project-sidebar in css) so a long description can be read while the
     images stay where they are. A soft fade at the top/bottom edge shows
     there is more to scroll; the scrollbar itself is hidden. */
  function updateSidebarFade() {
    var side = document.querySelector(".project-sidebar");
    if (!side) return;
    var max = side.scrollHeight - side.clientHeight;
    side.classList.toggle("fade-bottom", max > 2 && side.scrollTop < max - 2);
    side.classList.toggle("fade-top", max > 2 && side.scrollTop > 2);
  }
  (function () {
    var side = document.querySelector(".project-sidebar");
    if (side) side.addEventListener("scroll", updateSidebarFade, { passive: true });
    window.addEventListener("resize", updateSidebarFade);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateSidebarFade);
  })();

  /* ---------- gallery -> project: the thumbnail flies into place ----------
     Clicking a gallery card remembers where its thumbnail sits on screen.
     When the project page opens, a copy of that thumbnail is laid exactly
     over the original and glides to where the project's first image sits,
     while the rest of the page fades in around it; then the real image
     takes over. Skipped for reduced motion, modified clicks, thumbnails
     that aren't ready to copy, or when the first image never shows up. */

  var heroPending = null; // { id, rect, kind, src, video, t } set by a gallery click
  var heroState = null;   // the flight in progress

  function cancelHero() {
    if (!heroState) return;
    cancelAnimationFrame(heroState.raf);
    clearTimeout(heroState.timer);
    if (heroState.anim) heroState.anim.cancel();
    heroState.clone.remove();
    if (heroState.target) heroState.target.style.visibility = "";
    heroState.view.classList.remove("is-hero-entering");
    heroState = null;
  }

  function rememberHero(e) {
    heroPending = null;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var card = e.target.closest && e.target.closest(".project-card");
    if (!card) return;
    var el = card.querySelector(".project-image img, .project-image video");
    if (!el) return;
    // The frame, not the image: on hover the image is zoomed past its edges.
    var r = (el.closest(".project-frame") || el).getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    var id = decodeURIComponent((card.getAttribute("href") || "").replace(/^#p\//, ""));
    heroPending = {
      id: id,
      rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      kind: el.tagName === "VIDEO" ? "video" : "img",
      src: el.currentSrc || el.src,
      video: el.tagName === "VIDEO" ? el : null,
      t: Date.now()
    };
  }

  function makeHeroClone(pt) {
    var clone;
    if (pt.kind === "img") {
      clone = document.createElement("img");
      clone.src = pt.src;
      clone.alt = "";
    } else {
      // A video can't be duplicated mid-play; copy its current frame.
      var v = pt.video;
      if (!v || v.readyState < 2 || !v.videoWidth) return null;
      clone = document.createElement("canvas");
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      clone.width = Math.round(pt.rect.width * dpr);
      clone.height = Math.round(pt.rect.height * dpr);
      try {
        clone.getContext("2d").drawImage(v, 0, 0, clone.width, clone.height);
      } catch (err) {
        return null;
      }
    }
    clone.className = "hero-clone";
    clone.style.left = pt.rect.left + "px";
    clone.style.top = pt.rect.top + "px";
    clone.style.width = pt.rect.width + "px";
    clone.style.height = pt.rect.height + "px";
    return clone;
  }

  function runHero(id) {
    var pt = heroPending;
    heroPending = null;
    if (!pt || pt.id !== id || Date.now() - pt.t > 2000) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var clone = makeHeroClone(pt);
    if (!clone) return;

    // The page smooth-scrolls to the top on navigation (see showView); the
    // target has to be measured at its final position, so jump there now.
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });

    document.body.appendChild(clone);
    els.project.classList.add("is-hero-entering");
    var state = { clone: clone, target: null, raf: 0, timer: 0, anim: null, view: els.project };
    heroState = state;
    var started = performance.now();

    function finish() {
      if (heroState !== state) return;
      clone.remove();
      if (state.target) state.target.style.visibility = "";
      els.project.classList.remove("is-hero-entering");
      heroState = null;
    }

    function poll() {
      if (heroState !== state) return;
      var target = els.projectMedia.querySelector("img, video");
      if (window.scrollY !== 0) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      var r = target && target.getBoundingClientRect();
      if (r && r.width > 0 && r.height > 0) {
        state.target = target;
        target.style.visibility = "hidden";
        state.anim = clone.animate(
          [
            { left: pt.rect.left + "px", top: pt.rect.top + "px", width: pt.rect.width + "px", height: pt.rect.height + "px" },
            { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }
          ],
          { duration: 650, easing: "cubic-bezier(0.22, 0.8, 0.25, 1)", fill: "forwards" }
        );
        state.anim.onfinish = finish;
        state.anim.oncancel = finish;
        return;
      }
      if (performance.now() - started > 1800) {
        // The first image never appeared: let the copy fade away instead.
        state.anim = clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" });
        state.anim.onfinish = finish;
        return;
      }
      state.raf = requestAnimationFrame(poll);
    }
    poll();
  }


  /* ---------- project -> gallery: the first image shrinks back ----------
     The reverse trip. When the project page is left for the gallery, the
     first image is copied just before the page is swapped, and the copy
     glides down onto that project's thumbnail in the freshly built
     gallery. The landing spot is re-read every frame, because the
     gallery's thumbnails are still loading and can nudge the layout. */

  var currentProjectId = null; // the project being shown, if any
  var heroReturn = null;       // { id, clone, rect } captured on the way out

  function captureReturnHero() {
    var id = currentProjectId;
    currentProjectId = null;
    heroReturn = null;
    if (!id || els.project.hidden) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var el = els.projectMedia.querySelector("img, video");
    if (!el) return;
    if (el.tagName === "IMG" && !(el.complete && el.naturalWidth)) return;
    var r = el.getBoundingClientRect();
    // Only worth flying if the image is actually on screen.
    if (r.width < 2 || r.height < 2 || r.bottom < 60 || r.top > window.innerHeight - 60) return;
    var pt = {
      rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      kind: el.tagName === "VIDEO" ? "video" : "img",
      src: el.currentSrc || el.src,
      video: el.tagName === "VIDEO" ? el : null
    };
    var clone = makeHeroClone(pt);
    if (!clone) return;
    heroReturn = { id: id, clone: clone, rect: pt.rect, t: Date.now() };
  }

  function runHeroReturn() {
    var pt = heroReturn;
    heroReturn = null;
    if (!pt) return;
    var clone = pt.clone;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });

    var card = null;
    Array.prototype.forEach.call(els.list.querySelectorAll(".project-card"), function (c) {
      var cid = decodeURIComponent((c.getAttribute("href") || "").replace(/^#p\//, ""));
      if (cid === pt.id) card = c;
    });
    var target = card && !card.hidden && card.querySelector(".project-image img, .project-image video");
    if (!target) return;
    // Lazy thumbnails below the fold wouldn't load otherwise.
    if (target.tagName === "IMG") target.loading = "eager";

    document.body.appendChild(clone);
    els.home.classList.add("is-hero-entering");
    var state = { clone: clone, target: target, raf: 0, timer: 0, anim: null, view: els.home };
    heroState = state;
    target.style.visibility = "hidden";
    var started = performance.now();
    var flightStart = 0, scrolled = false, DURATION = 650;

    function finish() {
      if (heroState !== state) return;
      clone.remove();
      target.style.visibility = "";
      els.home.classList.remove("is-hero-entering");
      heroState = null;
    }

    function place(r) {
      clone.style.left = r.left + "px";
      clone.style.top = r.top + "px";
      clone.style.width = r.width + "px";
      clone.style.height = r.height + "px";
    }

    function tick(now) {
      if (heroState !== state) return;
      var r = target.getBoundingClientRect();
      var ready = r.width > 2 && r.height > 2 && (target.tagName !== "IMG" || target.complete);
      if (!ready) {
        if (now - started > 1800) {
          state.anim = clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" });
          state.anim.onfinish = finish;
          return;
        }
        state.raf = requestAnimationFrame(tick);
        return;
      }
      if (!scrolled) {
        scrolled = true;
        if (r.top < 70 || r.bottom > window.innerHeight - 20) {
          target.scrollIntoView({ block: "center", behavior: "instant" });
          r = target.getBoundingClientRect();
        }
      }
      if (!flightStart) flightStart = now;
      var t = Math.min(1, (now - flightStart) / DURATION);
      var e = 1 - Math.pow(1 - t, 3.2);
      var a = pt.rect;
      place({
        left: a.left + (r.left - a.left) * e,
        top: a.top + (r.top - a.top) * e,
        width: a.width + (r.width - a.width) * e,
        height: a.height + (r.height - a.height) * e
      });
      if (t >= 1) { finish(); return; }
      state.raf = requestAnimationFrame(tick);
    }
    state.raf = requestAnimationFrame(tick);
  }

  /* ---------- lightbox ---------- */
  /* A simple zoomed-in viewer for a project's media, with a carousel
     when there's more than one item. Shown via the .is-open class
     rather than the [hidden] attribute (see the contact-menu note
     above — the same display-override risk applies here). */

  var lightboxMedia = [];
  var lightboxIndex = 0;

  function openLightbox(media, index) {
    lightboxMedia = media;
    lightboxIndex = index;
    renderLightboxItem();
    els.lightbox.classList.add("is-open");
    document.addEventListener("keydown", onLightboxKeydown);
  }

  function closeLightbox() {
    els.lightbox.classList.remove("is-open");
    els.lightboxStage.innerHTML = ""; // stop any playing video
    document.removeEventListener("keydown", onLightboxKeydown);
  }

  function showLightboxIndex(newIndex, dir) {
    var n = lightboxMedia.length;
    lightboxIndex = (newIndex + n) % n;
    renderLightboxItem();
    // After a swipe the new item slides in from the side it was swiped toward.
    if (dir && !prefersReducedMotion()) {
      var st = els.lightboxStage;
      st.classList.remove("is-sliding-next", "is-sliding-prev");
      void st.offsetWidth; // restart the animation
      st.classList.add(dir === "next" ? "is-sliding-next" : "is-sliding-prev");
    }
  }

  function renderLightboxItem() {
    var item = lightboxMedia[lightboxIndex];
    els.lightboxStage.innerHTML = "";
    var el;
    if (item.type === "video") {
      el = document.createElement("video");
      el.src = item.src;
      if (item.poster) el.poster = item.poster;
      el.controls = true;
      el.playsInline = true;
      el.autoplay = true;
    } else {
      el = document.createElement("img");
      el.src = item.src;
      el.alt = item.caption || "";
    }
    els.lightboxStage.appendChild(el);

    var multiple = lightboxMedia.length > 1;
    els.lightboxPrev.hidden = !multiple;
    els.lightboxNext.hidden = !multiple;
    els.lightboxCounter.hidden = !multiple;
    if (multiple) {
      els.lightboxCounter.textContent = (lightboxIndex + 1) + " / " + lightboxMedia.length;
    }
  }

  function onLightboxKeydown(e) {
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") showLightboxIndex(lightboxIndex - 1);
    else if (e.key === "ArrowRight") showLightboxIndex(lightboxIndex + 1);
  }

  function setUpLightbox() {
    if (!els.lightbox) return;
    els.lightboxClose.addEventListener("click", closeLightbox);
    els.lightboxPrev.addEventListener("click", function () { showLightboxIndex(lightboxIndex - 1); });
    els.lightboxNext.addEventListener("click", function () { showLightboxIndex(lightboxIndex + 1); });
    // Click the dark backdrop (not the stage or its media/controls) to close.
    els.lightbox.addEventListener("click", function (e) {
      if (e.target === els.lightbox) closeLightbox();
    });
    els.lightboxStage.addEventListener("animationend", function () {
      els.lightboxStage.classList.remove("is-sliding-next", "is-sliding-prev");
    });

    // Touch: swipe left for the next item, right for the previous one. (On
    // phones the arrow buttons are hidden, see style.css, so this is how you
    // move through the zoomed-in media.)
    var swipe = null;
    els.lightbox.addEventListener("touchstart", function (e) {
      swipe = null;
      if (e.touches.length !== 1 || lightboxMedia.length < 2) return;
      // Pinched in? Then a sideways drag is panning the image, not a swipe.
      if (window.visualViewport && window.visualViewport.scale > 1.05) return;
      var t = e.touches[0];
      // Leave a video's own control bar alone (scrubbing, volume).
      if (e.target && e.target.tagName === "VIDEO") {
        var r = e.target.getBoundingClientRect();
        if (t.clientY > r.bottom - 56) return;
      }
      swipe = { x: t.clientX, y: t.clientY, t: Date.now() };
    }, { passive: true });
    els.lightbox.addEventListener("touchmove", function (e) {
      if (e.touches.length > 1) swipe = null;
    }, { passive: true });
    els.lightbox.addEventListener("touchend", function (e) {
      if (!swipe) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - swipe.x, dy = t.clientY - swipe.y, dt = Date.now() - swipe.t;
      swipe = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5 || dt > 800) return;
      showLightboxIndex(lightboxIndex + (dx < 0 ? 1 : -1), dx < 0 ? "next" : "prev");
    }, { passive: true });

    // Trackpad: a two-finger swipe sideways arrives as wheel events with a
    // horizontal delta. Swiping left (deltaX > 0 with natural scrolling) goes
    // to the next item and right to the previous one, like the touch swipe.
    // One swipe = one step: after it fires, the rest of the gesture (including
    // the momentum tail) is ignored until a fresh swipe starts or the events stop.
    var wheelAcc = 0, wheelLocked = false, wheelLastAbs = 0, wheelIdle = null, wheelActive = false;
    els.lightbox.addEventListener("wheel", function (e) {
      if (e.ctrlKey) return; // pinch-zoom on a trackpad, not a swipe
      if (lightboxMedia.length < 2) return;
      var dx = e.deltaX, dy = e.deltaY;
      // Mostly vertical: not ours. (Inside a sideways gesture, its faint tail still counts.)
      if (Math.abs(dx) <= Math.abs(dy) * 1.2 && !(wheelActive && Math.abs(dx) >= Math.abs(dy))) { wheelAcc = 0; return; }
      // Keep the browser's own swipe-to-go-back gesture from firing.
      e.preventDefault();
      var abs = Math.abs(dx);
      if (wheelLocked && (abs > wheelLastAbs * 1.5 + 10 || (wheelAcc !== 0 && (dx > 0) !== (wheelAcc > 0)))) {
        // Delta jumped back up (or reversed): the fingers started a new swipe.
        wheelLocked = false;
        wheelAcc = 0;
      }
      wheelLastAbs = abs;
      clearTimeout(wheelIdle);
      wheelActive = true;
      wheelIdle = setTimeout(function () { wheelAcc = 0; wheelLocked = false; wheelLastAbs = 0; wheelActive = false; }, 160);
      if (wheelLocked) return;
      if (wheelAcc !== 0 && (dx > 0) !== (wheelAcc > 0)) wheelAcc = 0;
      wheelAcc += dx;
      if (Math.abs(wheelAcc) < 60) return;
      var next = wheelAcc > 0;
      wheelLocked = true;
      wheelAcc = dx; // remembers the swipe's direction for the reversal check above
      showLightboxIndex(lightboxIndex + (next ? 1 : -1), next ? "next" : "prev");
    }, { passive: false });
  }

  /* ---------- custom cursor ---------- */
  /* A single four-pointed star outline tracks the mouse exactly — no
     easing/lag, replacing the native pointer. (Earlier this was a
     small dot plus a separate, slower-following star; the dot is gone
     and the star itself now plays that precise-pointer role.) Only
     wired up on a real mouse/trackpad (matchMedia check below) — touch
     devices never get the mousemove listener at all, so there's no
     risk of a ghost cursor flashing in from a tap. No trail. */
  function setUpCustomCursor() {
    if (!els.cursorStar) return;
    if (!window.matchMedia || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    var star = els.cursorStar;

    document.addEventListener("mousemove", function (e) {
      var x = e.clientX;
      var y = e.clientY;
      star.style.left = x + "px";
      star.style.top = y + "px";
      star.classList.add("is-visible");
    });

    document.addEventListener("mouseleave", function () {
      star.classList.remove("is-visible");
    });

    // Grows the star over anything clickable — links, buttons, filter
    // pills, gallery cards, form fields. Delegated on document so it
    // keeps working for pills/cards that get rebuilt (filters, project
    // list) after this runs once at startup. Deliberately NOT
    // .pill-tag: those read-only category badges aren't clickable on
    // their own — on the project page (where they sit in the meta
    // row) they shouldn't make the cursor look interactive, and the
    // ones on gallery cards already count via the surrounding
    // .project-card link.
    var HOVER_TARGETS = "a, button, input, textarea, .pill, .project-card, .about-bubble, .about-note";
    document.addEventListener("mouseover", function (e) {
      if (e.target.closest && e.target.closest(HOVER_TARGETS)) star.classList.add("is-active");
    });
    document.addEventListener("mouseout", function (e) {
      if (e.target.closest && e.target.closest(HOVER_TARGETS)) star.classList.remove("is-active");
    });
  }

  /* ---------- router ---------- */

  var currentView = null;

  function showView(name) {
    currentView = name;
    els.home.hidden = name !== "home";
    els.about.hidden = name !== "about";
    els.project.hidden = name !== "project";
    if (els.contact) els.contact.hidden = name !== "contact";
    document.body.classList.toggle("is-contact", name === "contact");
    if (els.homeFooter && name !== "home") els.homeFooter.hidden = true;
    // Lets CSS restyle the nav's name (bigger, heading font) only while
    // the about page is showing.
    document.body.classList.toggle("is-about", name === "about");
    // The about page never scrolls (the bubbles fill the window).
    document.documentElement.classList.toggle("is-about", name === "about");
    if (name !== "about") stopAboutBubbles();
    // Marks which nav item matches the page (CSS draws a small star next
    // to it): About on the about page, the name (home) on the work
    // pages — home and individual projects alike.
    if (els.navLeft) {
      if (name === "about") els.navLeft.setAttribute("aria-current", "page");
      else els.navLeft.removeAttribute("aria-current");
      // Hover note: away from the about page, it says what About leads to.
      if (name === "about") els.navLeft.removeAttribute("data-tip");
      else els.navLeft.setAttribute("data-tip", "get to know me");
    }
    if (els.navRight) {
      if (name === "contact") els.navRight.setAttribute("aria-current", "page");
      else els.navRight.removeAttribute("aria-current");
    }
    if (els.navCenter) {
      if (name !== "about" && name !== "contact") els.navCenter.setAttribute("aria-current", "page");
      else els.navCenter.removeAttribute("aria-current");
      // Hover note: on the about and project pages it says where the name
      // leads. On the gallery page there is no note.
      if (name === "home") els.navCenter.removeAttribute("data-tip");
      else els.navCenter.setAttribute("data-tip", "go back to my gallery page");
    }
    // A hero flight (gallery thumbnail -> project image) needs the page at
    // its final scroll position straight away, so skip the smooth scroll.
    window.scrollTo({ top: 0, left: 0, behavior: (heroPending || heroReturn) ? "instant" : "auto" });
    closeContactMenu();
    closeLightbox();
  }

  /* ---------- gallery <-> about: pop out, pop in ----------
     Leaving the gallery, the cards on screen burst like the filter pops;
     leaving About, the bubbles pop (leaving no notes behind). Then the
     new page arrives with its own pop-in: cards pop up in turn, bubbles
     swell in. Anything else (projects, first load, reduced motion)
     swaps instantly as before. */

  var leaveTimer = 0;

  /* ---------- Gallery, about + contact: background fish ----------
     A little school of pixel fish swims behind the gallery, about and
     contact pages. Each time one of those pages is opened (or reloaded)
     the school starts over with one fish swimming in from a random edge;
     another joins for every 30 seconds spent on that page (up to 10),
     each with its own shape. Every fish wanders, turns gently, darts away
     from the mouse, and if chased past an edge hides off-screen until the
     mouse moves away. With reduced motion they just sit still. */
  function setUpFish() {
    var layer = document.getElementById("bg-fishes");
    if (!layer) return;
    var reduce = prefersReducedMotion();
    var MAX_FISH = 10;
    var NEW_FISH_EVERY = 30; // seconds on the page per extra fish
    var PX = 2;              // screen pixels per sprite pixel
    // Each shape faces right; "X" is a filled pixel, "o" the eye hole.
    var FISH_SHAPES = [
      // classic
      [".....XXXX...", "X...XXXXXX..", "XX.XXXXXXoX.", "XXXXXXXXXXXX", "XX.XXXXXXXX.", "X...XXXXXX..", ".....XXXX..."],
      // slim
      [".......XXXXX....", "XX..XXXXXXXXXX..", ".XXXXXXXXXXXoXX.", "XX..XXXXXXXXXX..", ".......XXXXX...."],
      // angel
      [".....X.....", "....XXX....", "...XXXX....", "X.XXXXXX...", "XXXXXXXXX..", ".XXXXXXXoX.", "XXXXXXXXXXX", "X.XXXXXXX..", "...XXXX....", "....XXX....", ".....X....."],
      // puffer
      ["...X.X.X...", "....XXX....", "X.XXXXXXX..", "XXXXXXXXoX.", ".XXXXXXXXXX", "XXXXXXXXXX.", "X.XXXXXXX..", "....XXX....", "...X.X.X..."],
      // minnow
      ["...XXXX..", "X.XXXXXoX", "XXXXXXXXX", "X.XXXXXX.", "...XXX..."],
      // shark
      ["X.......X......", "XX.....XX......", ".XX..XXXXXXX...", "..XXXXXXXXXoXX.", ".XXXXXXXXXXXXXX", "XX...XXXXXXX...", "X.....X........"],
      // goldfish
      ["XX.....XXX...", "XXX..XXXXXX..", ".XXXXXXXXXoX.", "..XXXXXXXXXXX", ".XXXXXXXXXXX.", "XXX..XXXXXX..", "XX.....XXX..."],
      // angler
      ["...........XX", "..........X..", "....XXXXXXX..", "X..XXXXXXXXX.", "XXXXXXXXXoXX.", "XXXXXXXXXXXXX", "X..XXXXXXX.X.", "....XXXXX...."],
      // boxfish
      ["...XXXXXXX..", "X..XXXXXXXX.", "XXXXXXXXXoX.", "XXXXXXXXXXXX", "XXXXXXXXXXX.", "X..XXXXXXXX.", "...XXXXXXX.."],
      // swordfish
      ["........XX.......", "X....XXXXXXX.....", "XXXXXXXXXXoXXXXXX", "X....XXXXXXX.....", "........XX......."]
    ];
    // The first fish is always the classic; the rest join in random order
    // (reshuffled for every page).
    var order = [0];
    function shuffleOrder() {
      order = [0];
      var rest = [];
      for (var si = 1; si < FISH_SHAPES.length; si++) rest.push(si);
      while (rest.length) order.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
    }
    shuffleOrder();

    var W = window.innerWidth, H = window.innerHeight;
    var mx = -1e4, my = -1e4;
    var school = [];
    var shownView = null;
    var pageTime = 0; // seconds spent on the current page
    var last = 0;
    var SVGNS = "http://www.w3.org/2000/svg";

    document.addEventListener("mousemove", function (e) { mx = e.clientX; my = e.clientY; });
    document.addEventListener("mouseleave", function () { mx = my = -1e4; });

    function buildSprite(map) {
      var cols = map[0].length, rows = map.length;
      var el = document.createElement("div");
      el.className = "bg-fish";
      el.style.width = cols * PX + "px";
      el.style.height = rows * PX + "px";
      el.style.margin = (-rows * PX / 2) + "px 0 0 " + (-cols * PX / 2) + "px";
      var svg = document.createElementNS(SVGNS, "svg");
      svg.setAttribute("viewBox", "0 0 " + cols + " " + rows);
      svg.setAttribute("shape-rendering", "crispEdges");
      map.forEach(function (row, r) {
        for (var c = 0; c < cols;) {
          if (row.charAt(c) !== "X") { c++; continue; }
          var s = c;
          while (c < cols && row.charAt(c) === "X") c++;
          var rect = document.createElementNS(SVGNS, "rect");
          rect.setAttribute("x", s);
          rect.setAttribute("y", r);
          rect.setAttribute("width", c - s);
          rect.setAttribute("height", 1);
          svg.appendChild(rect);
        }
      });
      el.appendChild(svg);
      return el;
    }

    function addFish() {
      var map = FISH_SHAPES[order[school.length % order.length]];
      var f = {
        el: buildSprite(map),
        x: 0, y: 0, heading: 0, turn: 0, speed: 30, cruise: 30, facing: 1,
        entering: false, enterX: 0, enterY: 0,
        hiding: false, hideX: 0, hideY: 0, hideSince: 0, lastFlee: -1e9,
        calm: 22 + Math.random() * 20 // each fish has its own easy pace
      };
      layer.appendChild(f.el);
      school.push(f);
      enterFromEdge(f);
      return f;
    }

    // Start just outside a random edge of the window, aimed at a random
    // spot well inside it.
    function enterFromEdge(f) {
      W = window.innerWidth;
      H = window.innerHeight;
      f.enterX = W * (0.15 + Math.random() * 0.7);
      f.enterY = H * (0.25 + Math.random() * 0.55);
      f.hiding = false;
      if (reduce) { f.x = f.enterX; f.y = f.enterY; f.entering = false; draw(f); return; }
      var side = Math.floor(Math.random() * 4); // 0 left, 1 right, 2 top, 3 bottom
      var off = 40;
      if (side === 0) { f.x = -off; f.y = H * (0.2 + Math.random() * 0.6); }
      else if (side === 1) { f.x = W + off; f.y = H * (0.2 + Math.random() * 0.6); }
      else if (side === 2) { f.x = W * (0.1 + Math.random() * 0.8); f.y = -off; }
      else { f.x = W * (0.1 + Math.random() * 0.8); f.y = H + off; }
      f.heading = Math.atan2(f.enterY - f.y, f.enterX - f.x);
      f.facing = Math.cos(f.heading) < 0 ? -1 : 1;
      f.turn = 0;
      f.speed = f.cruise = 42;
      f.entering = true;
    }

    // Swim back in from wherever it is waiting off-screen.
    function comeBack(f) {
      f.enterX = W * (0.2 + Math.random() * 0.6);
      f.enterY = H * (0.3 + Math.random() * 0.45);
      f.heading = Math.atan2(f.enterY - f.y, f.enterX - f.x);
      f.turn = 0;
      f.speed = f.cruise = 36;
      f.entering = true;
      f.hiding = false;
    }

    function draw(f) {
      // Whole-pixel positions keep the sprite's edges crisp; it never tilts,
      // it only flips to face the way it swims.
      f.el.style.transform = "translate3d(" + Math.round(f.x) + "px," + Math.round(f.y) + "px,0) scaleX(" + f.facing.toFixed(3) + ")";
    }

    function step(f, t, dt) {
      if (f.hiding) {
        var hdx = mx - f.hideX, hdy = my - f.hideY;
        if (t - f.hideSince > 900 && hdx * hdx + hdy * hdy > 260 * 260) comeBack(f);
        else return;
      }

      // Wander: the turning speed drifts randomly and relaxes back to 0.
      f.turn += (Math.random() - 0.5) * 3 * dt;
      f.turn *= Math.pow(0.4, dt);
      f.turn = Math.max(-0.7, Math.min(0.7, f.turn));
      if (Math.random() < 0.3 * dt) f.cruise = f.calm * (0.7 + Math.random() * 0.7);

      var margin = 70, steer = 0;
      var toward = Math.atan2(H * 0.55 - f.y, W / 2 - f.x);
      if (f.entering) {
        toward = Math.atan2(f.enterY - f.y, f.enterX - f.x);
        steer = 3;
        f.turn = 0;
        if (f.x > margin && f.x < W - margin && f.y > margin + 40 && f.y < H - margin) f.entering = false;
      } else if (f.x < margin || f.x > W - margin || f.y < margin + 40 || f.y > H - margin) steer = 1.6;

      // Dart away from the mouse.
      var dx = f.x - mx, dy = f.y - my, dm = Math.sqrt(dx * dx + dy * dy);
      var away = null;
      if (dm < 110) { away = Math.atan2(dy, dx); f.cruise = 110; f.lastFlee = t; }

      // Keep a little room from the other fish.
      if (away === null && !f.entering) {
        school.forEach(function (o) {
          if (o === f || o.hiding) return;
          var ox = f.x - o.x, oy = f.y - o.y, od = ox * ox + oy * oy;
          if (od < 45 * 45 && od > 0.01) {
            var diffO = Math.atan2(Math.sin(Math.atan2(oy, ox) - f.heading), Math.cos(Math.atan2(oy, ox) - f.heading));
            f.heading += diffO * Math.min(1, 1.2 * dt);
          }
        });
      }

      var want = away !== null ? away : (steer ? toward : null);
      if (want !== null) {
        var diff = Math.atan2(Math.sin(want - f.heading), Math.cos(want - f.heading));
        f.heading += diff * Math.min(1, (away !== null ? 6 : steer) * dt);
      }
      f.heading += f.turn * dt;
      // Fish mostly swim level: ease the heading away from steep climbs/dives.
      var vy = Math.sin(f.heading), vx = Math.cos(f.heading);
      if (Math.abs(vy) > 0.6 && away === null && !f.entering) {
        f.heading = Math.atan2(vy * (1 - 1.5 * dt), vx);
      }

      f.speed += (f.cruise - f.speed) * Math.min(1, 2 * dt);
      if (away === null && f.cruise > 60) f.cruise = f.calm; // calm down after a dart
      f.x += Math.cos(f.heading) * f.speed * dt;
      f.y += Math.sin(f.heading) * f.speed * dt;

      // Only a chase can push a fish off-screen; otherwise it stays inside.
      if (!f.entering && t - f.lastFlee > 600) {
        f.x = Math.max(10, Math.min(W - 10, f.x));
        f.y = Math.max(10, Math.min(H - 10, f.y));
      }
      // Out past an edge after being chased: hide just out of sight.
      if (!f.entering && (f.x < -14 || f.x > W + 14 || f.y < -10 || f.y > H + 10)) {
        f.hiding = true;
        f.hideSince = t;
        f.hideX = Math.max(0, Math.min(W, f.x));
        f.hideY = Math.max(0, Math.min(H, f.y));
        if (f.x < 0) f.x = -40; else if (f.x > W) f.x = W + 40;
        if (f.y < 0) f.y = -30; else if (f.y > H) f.y = H + 30;
      }

      var targetFacing = Math.cos(f.heading) < 0 ? -1 : 1;
      f.facing += (targetFacing - f.facing) * Math.min(1, 7 * dt);
      if (Math.abs(f.facing) < 0.08) f.facing = targetFacing * 0.08; // never quite zero
      draw(f);
    }

    function frame(t) {
      requestAnimationFrame(frame);
      var view = document.hidden ? null :
        !els.home.hidden ? "home" :
        !els.about.hidden ? "about" :
        (els.contact && !els.contact.hidden) ? "contact" : null;
      if (view && view !== shownView) {
        // A page was opened: start the school over with one fish.
        school.forEach(function (f) { f.el.remove(); });
        school = [];
        pageTime = 0;
        shuffleOrder();
        addFish();
      }
      if (view || !document.hidden) shownView = view;
      layer.classList.toggle("is-on", !!view);
      if (!view) { last = 0; return; }
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
      last = t;
      W = window.innerWidth;
      H = window.innerHeight;

      // A new fish for every NEW_FISH_EVERY seconds on this page.
      pageTime += dt;
      if (school.length < MAX_FISH && pageTime >= school.length * NEW_FISH_EVERY) addFish();

      if (reduce) return;
      school.forEach(function (f) { step(f, t, dt); });
    }
    requestAnimationFrame(frame);
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function clearLeaveFx() {
    els.about.classList.remove("is-leaving");
    els.project.classList.remove("is-leaving");
    if (els.contact) els.contact.classList.remove("is-leaving");
    if (els.categoryFilter) els.categoryFilter.classList.remove("is-fx-out");
  }

  function playLeave(from) {
    if (from === "home") {
      var vh = window.innerHeight;
      var shown = Array.prototype.filter.call(els.list.querySelectorAll(".project-card"), function (c) {
        if (c.hidden) return false;
        var r = c.getBoundingClientRect();
        return r.bottom > 0 && r.top < vh;
      });
      shown.forEach(burstCard);
      if (els.categoryFilter) els.categoryFilter.classList.add("is-fx-out");
      return 300;
    }
    if (from === "about" && aboutBubbles && aboutBubbles.popAll) {
      aboutBubbles.popAll();
      els.about.classList.add("is-leaving");
      return 300;
    }
    if (from === "project") {
      els.project.classList.add("is-leaving");
      return 260;
    }
    if (from === "contact" && els.contact) {
      els.contact.classList.add("is-leaving");
      return 260;
    }
    return 0;
  }

  function playEnter(to) {
    if (to === "about") {
      // (The bubbles' own entrance runs inside startAboutBubbles.)
      els.about.classList.add("is-entering");
      setTimeout(function () { els.about.classList.remove("is-entering"); }, 700);
    } else if (to === "project") {
      // (The contact page's pills pop in by themselves, see style.css.)
      els.project.classList.add("is-hero-entering");
      setTimeout(function () { els.project.classList.remove("is-hero-entering"); }, 560);
    } else if (to === "home") {
      var vh = window.innerHeight;
      var shown = Array.prototype.filter.call(els.list.querySelectorAll(".project-card"), function (c) {
        if (c.hidden) return false;
        var r = c.getBoundingClientRect();
        return r.bottom > 0 && r.top < vh;
      });
      shown.forEach(function (c, i) {
        c.style.setProperty("--pop-delay", (i * 0.05).toFixed(2) + "s");
        c.classList.add("is-popping-in");
      });
      if (els.categoryFilter) els.categoryFilter.classList.add("is-fx-in");
      setTimeout(function () {
        shown.forEach(function (c) { c.classList.remove("is-popping-in"); });
        if (els.categoryFilter) els.categoryFilter.classList.remove("is-fx-in");
      }, 600 + shown.length * 50);
    }
  }

  function route() {
    var hash = location.hash || "#";
    var to = hash === "#about" ? "about" : hash === "#contact" ? "contact" : hash.indexOf("#p/") === 0 ? "project" : "home";
    var from = currentView;
    if (leaveTimer) {
      clearTimeout(leaveTimer);
      leaveTimer = 0;
      clearLeaveFx();
    }
    // Gallery <-> About, and any page <-> Contact, get the pop out / pop in.
    var between = from !== null && from !== to &&
      ((from === "home" && to === "about") || (from === "about" && to === "home") ||
       (to === "contact" && from !== "contact") || (from === "contact" && to !== "contact"));
    if (between && !prefersReducedMotion()) {
      var wait = playLeave(from);
      if (wait) {
        leaveTimer = setTimeout(function () {
          leaveTimer = 0;
          clearLeaveFx();
          doRoute(to);
        }, wait);
        return;
      }
    }
    doRoute(null);
  }

  function doRoute(enterFx) {
    var hash = location.hash || "#";
    if (hash.indexOf("#p/") !== 0) cancelHero();
    if (hash.indexOf("#p/") !== 0 && hash !== "#about" && hash !== "#contact") captureReturnHero();
    else { currentProjectId = null; heroReturn = null; }
    if (hash === "#about") {
      renderAbout();
      showView("about");
      startAboutBubbles(enterFx === "about");
      if (enterFx === "about") playEnter("about");
    } else if (hash === "#contact") {
      heroPending = null;
      showView("contact");
      if (enterFx === "contact") playEnter("contact");
    } else if (hash.indexOf("#p/") === 0) {
      var id = decodeURIComponent(hash.slice(3));
      cancelHero();
      if (renderProject(id)) {
        currentProjectId = id;
        showView("project");
        runHero(id);
        if (enterFx === "project") playEnter("project");
      }
    } else {
      heroPending = null;
      renderHome();
      showView("home");
      runHeroReturn();
      if (enterFx === "home") playEnter("home");
    }
  }

  els.list.addEventListener("click", rememberHero, true);

  /* ---------- back to top (gallery footer) ----------
     A quiet link in the bottom-right corner of the gallery, beside the
     site credit (bottom left). The credit always shows; the link only
     when the gallery is long enough to scroll. */
  if (els.toTop) {
    els.toTop.addEventListener("click", function () {
      window.scrollTo({ top: 0, left: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    });
    var updateToTop = function () {
      if (!els.homeFooter || els.home.hidden) return;
      els.homeFooter.hidden = false;
      els.toTop.hidden = !(document.documentElement.scrollHeight > window.innerHeight * 1.25);
    };
    if (window.ResizeObserver) new ResizeObserver(updateToTop).observe(els.home);
    window.addEventListener("resize", updateToTop);
    window.addEventListener("load", updateToTop);
  }

  /* ---------- no orphans, anywhere ----------
     CSS (text-wrap: pretty) does this where the browser supports it; this
     is the fallback for the rest: the last two words of a text block are
     joined with a non-breaking space so the last line is never one word.
     Runs on whatever the page builds, as it builds it. */
  var ORPHAN_SELECTOR = "p, figcaption, h2, h3, .summary, .project-description, .about-hint, .media-caption, .caption";
  function glueLastWords(el) {
    if (el.closest && el.closest(".about-bubble, .about-note, script, style, textarea")) return;
    var node = el.lastChild;
    if (!node || node.nodeType !== 3) return;
    var t = node.nodeValue;
    var mt = /(\S+)[ \t\r\n]+(\S+)([ \t\r\n]*)$/.exec(t);
    if (!mt) return;
    // Don't glue two long words together: that could overflow a narrow screen.
    if (mt[1].length + mt[2].length > 22) return;
    node.nodeValue = t.slice(0, mt.index) + mt[1] + "\u00A0" + mt[2] + mt[3];
  }
  function glueWithin(root) {
    if (root.nodeType !== 1) return;
    if (root.matches && root.matches(ORPHAN_SELECTOR)) glueLastWords(root);
    var found = root.querySelectorAll ? root.querySelectorAll(ORPHAN_SELECTOR) : [];
    for (var i = 0; i < found.length; i++) glueLastWords(found[i]);
  }
  if (window.MutationObserver) {
    var glueRoots = new Set(), glueQueued = false;
    new MutationObserver(function (records) {
      records.forEach(function (r) {
        if (!r.addedNodes.length) return;
        var root = r.target.nodeType === 1 ? r.target : r.target.parentNode;
        if (root && !(root.closest && root.closest(".about-bubble"))) glueRoots.add(root);
      });
      if (glueQueued || !glueRoots.size) return;
      glueQueued = true;
      requestAnimationFrame(function () {
        glueQueued = false;
        var roots = Array.from(glueRoots);
        glueRoots.clear();
        roots.forEach(glueWithin);
      });
    }).observe(document.body, { childList: true, subtree: true });
  }
  glueWithin(document.body);

  renderChrome();
  setUpLightbox();
  setUpCustomCursor();
  setUpFish();
  window.addEventListener("hashchange", route);

  // Re-run the paired-media-row sizing math (layoutMediaRows, above)
  // whenever the viewport resizes, since the width available to each
  // row changes with it. rAF-coalesced so a drag-resize doesn't run it
  // dozens of times a second; harmless (and cheap) to call when the
  // project view isn't even showing, since it just no-ops if there
  // are no .media-row elements to find.
  var mediaRowResizeQueued = false;
  window.addEventListener("resize", function () {
    if (mediaRowResizeQueued) return;
    mediaRowResizeQueued = true;
    requestAnimationFrame(function () {
      mediaRowResizeQueued = false;
      layoutMediaRows();
    });
  });

  route();
})();
