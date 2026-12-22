(() => {
  const { CMS, h, createClass } = window;
  if (!CMS || !h || !createClass) return;

  // Load the real site stylesheets so previews match production 1:1
  CMS.registerPreviewStyle("/fonts.css");
  CMS.registerPreviewStyle("/tokens.css");
  CMS.registerPreviewStyle("/stylesheet.css");
  CMS.registerPreviewStyle("/header.css");
  CMS.registerPreviewStyle("/content-components.css?v=4");
  CMS.registerPreviewStyle("/sponsors/page.css");
  CMS.registerPreviewStyle("/admin/preview.css?v=3");

  const safeRender = (fn) => {
    try {
      return fn();
    } catch (err) {
      return h(
        "div",
        { className: "cms-placeholder", style: { color: "#ff8a80", borderColor: "#da291c" } },
        `Preview render error: ${err?.message || String(err)}`,
      );
    }
  };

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

  // Exact markup from layouts/shortcodes/specs.html
  const renderSpecsHtml = (specs) => {
    if (!Array.isArray(specs) || !specs.length) {
      return '<div class="cms-placeholder">Specifications (add items in the Specifications field)</div>';
    }
    const rows = specs
      .map(
        (s) =>
          `<hr style="margin: 5px 0;"><div style="display: flex;"><div style="flex: 1; text-align: left; font-size: 1rem;">${escapeHtml(s.key)}:</div><div style="text-align: right; font-size: 2rem; height: 4rem;">${escapeHtml(s.value)}</div></div>`,
      )
      .join("");
    return `<div data-key-path="specs" style="flex: 1; display: flex; flex-direction: column; min-width: 300px; max-width: 100%;">${rows}</div>`;
  };

  // Exact markup from layouts/shortcodes/highlights.html
  const renderHighlightsHtml = (highlights) => {
    if (!Array.isArray(highlights) || !highlights.length) {
      return '<div class="cms-placeholder">Highlights (add items in the Highlights field)</div>';
    }
    const items = highlights
      .map((item, idx) => {
        const sep = idx + 1 < highlights.length ? '<hr style="margin: 30px 0; color: #da291c;">' : "";
        return `<div style="flex: 1; display: flex; flex-direction: column; margin: 30px; justify-content: center; text-align: center"><div style="font-size: 2.5rem;">${escapeHtml(item.value)}</div><div style="font-size: 1.25rem;">${escapeHtml(item.key)}</div></div>${sep}`;
      })
      .join("");
    return `<div data-key-path="highlights" style="display: flex; flex-direction: row; flex-wrap: wrap; min-width: 250px; width: 100%; justify-content: center; color: #da291c">${items}</div>`;
  };

  // Exact markup from layouts/shortcodes/faq.html
  const renderFaqHtml = (faq) => {
    if (!Array.isArray(faq) || !faq.length) {
      return '<div class="cms-placeholder">FAQ (add items in the FAQ field)</div>';
    }
    const items = faq
      .map(
        (item) =>
          `<div style="flex: 1 1 260px; display: flex; flex-direction: column; margin: 12px; padding: 20px; justify-content: flex-start; text-align: center; background-color: #8787872f; border-radius: 20px;"><div style="font-size: 1.5rem; text-align: left; color: #da291c; font-weight: bold; margin-bottom: 20px;">${escapeHtml(item.question)}?</div><div style="font-family:'Aspekta-300'; font-size: 1.15rem; text-align: left;">${escapeHtml(item.answer)}</div></div>`,
      )
      .join("");
    return `<div data-key-path="faq" style="display: flex; flex-direction: row; flex-wrap: wrap; width: 100%; justify-content: center; color: #f6f6f6; margin: auto;">${items}</div>`;
  };

  const DYNAMIC_LABELS = {
    board: "Board Members Grid (edited in Site Data → Board Members)",
    "team-directory": "Team Directory (edited in Site Data → Board Members & Team Members)",
    "sponsor-tier": "Sponsor Tier Logos (edited in Site Data → Sponsors & Homepage)",
    sponsors: "Sponsors Section",
    "contact-form": "Contact Form (Cloudflare Turnstile)",
    "photo-gallery": "Photo Gallery",
    gallery: "Image Gallery",
    "rocket-3d": "Interactive 3D Rocket Viewer",
    "our-projects": "Homepage Projects Showcase",
    "our-mission": "Our Mission Section",
    timeline: "EPFL Rocket Team Timeline",
    numbers: "Key Numbers Section",
    "open-positions": "Open Positions Intro",
    "open-positions-list": "Open Positions Directory (edited in Site Data → Open Positions)",
    "semester-projects": "Semester Projects Section",
    "semester-projects-list": "Semester Projects List (edited in Site Data → Semester Projects)",
    "join-us": "Join Us Section",
    "diagonal-display": "Diagonal Display Section",
    "diagonal-join-section": "Diagonal Join Section",
    shop: "Merch Shop Section",
    testimonials: "Testimonials",
    "tabs-state": "Tabs State",
  };

  // Renders Markdown + Hugo shortcodes using the live theme's real markup.
  const renderBodyHtml = (rawBody, data, getAsset) => {
    if (!rawBody) return "";

    let html = String(rawBody);

    // Strip template-only stylesheet links that aren't valid outside Hugo
    html = html.replace(/<link[^>]*\{\{[^}]*\}\}[^>]*>/gi, "");

    // Paired shortcodes — run multiple passes so nested shortcodes expand cleanly
    for (let pass = 0; pass < 4; pass++) {
      const prev = html;

      // requirements.html
      html = html.replace(
        /\{\{<\s*requirements\s+([^>]*?)>\}\}([\s\S]*?)\{\{<\s*\/requirements\s*>\}\}/g,
        (_, attrStr, inner) => {
          const { label = "Requirements" } = parseAttrs(attrStr);
          return `<p><b>${escapeHtml(label)}:</b> ${inner.trim()}</p>`;
        },
      );

      // semester-project.html
      html = html.replace(
        /\{\{<\s*semester-project\s+([^>]*?)>\}\}([\s\S]*?)\{\{<\s*\/semester-project\s*>\}\}/g,
        (_, attrStr, inner) => {
          const attrs = parseAttrs(attrStr);
          const meta = [
            attrs.professor && `<b>Professor:</b> ${escapeHtml(attrs.professor)}`,
            attrs.professors && `<b>Professors:</b> ${escapeHtml(attrs.professors)}`,
            attrs.skills && `<b>Skills:</b> ${escapeHtml(attrs.skills)}`,
            attrs.credits && `<b>Credits:</b> ${escapeHtml(attrs.credits)}`,
          ]
            .filter(Boolean)
            .join("<br>");
          return `<h5>${escapeHtml(attrs.name || "")}</h5>\n${inner.trim()}${meta ? `\n<p>${meta}</p>` : ""}`;
        },
      );

      // component-section.html
      html = html.replace(
        /\{\{<\s*component-section\s+([^>]*?)>\}\}([\s\S]*?)\{\{<\s*\/component-section\s*>\}\}/g,
        (_, attrStr, inner) => {
          const attrs = parseAttrs(attrStr);
          const fit = attrs["object-fit"] || "contain";
          const imgs = [attrs.image, attrs.image2]
            .filter(Boolean)
            .map(
              (src) =>
                `<img loading="lazy" style="margin: 0; max-width: 100%; height: auto; max-height: 16rem; width: auto; object-fit: ${escapeHtml(fit)};" src="${escapeHtml(resolveAsset(getAsset, src))}" />`,
            )
            .join("");
          return `<details class="cms-live-details component-section-wrapper" style="margin-bottom: 15px;" open><summary style="min-height: 1.5rem; font-family: 'Aspekta-600'; font-size: 1.5rem; display: flex; align-items: center; cursor: pointer;"><div>${escapeHtml(attrs.component || "")}</div><div style="margin-left: auto;"><span class="cms-plus-btn" style="background: #222222; height: 2.25rem; width: 2.25rem; border-radius: 1.125em; color: white; font-size: 1.5rem; display: inline-flex; align-items: center; justify-content: center;">−</span></div></summary><hr style="margin: 2px 0;" /><div style="display: flex; flex-direction: row; flex-wrap: wrap; gap: 15px; padding-top: 8px;"><div style="flex: 1; display: flex; flex-direction: column; min-width: 250px; max-width: 100%;"><p style="max-width: 60ch">${inner.trim()}</p></div>${imgs ? `<div style="flex: 1; display: flex; flex-direction: row; flex-wrap: wrap; gap: 10px; min-width: 250px; max-width: 100%; margin: 15px 0;">${imgs}</div>` : ""}</div></details>`;
        },
      );

      // collapsible-section-big.html
      html = html.replace(
        /\{\{<\s*collapsible-section-big\s+([^>]*?)>\}\}([\s\S]*?)\{\{<\s*\/collapsible-section-big\s*>\}\}/g,
        (_, attrStr, inner) => {
          const { name = "Section" } = parseAttrs(attrStr);
          return `<details class="cms-live-details details-big-wrapper" style="background: #171717; border-radius: 12px; overflow: hidden; margin-bottom: 8px;" open><summary class="summary-big" style="background: #171717; padding: 12px; display: flex; align-items: center; cursor: pointer; font-family: 'Aspekta-600'; font-size: 1.8rem; min-height: 1.8rem;"><div style="flex-grow: 1;">${escapeHtml(name)}</div><div style="margin-left: auto;"><span style="background: #222222; height: 2.25rem; width: 2.25rem; border-radius: 1.125em; color: white; font-size: 1.5rem; display: inline-flex; align-items: center; justify-content: center;">−</span></div></summary><div style="min-height: 20px; padding: 12px; padding-top: 0;">${inner.trim()}</div></details>`;
        },
      );

      // collapsible-section-small.html
      html = html.replace(
        /\{\{<\s*collapsible-section-small\s+([^>]*?)>\}\}([\s\S]*?)\{\{<\s*\/collapsible-section-small\s*>\}\}/g,
        (_, attrStr, inner) => {
          const { name = "Section" } = parseAttrs(attrStr);
          return `<details class="cms-live-details details-small-wrapper" style="background: #292929; border-radius: 16px; overflow: hidden; margin-bottom: 8px;" open><summary class="summary-small" style="padding: 8px 12px; display: flex; align-items: center; cursor: pointer; font-family: 'Aspekta-600'; font-size: 1.5rem; min-height: 1.5rem;"><div style="flex-grow: 1;">${escapeHtml(name)}</div><div style="margin-left: auto;"><span style="background: #222222; height: 2rem; width: 2rem; border-radius: 1em; color: white; font-size: 1.2rem; display: inline-flex; align-items: center; justify-content: center;">−</span></div></summary><div style="min-height: 20px; padding: 8px 12px; padding-top: 0;">${inner.trim()}</div></details>`;
        },
      );

      // boxed-collapsible.html
      html = html.replace(
        /\{\{<\s*boxed-collapsible\s+([^>]*?)>\}\}([\s\S]*?)\{\{<\s*\/boxed-collapsible\s*>\}\}/g,
        (_, attrStr, inner) => {
          const attrs = parseAttrs(attrStr);
          return `<div class="boxed-collapsible"><details open><summary><span class="indicator"></span> ${escapeHtml(attrs.summary || attrs.title || attrs.name || "Section")}</summary>${inner.trim()}</details></div>`;
        },
      );

      // image_row.html
      html = html.replace(
        /\{\{<\s*image_row([^>]*)>\}\}([\s\S]*?)\{\{<\s*\/image_row\s*>\}\}/g,
        (_, attrStr, inner) => {
          const { margin } = parseAttrs(attrStr);
          return `<div class="image-row" style="display: flex; align-items: center; padding: 5px 0;${margin ? ` margin: ${escapeHtml(margin)};` : ""}">${inner}</div>`;
        },
      );

      // flexbox.html
      html = html.replace(
        /\{\{<\s*flexbox([^>]*)>\}\}([\s\S]*?)\{\{<\s*\/flexbox\s*>\}\}/g,
        (_, attrStr, inner) => {
          const attrs = parseAttrs(attrStr);
          return `<div style="display: flex; flex-wrap: ${escapeHtml(attrs.wrap || "wrap")}; gap: ${escapeHtml(attrs.gap || "15px")}; justify-content: ${escapeHtml(attrs.justify || "flex-start")}; align-items: ${escapeHtml(attrs.align || "stretch")};">${inner}</div>`;
        },
      );

      // grid.html
      html = html.replace(
        /\{\{<\s*grid([^>]*)>\}\}([\s\S]*?)\{\{<\s*\/grid\s*>\}\}/g,
        (_, attrStr, inner) => {
          const attrs = parseAttrs(attrStr);
          return `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(${escapeHtml(attrs.min || "275px")}, ${escapeHtml(attrs.max || "1fr")})); gap: 15px;">${inner}</div>`;
        },
      );

      // max-width.html
      html = html.replace(
        /\{\{<\s*max-width([^>]*)>\}\}([\s\S]*?)\{\{<\s*\/max-width\s*>\}\}/g,
        (_, attrStr, inner) => {
          const { max = "1000px" } = parseAttrs(attrStr);
          return `<div style="margin: 0 auto; max-width: ${escapeHtml(max)};">${inner}</div>`;
        },
      );

      if (html === prev) break;
    }

    // Unclosed max-width / layout wrappers (some pages omit the closing tag)
    html = html.replace(/\{\{<\s*max-width([^>]*)>\}\}/g, (_, attrStr) => {
      const { max = "1000px" } = parseAttrs(attrStr);
      return `<div style="margin: 0 auto; max-width: ${escapeHtml(max)};">`;
    });
    html = html.replace(/\{\{<\s*\/(?:max-width|flexbox|grid|div|p)\s*>\}\}/g, "</div>");

    // Self-closing / single shortcodes
    html = html.replace(/\{\{<\s*([a-zA-Z0-9_-]+)([^>]*?)>\}\}/g, (_, name, attrStr) => {
      const attrs = parseAttrs(attrStr);
      if (name === "specs") return renderSpecsHtml(data.specs);
      if (name === "highlights") return renderHighlightsHtml(data.highlights);
      if (name === "faq") return renderFaqHtml(data.faq);
      if (name === "separator-with-text") {
        return `<span class="line"><h5>${escapeHtml(attrs.text || "")}</h5></span>`;
      }
      if (name === "separator") {
        return `<div style="height: ${escapeHtml(attrs.height || "1px")}; background-color: ${escapeHtml(attrs.color || "#aaa")}; margin: ${escapeHtml(attrs.margin || "1em 0")};"></div>`;
      }
      if (name === "subsystem") {
        return `<h5 style="color: #da291c">${escapeHtml(attrs.name || "Subsystem")}</h5>`;
      }
      if (name === "available-roles") {
        return '<h6 style="font-size: 26px">Available <span style="color: #da291c">Roles</span>:</h6>';
      }
      if (name === "logotype" && attrs.logo) {
        return `<div style="flex: 1; display: flex; flex-direction: column; min-width: 300px; max-width: 100%;"><hr style="margin: 5px 0;"><div style="display: flex;"><div style="flex: 0.5;"></div><div style="text-align: right; height: max-content;"><img loading="lazy" style="max-height: 18rem; max-width: 100%;" src="${escapeHtml(resolveAsset(getAsset, attrs.logo))}" alt="" /></div></div></div>`;
      }
      if (name === "image_in_row" && attrs.src) {
        return `<div class="image_in_row" style="flex: 1; min-width: 0; overflow: hidden; aspect-ratio: 4/3;"><img loading="lazy" src="${escapeHtml(resolveAsset(getAsset, attrs.src))}" alt="${escapeHtml(attrs.alt || "Image")}" style="width: 100%; height: 100%; object-fit: cover; display: block;"></div>`;
      }
      if (name === "number_in_row") {
        return `<div style="flex: 0 0 auto; padding: 0 12px; display: flex; flex-direction: column; justify-content: center; white-space: nowrap; align-self: stretch;"><h3 class="zero-margin number-row-target">${escapeHtml(attrs.value || "")}</h3><p style="margin: 0">${escapeHtml(attrs.unit || "")}</p></div>`;
      }
      if (name === "card") {
        const bg = resolveAsset(getAsset, attrs.image);
        return `<a href="${escapeHtml(attrs.link || "#")}" class="card" onclick="return false;"><div class="card-bg" style="background-image: url('${escapeHtml(bg)}');"></div><div class="card-overlay"></div><div class="card-text"><h3 class="card-title">${escapeHtml(attrs.title || "")}</h3>${attrs.description ? `<p class="card-desc">${escapeHtml(attrs.description)}</p>` : ""}</div></a>`;
      }
      if (name === "video" && attrs.src) {
        return `<div style="max-width: 800px; width: 100%; margin: 16px auto; aspect-ratio: 16/9; position: relative;"><video controls${attrs.poster ? ` poster="${escapeHtml(resolveAsset(getAsset, attrs.poster))}"` : ""} style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border-radius: 15px; object-fit: cover;"><source src="${escapeHtml(resolveAsset(getAsset, attrs.src))}" type="video/mp4"></video></div>`;
      }
      if (name === "pdf-report") {
        const title = attrs.title || "PDF Report";
        const size = attrs.size ? ` (${attrs.size})` : "";
        return `<div class="cms-placeholder">📄 PDF Reader: <strong>${escapeHtml(title)}</strong>${escapeHtml(size)}</div>`;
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

    // Wrap plain text paragraphs separated by blank lines (skipping HTML blocks)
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
  // Page / Project / Post Preview Template (matches partials/header.html)
  // =========================================================================
  const PagePreview = createClass({
    render() {
      const { entry, getAsset } = this.props;
      const rawData = entry.get("data");
      const data = rawData ? rawData.toJS() : {};
      const collection = entry.get("collection");

      const bgUrl = resolveAsset(getAsset, data.header_background);
      const headerTitle = data.header_title || data.title || "EPFL ROCKET TEAM";
      const headerText = (data.header_text || "").replace(/\u200e/g, "").trim();
      const cta = data.callToAction;
      const hasCta = cta && (cta.text || cta.action);
      const bodyPadding = data.padding || "30px";
      const bodyHtml = renderBodyHtml(data.body, data, getAsset);

      return h(
        "div",
        { className: "cms-live-page" },
        h(
          "header",
          { className: "header cms-preview-header", "data-key-path": "header_background" },
          bgUrl &&
            h("div", {
              className: "background-image",
              style: { backgroundImage: `url("${bgUrl}")` },
            }),
          h("div", { className: "background-overlay" }),
          h(
            "div",
            { className: "header-content-wrapper" },
            h(
              "div",
              { className: "header-content-flex-container" },
              h(
                "div",
                { className: "header-content-left" },
                data.subtitle &&
                  h("h2", { className: "header-subtitle", "data-key-path": "subtitle" }, data.subtitle),
                h(
                  "div",
                  { className: "header-title-container" },
                  h("hr", { className: "header-title-hr" }),
                  h("div", { className: "header-title-spacer" }),
                  h(
                    "h1",
                    {
                      className: "header-title",
                      "data-key-path": data.header_title ? "header_title" : "title",
                    },
                    headerTitle,
                  ),
                ),
                headerText &&
                  h(
                    "div",
                    { className: "header-text-container" },
                    h("p", { className: "header-text", "data-key-path": "header_text" }, headerText),
                  ),
                collection === "posts" &&
                  (data.date || data.author) &&
                  h(
                    "div",
                    { className: "cms-post-meta" },
                    data.date ? String(data.date).slice(0, 10) : "",
                    data.date && data.author ? " · " : "",
                    data.author || "",
                  ),
              ),
              hasCta &&
                h(
                  "div",
                  { className: "call-to-action", "data-key-path": "callToAction" },
                  h(
                    "div",
                    { className: "call-to-action-content" },
                    cta.text || "",
                    cta.action &&
                      h(
                        "div",
                        { className: "call-to-action-button-container" },
                        h(
                          "a",
                          {
                            className: "callToActionButton",
                            href: cta.link || "/join-us/",
                            onClick: (e) => e.preventDefault(),
                          },
                          cta.action,
                          h("img", { src: "/icons/left-arrow.svg", alt: "", className: "button-icon" }),
                        ),
                      ),
                  ),
                ),
            ),
          ),
        ),
        bodyHtml &&
          h("main", {
            className: "cms-live-body",
            style: { padding: bodyPadding },
            "data-key-path": "body",
            dangerouslySetInnerHTML: { __html: bodyHtml },
          }),
      );
    },
  });

  const ContactEmailPreview = createClass({
    render() {
      return safeRender(() => {
        const raw = this.props.entry?.get("data");
        const data = raw && typeof raw.toJS === "function" ? raw.toJS() : raw || {};
        const sample = {
          name: "Alex Morgan",
          email: "alex@example.com",
          message: "Hello,\n\nI would like to know more about EPFL Rocket Team.\n\nThank you!",
        };
        const template = typeof data.team_body === "string"
          ? data.team_body
          : "Name: {name}\nEmail: {email}\n\n{message}";
        const missing = ["name", "email", "message"].filter((key) => !template.includes(`{${key}}`));
        const teamBody = template.replace(/\{(name|email|message)\}/g, (_, key) => sample[key]);
        const emailCard = (title, to, replyTo, subject, body, subjectPath, bodyPath) =>
          h(
            "section",
            { className: "cms-email-card" },
            h("div", { className: "cms-email-card-label" }, title),
            h(
              "div",
              { className: "cms-email-content" },
              h("div", { className: "cms-email-subject", "data-key-path": subjectPath }, subject || "(No subject)"),
              h("div", { className: "cms-email-meta" },
                h("div", null, h("span", null, "From"), "Verified sender (Cloudflare)"),
                h("div", null, h("span", null, "To"), to),
                h("div", null, h("span", null, "Reply to"), replyTo),
              ),
              h("div", { className: "cms-email-body", "data-key-path": bodyPath }, body),
            ),
          );

        return h(
          "div",
          { className: "cms-email-preview" },
          h("div", { className: "cms-email-eyebrow" }, "CONTACT FORM"),
          h("h1", null, "Email previews"),
          h("p", { className: "cms-email-intro" }, "Example details are shown below. Emails are sent as plain text."),
          !data.worker_enabled &&
            h("p", { className: "cms-email-note" }, "The new contact Worker is disabled."),
          missing.length > 0 &&
            h("p", { className: "cms-email-warning", "data-key-path": "team_body" },
              `Team message must include: ${missing.map((key) => `{${key}}`).join(", ")}`),
          emailCard("TEAM NOTIFICATION", data.recipient || "(No recipient)", sample.email,
            data.team_subject, teamBody, "team_subject", "team_body"),
          emailCard("VISITOR ACKNOWLEDGEMENT", sample.email, data.recipient || "(No recipient)",
            data.acknowledgement_subject, data.acknowledgement_body || "",
            "acknowledgement_subject", "acknowledgement_body"),
        );
      });
    },
  });

  // =========================================================================
  // Board Members Preview Template (exact markup from shortcodes/board.html)
  // =========================================================================
  const BoardPreview = createClass({
    render() {
      const { entry, getAsset } = this.props;
      const raw = entry.get("data")?.toJS();
      const members = Array.isArray(raw) ? raw : Array.isArray(raw?.members) ? raw.members : [];

      return h(
        "div",
        { className: "board-container" },
        members.map((m, idx) => {
          const imgUrl = resolveAsset(getAsset, m.image);
          return h(
            "div",
            { className: "board-item", key: idx, "data-key-path": `members.${idx}` },
            h(
              "div",
              { className: "image-container" },
              h("div", {
                style: { background: "#121212", width: "100%", height: "100%", position: "absolute" },
              }),
              imgUrl &&
                h("img", {
                  loading: "lazy",
                  src: imgUrl,
                  alt: m.name || "",
                  style: {
                    width: "100%",
                    height: "100%",
                    position: "absolute",
                    objectFit: m.object_fit || "cover",
                    objectPosition: `${m.object_position || "50%"} center`,
                  },
                }),
            ),
            h(
              "div",
              { className: "info-container" },
              h("div", { className: "info-title" }, m.name || "Unnamed"),
              h("div", { className: "info-divider" }),
              h("div", { className: "info-subtitle" }, m.position || ""),
              h(
                "div",
                { style: { display: "flex" } },
                m.linkedin &&
                  h(
                    "a",
                    { href: m.linkedin, target: "_blank", rel: "noopener" },
                    h("img", { className: "linkedin-icon", src: "/icons/LinkedIn.svg", alt: "LinkedIn" }),
                  ),
                m.email &&
                  h(
                    "a",
                    { href: `mailto:${m.email}` },
                    h("img", { className: "mail-icon", src: "/icons/mail.svg", alt: "Email" }),
                  ),
              ),
            ),
          );
        }),
      );
    },
  });

  // =========================================================================
  // Sponsors Preview Template (exact markup from shortcodes/sponsor-tier.html)
  // =========================================================================
  const SponsorsPreview = createClass({
    render() {
      const { entry, getAsset } = this.props;
      const raw = entry.get("data");
      const data = raw ? raw.toJS() : {};
      const tiers = ["prestige", "gold", "silver", "bronze", "support"];

      return h(
        "div",
        { className: "cms-sponsors-preview" },
        tiers.map((tierKey) => {
          const tier = data[tierKey];
          if (!tier) return null;
          const items = Array.isArray(tier.sponsors) ? tier.sponsors : [];
          return h(
            "div",
            { className: `${tierKey}-box`, key: tierKey, "data-key-path": tierKey },
            h("span", { className: `${tierKey}-label` }, tier.label || tierKey.toUpperCase()),
            h(
              "div",
              { className: `${tierKey}-sponsors` },
              items.map((s, idx) => {
                const logoUrl = resolveAsset(getAsset, s.image);
                return h(
                  "a",
                  {
                    className: `${tierKey}-sponsor sponsor-logo-card`,
                    key: idx,
                    href: s.link || "#",
                    target: "_blank",
                    rel: "noopener noreferrer",
                    onClick: (e) => e.preventDefault(),
                    "data-key-path": `${tierKey}.sponsors.${idx}`,
                    title: s.alt || "",
                  },
                  logoUrl ? h("img", { src: logoUrl, alt: s.alt || "" }) : h("span", {}, s.alt || "No logo"),
                );
              }),
            ),
          );
        }),
      );
    },
  });

  // =========================================================================
  // Semester Projects Preview Template (matches semester-projects-list.html)
  // =========================================================================
  const SemesterProjectsPreview = createClass({
    render() {
      return safeRender(() => {
        const { entry } = this.props;
        const raw = entry?.get("data");
        const data = raw && typeof raw.toJS === "function" ? raw.toJS() : raw || {};
        const subsystems = Array.isArray(data.subsystems) ? data.subsystems : [];

        return h(
          "div",
          { style: { margin: "24px auto", maxWidth: "1000px", padding: "0 16px" } },
          h(
            "details",
            {
              className: "cms-live-details details-big-wrapper",
              open: true,
              style: { background: "#171717", borderRadius: "12px", overflow: "hidden", marginBottom: "8px" },
            },
            h(
              "summary",
              {
                className: "summary-big",
                "data-key-path": "title",
                style: {
                  background: "#171717",
                  padding: "12px",
                  display: "flex",
                  alignItems: "center",
                  cursor: "pointer",
                  fontFamily: "'Aspekta-600'",
                  fontSize: "1.8rem",
                  minHeight: "1.8rem",
                },
              },
              h("div", { style: { flexGrow: 1 } }, data.title || "SEMESTER PROJECTS"),
              h(
                "div",
                { style: { marginLeft: "auto" } },
                h(
                  "span",
                  {
                    style: {
                      background: "#222222",
                      height: "2.25rem",
                      width: "2.25rem",
                      borderRadius: "1.125em",
                      color: "white",
                      fontSize: "1.5rem",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    },
                  },
                  "−",
                ),
              ),
            ),
            h(
              "div",
              { style: { minHeight: "20px", padding: "12px", paddingTop: 0 } },
              data.intro && h("p", { "data-key-path": "intro" }, data.intro),
              subsystems.map((sub, sIdx) => {
                const s = sub || {};
                const projects = Array.isArray(s.projects) ? s.projects : [];
                return h(
                  "details",
                  {
                    key: sIdx,
                    className: "cms-live-details details-small-wrapper",
                    open: true,
                    "data-key-path": `subsystems.${sIdx}`,
                    style: {
                      background: "#292929",
                      borderRadius: "16px",
                      overflow: "hidden",
                      marginBottom: "8px",
                    },
                  },
                  h(
                    "summary",
                    {
                      className: "summary-small",
                      style: {
                        padding: "8px 12px",
                        display: "flex",
                        alignItems: "center",
                        cursor: "pointer",
                        fontFamily: "'Aspekta-600'",
                        fontSize: "1.5rem",
                        minHeight: "1.5rem",
                      },
                    },
                    h("div", { style: { flexGrow: 1 } }, s.name || "Unnamed Subsystem"),
                    h(
                      "div",
                      { style: { marginLeft: "auto" } },
                      h(
                        "span",
                        {
                          style: {
                            background: "#222222",
                            height: "2rem",
                            width: "2rem",
                            borderRadius: "1em",
                            color: "white",
                            fontSize: "1.2rem",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                          },
                        },
                        "−",
                      ),
                    ),
                  ),
                  h(
                    "div",
                    { style: { minHeight: "20px", padding: "8px 12px", paddingTop: 0 } },
                    projects.map((proj, pIdx) => {
                      const p = proj || {};
                      const prof = String(p.professor || "");
                      const profLabel = prof.includes(",") || prof.includes(" and ") ? "Professors" : "Professor";
                      return h(
                        "div",
                        { key: pIdx, "data-key-path": `subsystems.${sIdx}.projects.${pIdx}` },
                        h("h5", {}, p.name || "Untitled Project"),
                        p.description && h("p", {}, p.description),
                        h(
                          "p",
                          {},
                          prof && h("span", {}, h("b", {}, `${profLabel}:`), ` ${prof}`, h("br", {})),
                          p.skills && h("span", {}, h("b", {}, "Skills:"), ` ${p.skills}`),
                          p.credits && h("span", {}, p.skills ? h("br", {}) : null, h("b", {}, "Credits:"), ` ${p.credits}`),
                        ),
                      );
                    }),
                  ),
                );
              }),
            ),
          ),
        );
      });
    },
  });

  // =========================================================================
  // Open Positions Preview Template (matches open-positions-list.html 1:1)
  // =========================================================================
  const renderRoleCard = (role, keyPath, applyEmail, idx) => {
    const r = role || {};
    const reqs = Array.isArray(r.requirements) ? r.requirements : [];
    return h(
      "details",
      { className: "cms-live-details op-role-card", open: true, key: idx, "data-key-path": keyPath },
      h(
        "summary",
        { className: "op-role-header" },
        h("span", { className: "op-role-title" }, r.title || "Untitled Role"),
        h("span", { className: "op-toggle-icon op-toggle-icon--sm" }, "−"),
      ),
      h(
        "div",
        { className: "op-role-body" },
        r.description && h("p", { className: "op-role-desc" }, r.description),
        reqs.map((req, rIdx) => {
          const rq = req || {};
          return h(
            "div",
            { className: "op-req-box", key: rIdx },
            h("strong", {}, `${rq.label || "Requirements"}:`),
            ` ${rq.text || ""}`,
          );
        }),
        h(
          "a",
          {
            className: "op-apply-btn",
            href: `mailto:${applyEmail}`,
            onClick: (e) => e.preventDefault(),
          },
          "Apply for this role →",
        ),
      ),
    );
  };

  const OpenPositionsPreview = createClass({
    getInitialState() {
      return { activeGroup: "all" };
    },
    render() {
      return safeRender(() => {
        const { entry } = this.props;
        const activeGroup = this.state?.activeGroup || "all";
        const raw = entry?.get("data");
        const data = raw && typeof raw.toJS === "function" ? raw.toJS() : raw || {};
        const applyEmail = data.apply_email || "info@epflrocketteam.ch";
        const groups = Array.isArray(data.groups) ? data.groups : [];

        const countRoles = (g) => {
          if (!g) return 0;
          let total = Array.isArray(g.roles) ? g.roles.length : 0;
          if (Array.isArray(g.subsystems)) {
            g.subsystems.forEach((s) => {
              total += Array.isArray(s?.roles) ? s.roles.length : 0;
            });
          }
          return total;
        };

        return h(
          "div",
          { className: "op-board", style: { margin: "24px auto", maxWidth: "1000px", padding: "0 16px" } },
          h(
            "div",
            { className: "op-filter-bar" },
            h(
              "button",
              {
                type: "button",
                className: `op-filter-pill${activeGroup === "all" ? " is-active" : ""}`,
                onClick: () => this.setState({ activeGroup: "all" }),
              },
              "All",
            ),
            groups.map((g, gIdx) => {
              const grp = g || {};
              const c = countRoles(grp);
              const id = `group-${gIdx}`;
              return h(
                "button",
                {
                  type: "button",
                  className: `op-filter-pill${activeGroup === id ? " is-active" : ""}`,
                  key: gIdx,
                  onClick: () => this.setState({ activeGroup: id }),
                },
                h("span", {}, grp.name || "Category"),
                c > 0 && h("span", { className: "op-pill-count" }, String(c)),
              );
            }),
          ),
          h(
            "div",
            { className: "op-groups" },
            groups.map((g, gIdx) => {
              const id = `group-${gIdx}`;
              if (activeGroup !== "all" && activeGroup !== id) return null;
              const grp = g || {};
              const directRoles = Array.isArray(grp.roles) ? grp.roles : [];
              const subsystems = Array.isArray(grp.subsystems) ? grp.subsystems : [];
              const count = countRoles(grp);
              const defaultOpen = count > 0 || (subsystems.length === 0 && Boolean(grp.description));

              return h(
                "details",
                {
                  className: "cms-live-details op-group-card",
                  open: defaultOpen,
                  key: gIdx,
                  "data-key-path": `groups.${gIdx}`,
                },
                h(
                  "summary",
                  { className: "op-group-header" },
                  h(
                    "div",
                    { className: "op-group-title-wrap" },
                    h("h3", { className: "op-group-title" }, grp.name || "Unnamed Category"),
                    count > 0
                      ? h(
                          "span",
                          { className: "op-badge op-badge--open" },
                          `${count} open ${count === 1 ? "role" : "roles"}`,
                        )
                      : subsystems.length > 0
                        ? h("span", { className: "op-badge op-badge--closed" }, "No open roles this semester")
                        : h("span", { className: "op-badge op-badge--info" }, "Annual recruitment"),
                  ),
                  h("span", { className: "op-toggle-icon" }, defaultOpen ? "−" : "+"),
                ),
                h(
                  "div",
                  { className: "op-group-body" },
                  grp.description && h("div", { className: "op-group-desc" }, h("p", {}, grp.description)),
                  directRoles.length > 0 &&
                    h(
                      "div",
                      { className: "op-roles-grid" },
                      directRoles.map((r, rIdx) =>
                        renderRoleCard(r, `groups.${gIdx}.roles.${rIdx}`, applyEmail, rIdx),
                      ),
                    ),
                  subsystems.length > 0 &&
                    h(
                      "div",
                      { className: "op-subsystems-grid" },
                      subsystems.map((sub, sIdx) => {
                        const s = sub || {};
                        const subRoles = Array.isArray(s.roles) ? s.roles : [];
                        const subCount = subRoles.length;
                        return h(
                          "details",
                          {
                            className: `cms-live-details op-subsystem-card${subCount > 0 ? " op-subsystem-card--has-roles" : ""}`,
                            open: subCount > 0,
                            key: sIdx,
                            "data-key-path": `groups.${gIdx}.subsystems.${sIdx}`,
                          },
                          h(
                            "summary",
                            { className: "op-subsystem-header" },
                            h(
                              "div",
                              { className: "op-subsystem-title-wrap" },
                              h("span", { className: "op-subsystem-title" }, s.name || "Subsystem"),
                              subCount > 0
                                ? h("span", { className: "op-badge op-badge--open" }, `${subCount} open`)
                                : h("span", { className: "op-badge op-badge--closed" }, "Closed"),
                            ),
                            h(
                              "span",
                              { className: "op-toggle-icon op-toggle-icon--sm" },
                              subCount > 0 ? "−" : "+",
                            ),
                          ),
                          h(
                            "div",
                            { className: "op-subsystem-body" },
                            s.description && h("p", { className: "op-subsystem-desc" }, s.description),
                            subCount > 0
                              ? h(
                                  "div",
                                  { className: "op-subsystem-roles" },
                                  subRoles.map((r, rIdx) =>
                                    renderRoleCard(
                                      r,
                                      `groups.${gIdx}.subsystems.${sIdx}.roles.${rIdx}`,
                                      applyEmail,
                                      rIdx,
                                    ),
                                  ),
                                )
                              : h("p", { className: "op-empty-note" }, "No open roles for this semester."),
                          ),
                        );
                      }),
                    ),
                ),
              );
            }),
          ),
        );
      });
    },
  });

  // =========================================================================
  // Homepage Projects Preview Template (matches shortcodes/our-projects.html)
  // =========================================================================
  const HomepageProjectsPreview = createClass({
    getInitialState() {
      return { selected: 0 };
    },
    render() {
      return safeRender(() => {
        const { entry, getAsset } = this.props;
        const raw = entry?.get("data");
        const data = raw && typeof raw.toJS === "function" ? raw.toJS() : raw || {};
        const projects = Array.isArray(data.projects) ? data.projects : [];
        const selected = Math.min(this.state?.selected || 0, Math.max(projects.length - 1, 0));
        const activeProj = projects[selected] || {};
        const imgUrl = resolveAsset(getAsset, activeProj.image);

        return h(
          "div",
          { className: "main", style: { padding: "30px", margin: 0, overflow: "hidden" } },
          h("div", { className: "page" }, "our projects"),
          h("h2", { className: "zero-margin", "data-key-path": "heading" }, data.heading || ""),
          h(
            "div",
            { id: "our-projects", style: { marginTop: "20px" } },
            h(
              "div",
              { className: "our-project-list" },
              projects.map((p, idx) => {
                const proj = p || {};
                const isSelected = idx === selected;
                return h(
                  "div",
                  {
                    key: idx,
                    className: isSelected ? "zero-margin highlighted-project" : "",
                    style: { cursor: "pointer" },
                    "data-key-path": `projects.${idx}`,
                    onClick: () => this.setState({ selected: idx }),
                  },
                  h(
                    "h3",
                    {
                      className: "zero-margin",
                      style: { fontFamily: "Aspekta", fontSize: "36px", color: isSelected ? "#fff" : "#808080" },
                    },
                    proj.name || "Untitled Project",
                  ),
                  h("p", { className: "zero-margin" }, proj.description || ""),
                );
              }),
            ),
            h(
              "div",
              { className: "our-project-images", style: { position: "relative" } },
              imgUrl && h("img", { id: "project-image", src: imgUrl, alt: activeProj.name || "" }),
              activeProj.use_3d_model &&
                h(
                  "div",
                  { className: "cms-placeholder", style: { marginTop: "8px" } },
                  "🚀 Interactive 3D Firehorn II model enabled on live site",
                ),
            ),
          ),
          data.button_text &&
            h(
              "a",
              {
                href: data.button_link || "/projects/",
                className: "button-right right-align gray-button",
                style: { display: "inline-block" },
                onClick: (e) => e.preventDefault(),
              },
              data.button_text,
            ),
        );
      });
    },
  });

  // =========================================================================
  // Testimonials Preview Template (matches shortcodes/testimonials.html)
  // =========================================================================
  const TestimonialsPreview = createClass({
    render() {
      return safeRender(() => {
        const { entry, getAsset } = this.props;
        const raw = entry?.get("data");
        const js = raw && typeof raw.toJS === "function" ? raw.toJS() : raw;
        const items = Array.isArray(js) ? js : Array.isArray(js?.items) ? js.items : [];

        return h(
          "div",
          { className: "main", style: { padding: "24px 30px" } },
          h("div", { className: "page zero-margin", style: { marginBottom: "20px" } }, "testimonials"),
          items.map((t, idx) => {
            const item = t || {};
            const imgUrl = resolveAsset(getAsset, item.image);
            return h(
              "div",
              {
                key: idx,
                className: "a-testimonial",
                "data-key-path": `items.${idx}`,
                style: {
                  maxWidth: "100ch",
                  marginBottom: "28px",
                  paddingBottom: "24px",
                  borderBottom: "1px solid #262626",
                },
              },
              h("div", { className: "testimonial-text" }, `“${item.quote || ""}”`),
              h(
                "div",
                { className: "testimonial-bio" },
                imgUrl && h("img", { src: imgUrl, alt: item.name || "" }),
                h(
                  "div",
                  { className: "testimonial-bio-text" },
                  h("h3", { style: { margin: 0 } }, item.name || "Unnamed"),
                  h("p", { style: { margin: 0 } }, item.role || ""),
                ),
              ),
            );
          }),
        );
      });
    },
  });

  // =========================================================================
  // Team Members Preview Template (matches shortcodes/team-directory.html)
  // =========================================================================
  const TeamMembersPreview = createClass({
    getInitialState() {
      return { activeIdx: 0 };
    },
    render() {
      return safeRender(() => {
        const { entry, getAsset } = this.props;
        const raw = entry?.get("data");
        const data = raw && typeof raw.toJS === "function" ? raw.toJS() : raw || {};
        const depts = Array.isArray(data.departments) ? data.departments : [];
        const activeIdx = Math.min(this.state?.activeIdx || 0, Math.max(depts.length - 1, 0));
        const activeDept = depts[activeIdx] || {};
        const subteams = Array.isArray(activeDept.subteams) ? activeDept.subteams : [];

        const deptCount = (d) =>
          (Array.isArray(d?.subteams) ? d.subteams : []).reduce(
            (sum, s) => sum + (Array.isArray(s?.members) ? s.members.length : 0),
            0,
          );

        const getInitials = (name) =>
          String(name || "")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => (p[0] || "").toUpperCase())
            .join("");

        return h(
          "section",
          { className: "team-directory" },
          h(
            "div",
            { className: "team-heading-block" },
            h(
              "h2",
              { className: "team-year-title", "data-key-path": "year" },
              "TEAM ",
              h("span", {}, data.year || "2027"),
            ),
          ),
          h(
            "div",
            { className: "team-shell" },
            h(
              "div",
              { className: "team-tabs" },
              depts.map((d, idx) => {
                const dept = d || {};
                return h(
                  "button",
                  {
                    key: idx,
                    type: "button",
                    className: `team-tab${idx === activeIdx ? " is-active" : ""}`,
                    onClick: () => this.setState({ activeIdx: idx }),
                  },
                  h("span", {}, dept.name || "Department"),
                  h("span", { className: "team-tab-count" }, String(deptCount(dept))),
                );
              }),
            ),
            h(
              "div",
              { className: "team-subteams", "data-key-path": `departments.${activeIdx}` },
              subteams.map((s, sIdx) => {
                const sub = s || {};
                const members = Array.isArray(sub.members) ? sub.members : [];
                return h(
                  "div",
                  { className: "team-subteam", key: sIdx, "data-key-path": `departments.${activeIdx}.subteams.${sIdx}` },
                  h(
                    "div",
                    { className: "team-subteam-header" },
                    h("h3", { className: "team-subteam-title" }, sub.name || "Subteam"),
                    h("span", { className: "team-subteam-count" }, String(members.length)),
                  ),
                  h(
                    "div",
                    { className: "team-members-grid" },
                    (() => {
                      const hasHead = members.some((x) => String(x?.role || "").toLowerCase().includes("head"));
                      return members.map((m, mIdx) => {
                        const mem = m || {};
                        const roleLower = String(mem.role || "").toLowerCase();
                        const isLead = hasHead
                          ? roleLower.includes("head")
                          : /(head|leader|president|officer|engineer|se -|manager|board)/.test(roleLower);
                        const imgUrl = resolveAsset(getAsset, mem.image);
                        return h(
                          "div",
                          {
                            key: mIdx,
                            className: `team-member-card${isLead ? " team-member-card--lead" : ""}`,
                            "data-key-path": `departments.${activeIdx}.subteams.${sIdx}.members.${mIdx}`,
                          },
                          imgUrl
                            ? h("img", { className: "team-avatar-img", src: imgUrl, alt: mem.name || "" })
                            : h("div", { className: "team-avatar" }, getInitials(mem.name)),
                          h(
                            "div",
                            { className: "team-member-meta" },
                            h("div", { className: "team-member-name" }, mem.name || "Unnamed"),
                            h(
                              "div",
                              { className: `team-member-role${isLead ? " team-member-role--lead" : ""}` },
                              mem.role || "",
                            ),
                          ),
                        );
                      });
                    })(),
                  ),
                );
              }),
            ),
          ),
        );
      });
    },
  });

  // Register for collections & standalone pages
  CMS.registerPreviewTemplate("projects", PagePreview);
  CMS.registerPreviewTemplate("posts", PagePreview);
  [
    "home",
    "about",
    "sponsors_page",
    "open_positions_page",
    "semester_projects_page",
    "gallery",
    "contact",
    "shop",
    "privacy_policy",
  ].forEach((fileName) => CMS.registerPreviewTemplate(fileName, PagePreview));

  CMS.registerPreviewTemplate("board_members", BoardPreview);
  CMS.registerPreviewTemplate("contact_email", ContactEmailPreview);
  CMS.registerPreviewTemplate("sponsors", SponsorsPreview);
  CMS.registerPreviewTemplate("semester_projects", SemesterProjectsPreview);
  CMS.registerPreviewTemplate("open_positions", OpenPositionsPreview);
  CMS.registerPreviewTemplate("homepage_projects", HomepageProjectsPreview);
  CMS.registerPreviewTemplate("testimonials", TestimonialsPreview);
  CMS.registerPreviewTemplate("team_members", TeamMembersPreview);
})();

