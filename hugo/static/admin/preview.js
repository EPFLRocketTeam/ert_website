(() => {
  const { CMS, h, createClass } = window;
  if (!CMS || !h || !createClass) return;

  CMS.registerPreviewStyle("/fonts.css");
  CMS.registerPreviewStyle("/tokens.css");
  CMS.registerPreviewStyle("/content-components.css");
  CMS.registerPreviewStyle("/admin/preview.css");

  const escapeHtml = (str) =>
    String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const resolveAsset = (getAsset, path) => {
    if (!path) return "";
    const asset = getAsset(path);
    return asset ? asset.toString() : path;
  };

  const parseAttrs = (raw) => {
    const attrs = {};
    const re = /([a-zA-Z0-9_-]+)\s*=\s*"([^"]*)"/g;
    let m;
    while ((m = re.exec(raw)) !== null) {
      attrs[m[1]] = m[2];
    }
    return attrs;
  };

  const renderSpecsHtml = (specs) => {
    if (!Array.isArray(specs) || !specs.length) {
      return '<div class="cms-placeholder">Specifications (add items in the Specifications field)</div>';
    }
    const rows = specs
      .map(
        (s) =>
          `<div class="cms-spec-item"><span class="cms-spec-key">${escapeHtml(s.key)}</span><span class="cms-spec-val">${escapeHtml(s.value)}</span></div>`,
      )
      .join("");
    return `<div class="cms-specs-grid" data-key-path="specs">${rows}</div>`;
  };

  const renderHighlightsHtml = (highlights) => {
    if (!Array.isArray(highlights) || !highlights.length) {
      return '<div class="cms-placeholder">Highlights (add items in the Highlights field)</div>';
    }
    const cards = highlights
      .map(
        (item) =>
          `<div class="cms-highlight-card">${item.value && item.value.trim() ? `<div class="cms-highlight-val">${escapeHtml(item.value)}</div>` : ""}<div class="cms-highlight-key">${escapeHtml(item.key)}</div></div>`,
      )
      .join("");
    return `<div class="cms-highlights-grid" data-key-path="highlights">${cards}</div>`;
  };

  const renderFaqHtml = (faq) => {
    if (!Array.isArray(faq) || !faq.length) {
      return '<div class="cms-placeholder">FAQ (add items in the FAQ field)</div>';
    }
    const items = faq
      .map(
        (item) =>
          `<details class="cms-collapsible" open><summary>${escapeHtml(item.question)}</summary><div class="cms-collapsible-body"><p>${escapeHtml(item.answer)}</p></div></details>`,
      )
      .join("");
    return `<div class="cms-faq-list" data-key-path="faq">${items}</div>`;
  };

  const DYNAMIC_LABELS = {
    board: "Board Members Grid (edited in Team & Sponsors → Board Members)",
    "sponsor-tier": "Sponsor Tier Logos (edited in Team & Sponsors → Sponsors)",
    sponsors: "Sponsors Section",
    "contact-form": "Contact Form (Cloudflare Turnstile)",
    "photo-gallery": "Photo Gallery",
    "rocket-3d": "Interactive 3D Rocket Viewer",
    "our-projects": "Homepage Projects Showcase",
    "our-mission": "Our Mission Section",
    timeline: "EPFL Rocket Team Timeline",
    numbers: "Key Numbers Section",
    "open-positions": "Open Positions Intro",
    "semester-projects": "Semester Projects Section",
    "join-us": "Join Us Section",
    shop: "Merch Shop Section",
    testimonials: "Testimonials",
  };

  // Lightweight Markdown + Hugo shortcode renderer for the CMS preview pane.
  const renderBodyHtml = (rawBody, data, getAsset) => {
    if (!rawBody) return "";

    let html = String(rawBody);

    // Strip template-only stylesheet links that aren't valid outside Hugo
    html = html.replace(/<link[^>]*\{\{[^}]*\}\}[^>]*>/gi, "");

    // Paired shortcodes
    html = html.replace(
      /\{\{<\s*collapsible-section-(?:big|small)\s+([^>]*?)>\}\}([\s\S]*?)\{\{<\s*\/collapsible-section-(?:big|small)\s*>\}\}/g,
      (_, attrStr, inner) => {
        const { name = "Section" } = parseAttrs(attrStr);
        return `<details class="cms-collapsible" open><summary>${escapeHtml(name)}</summary><div class="cms-collapsible-body">${inner}</div></details>`;
      },
    );

    html = html.replace(
      /\{\{<\s*boxed-collapsible\s+([^>]*?)>\}\}([\s\S]*?)\{\{<\s*\/boxed-collapsible\s*>\}\}/g,
      (_, attrStr, inner) => {
        const { title, name } = parseAttrs(attrStr);
        return `<details class="cms-collapsible" open><summary>${escapeHtml(title || name || "Section")}</summary><div class="cms-collapsible-body">${inner}</div></details>`;
      },
    );

    html = html.replace(
      /\{\{<\s*requirements\s+([^>]*?)>\}\}([\s\S]*?)\{\{<\s*\/requirements\s*>\}\}/g,
      (_, attrStr, inner) => {
        const { label = "Requirements" } = parseAttrs(attrStr);
        return `<div class="cms-requirements"><strong>${escapeHtml(label)}:</strong> ${inner}</div>`;
      },
    );

    html = html.replace(
      /\{\{<\s*image_row[^>]*>\}\}([\s\S]*?)\{\{<\s*\/image_row\s*>\}\}/g,
      (_, inner) => `<div class="cms-image-row">${inner}</div>`,
    );

    html = html.replace(
      /\{\{<\s*(?:flexbox|grid|max-width|div|p|component-section|card)[^>]*>\}\}/g,
      '<div class="cms-layout-block">',
    );
    html = html.replace(
      /\{\{<\s*\/(?:flexbox|grid|max-width|div|p|component-section|card)\s*>\}\}/g,
      "</div>",
    );

    // Self-closing / single shortcodes
    html = html.replace(/\{\{<\s*([a-zA-Z0-9_-]+)([^>]*?)>\}\}/g, (_, name, attrStr) => {
      const attrs = parseAttrs(attrStr);
      if (name === "specs") return renderSpecsHtml(data.specs);
      if (name === "highlights") return renderHighlightsHtml(data.highlights);
      if (name === "faq") return renderFaqHtml(data.faq);
      if (name === "separator-with-text") {
        return `<div class="cms-separator-text"><span>${escapeHtml(attrs.text || "")}</span></div>`;
      }
      if (name === "separator") {
        return '<hr class="cms-separator" />';
      }
      if (name === "subsystem") {
        return `<h3 class="cms-subsystem">${escapeHtml(attrs.name || "Subsystem")}</h3>`;
      }
      if (name === "logotype" && attrs.logo) {
        return `<img class="cms-logotype" src="${escapeHtml(resolveAsset(getAsset, attrs.logo))}" alt="" />`;
      }
      if (name === "image_in_row" && attrs.src) {
        return `<img class="cms-row-img" src="${escapeHtml(resolveAsset(getAsset, attrs.src))}" alt="" />`;
      }
      if (name === "number_in_row") {
        return `<div class="cms-stat-pill"><strong>${escapeHtml(attrs.value || "")}</strong><span>${escapeHtml(attrs.unit || "")}</span></div>`;
      }
      if (name === "pdf-report") {
        const title = attrs.title || "PDF Report";
        const size = attrs.size ? ` (${attrs.size})` : "";
        return `<div class="cms-placeholder">📄 PDF Reader: <strong>${escapeHtml(title)}</strong>${escapeHtml(size)}</div>`;
      }
      if (name === "video" && attrs.src) {
        return `<div class="cms-placeholder">🎬 Video: <code>${escapeHtml(attrs.src)}</code></div>`;
      }
      if (name === "sponsor-tier") {
        const tier = attrs.tier ? ` (${attrs.tier})` : "";
        return `<div class="cms-placeholder">🤝 Sponsor Tier${escapeHtml(tier)} — edited under Team &amp; Sponsors → Sponsors</div>`;
      }
      const friendly = DYNAMIC_LABELS[name];
      if (friendly) {
        return `<div class="cms-placeholder">⚡ ${escapeHtml(friendly)}</div>`;
      }
      return `<div class="cms-placeholder">Shortcode: <code>${escapeHtml(name)}</code></div>`;
    });

    // Basic Markdown formatting for plain lines outside raw HTML tags
    html = html
      .replace(/^###\s+(.+)$/gm, "<h3>$1</h3>")
      .replace(/^##\s+(.+)$/gm, "<h2>$1</h2>")
      .replace(/^#\s+(.+)$/gm, "<h1>$1</h1>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => {
        const url = resolveAsset(getAsset, src);
        return `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" />`;
      });

    // Wrap plain text paragraphs separated by blank lines (skipping lines that start with HTML tags)
    html = html
      .split(/\n{2,}/)
      .map((block) => {
        const trimmed = block.trim();
        if (!trimmed) return "";
        if (trimmed.startsWith("<")) return trimmed;
        return `<p>${trimmed.replace(/\n/g, "<br />")}</p>`;
      })
      .join("\n");

    return html;
  };

  // =========================================================================
  // Page / Project / Post Preview Template
  // =========================================================================
  const PagePreview = createClass({
    render() {
      const { entry, getAsset } = this.props;
      const rawData = entry.get("data");
      const data = rawData ? rawData.toJS() : {};
      const collection = entry.get("collection");

      const bgUrl = resolveAsset(getAsset, data.header_background);
      const headerTitle = data.header_title || data.title || "";
      const headerText = (data.header_text || "").replace(/\u200e/g, "").trim();
      const cta = data.callToAction;
      const hasCta = cta && (cta.text || cta.action);

      const heroStyle = bgUrl
        ? {
            backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.45), rgba(0,0,0,0.88)), url("${bgUrl}")`,
          }
        : undefined;

      const bodyHtml = renderBodyHtml(data.body, data, getAsset);

      return h(
        "article",
        { className: "cms-page-preview" },
        h(
          "header",
          { className: "cms-hero", style: heroStyle, "data-key-path": "header_background" },
          data.subtitle &&
            h("div", { className: "cms-hero-subtitle", "data-key-path": "subtitle" }, data.subtitle),
          headerTitle &&
            h(
              "h1",
              { className: "cms-hero-title", "data-key-path": data.header_title ? "header_title" : "title" },
              headerTitle,
            ),
          headerText &&
            h("p", { className: "cms-hero-text", "data-key-path": "header_text" }, headerText),
          collection === "posts" &&
            (data.date || data.author) &&
            h(
              "div",
              { className: "cms-post-meta" },
              data.date ? String(data.date).slice(0, 10) : "",
              data.date && data.author ? " · " : "",
              data.author || "",
            ),
          hasCta &&
            h(
              "div",
              { className: "cms-cta-box", "data-key-path": "callToAction" },
              cta.text && h("span", { className: "cms-cta-text" }, cta.text),
              cta.action && h("span", { className: "cms-cta-btn" }, cta.action),
            ),
        ),
        bodyHtml &&
          h("section", {
            className: "cms-body",
            "data-key-path": "body",
            dangerouslySetInnerHTML: { __html: bodyHtml },
          }),
      );
    },
  });

  // =========================================================================
  // Board Members Preview Template (matches live board.html 1:1)
  // =========================================================================
  const BoardPreview = createClass({
    render() {
      const { entry, getAsset } = this.props;
      const raw = entry.get("data")?.toJS();
      const members = Array.isArray(raw) ? raw : Array.isArray(raw?.members) ? raw.members : [];

      return h(
        "div",
        { className: "cms-data-preview" },
        h("h2", { className: "cms-section-heading" }, `Board Members (${members.length})`),
        h(
          "div",
          { className: "cms-board-grid" },
          members.map((m, idx) => {
            const imgUrl = resolveAsset(getAsset, m.image);
            return h(
              "div",
              { className: "cms-board-card", key: idx, "data-key-path": `members.${idx}` },
              h(
                "div",
                { className: "cms-board-photo-wrap" },
                imgUrl &&
                  h("img", {
                    className: "cms-board-photo",
                    src: imgUrl,
                    alt: m.name || "",
                    style: {
                      objectFit: m.object_fit || "cover",
                      objectPosition: `${m.object_position || "50%"} center`,
                    },
                  }),
              ),
              h(
                "div",
                { className: "cms-board-info" },
                h("div", { className: "cms-board-name" }, m.name || "Unnamed"),
                h("div", { className: "cms-board-divider" }),
                h("div", { className: "cms-board-role" }, m.position || ""),
                h(
                  "div",
                  { className: "cms-board-icons" },
                  m.linkedin &&
                    h(
                      "a",
                      { href: m.linkedin, target: "_blank", rel: "noopener" },
                      h("img", { className: "cms-linkedin-icon", src: "/icons/LinkedIn.svg", alt: "LinkedIn" }),
                    ),
                  m.email &&
                    h(
                      "a",
                      { href: `mailto:${m.email}` },
                      h("img", { className: "cms-mail-icon", src: "/icons/mail.svg", alt: "Email" }),
                    ),
                ),
              ),
            );
          }),
        ),
      );
    },
  });

  // =========================================================================
  // Sponsors Preview Template
  // =========================================================================
  const SponsorsPreview = createClass({
    render() {
      const { entry, getAsset } = this.props;
      const raw = entry.get("data");
      const data = raw ? raw.toJS() : {};
      const tiers = ["prestige", "gold", "silver", "bronze", "support"];

      return h(
        "div",
        { className: "cms-data-preview" },
        tiers.map((tierKey) => {
          const tier = data[tierKey];
          if (!tier) return null;
          const items = Array.isArray(tier.sponsors) ? tier.sponsors : [];
          return h(
            "section",
            { className: "cms-sponsor-tier", key: tierKey, "data-key-path": tierKey },
            h(
              "h3",
              { className: "cms-tier-label" },
              `${tier.label || tierKey.toUpperCase()} (${items.length})`,
            ),
            h(
              "div",
              { className: "cms-sponsor-grid" },
              items.map((s, idx) => {
                const logoUrl = resolveAsset(getAsset, s.image);
                return h(
                  "div",
                  {
                    className: "cms-sponsor-card",
                    key: idx,
                    "data-key-path": `${tierKey}.sponsors.${idx}`,
                    title: s.alt || "",
                  },
                  logoUrl
                    ? h("img", { src: logoUrl, alt: s.alt || "" })
                    : h("span", {}, s.alt || "No logo"),
                );
              }),
            ),
          );
        }),
      );
    },
  });

  // Register for collections & standalone pages
  CMS.registerPreviewTemplate("projects", PagePreview);
  CMS.registerPreviewTemplate("posts", PagePreview);
  [
    "home",
    "about",
    "board_page",
    "sponsors_page",
    "join_us",
    "open_positions",
    "semester_projects",
    "gallery",
    "contact",
    "shop",
    "privacy_policy",
  ].forEach((fileName) => CMS.registerPreviewTemplate(fileName, PagePreview));

  CMS.registerPreviewTemplate("board_members", BoardPreview);
  CMS.registerPreviewTemplate("sponsors", SponsorsPreview);
})();
