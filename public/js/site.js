document.addEventListener("DOMContentLoaded", () => {
  // Mobile menu
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  if (toggle && nav) {
    const setOpen = (open) => {
      nav.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
      document.documentElement.classList.toggle("menu-open", open);
      // The menu covers the page, so the keyboard must not wander into what is behind it
      document.querySelectorAll("main, .site-footer, .whatsapp-float").forEach((part) => (part.inert = open));
    };
    toggle.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
    nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !nav.classList.contains("open")) return;
      setOpen(false);
      toggle.focus();
    });
    // Turning a tablet or widening the window brings back the normal menu
    window.matchMedia("(max-width: 800px)").addEventListener("change", () => setOpen(false));
  }

  // Header gets a solid background once the page scrolls
  const header = document.querySelector(".site-header");
  if (header) {
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // Reveal-on-scroll
  const revealables = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    revealables.forEach((el) => io.observe(el));
  } else {
    revealables.forEach((el) => el.classList.add("is-visible"));
  }

  // Numbers count up when they come into view. The final text is already in the page, so nothing is lost without this.
  const root = document.documentElement;
  const still =
    root.classList.contains("is-preview") ||
    root.dataset.motion === "off" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const countUp = (node) => {
    const text = node.textContent;
    const match = /\d[\d,]*(\.\d+)?/.exec(text);
    if (!match) return;
    const goal = Number(match[0].replace(/,/g, ""));
    const decimals = match[1] ? match[1].length - 1 : 0;
    const grouped = match[0].includes(",");
    const write = (number) => {
      const shown = grouped ? Math.round(number).toLocaleString(match[0].match(/,\d\d,/) ? "en-IN" : "en-US") : number.toFixed(decimals);
      node.textContent = text.slice(0, match.index) + shown + text.slice(match.index + match[0].length);
    };
    const begin = performance.now();
    const step = (now) => {
      const part = Math.min(1, Math.max(0, (now - begin) / 1400));
      if (part === 1) node.textContent = text;
      else {
        write(goal * (1 - (1 - part) ** 3));
        requestAnimationFrame(step);
      }
    };
    step(begin);
  };
  if (!still && "IntersectionObserver" in window) {
    const counter = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          counter.unobserve(entry.target);
          countUp(entry.target);
        }),
      { threshold: 0.6 },
    );
    document.querySelectorAll("[data-count]").forEach((node) => counter.observe(node));
  }

  // Before and after: a range input, so it works by mouse, touch and keyboard. Without JavaScript both photos are shown.
  document.querySelectorAll("[data-compare]").forEach((box) => {
    const range = box.querySelector("input");
    const move = () => box.style.setProperty("--at", `${range.value}%`);
    range.hidden = false;
    range.addEventListener("input", move);
    move();
    box.classList.add("ready");
  });

  // Picking a size shows its price on every card and adds it to the WhatsApp message
  document.querySelectorAll("[data-sizes]").forEach((picker) => {
    const cards = [...picker.parentElement.querySelectorAll(".price-card")].map((card) => {
      const price = card.querySelector(".price");
      const link = card.querySelector(".button");
      return { card, price, link, standard: [price.textContent, link?.href] };
    });
    const show = () => {
      const size = picker.querySelector("input:checked").value;
      cards.forEach(({ card, price, link, standard }) => {
        const row = [...card.querySelectorAll("[data-size]")].find((item) => item.dataset.size === size);
        price.textContent = row ? row.querySelector("dd").textContent : standard[0];
        if (link) link.href = row ? row.dataset.link : standard[1];
      });
    };
    cards.forEach(({ card }) => card.querySelectorAll(".size-prices").forEach((list) => (list.hidden = true)));
    picker.hidden = false;
    picker.addEventListener("change", show);
    show();
  });

  // The video player loads only after the visitor asks for it
  document.querySelectorAll("[data-player]").forEach((link) => {
    link.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      const player = document.createElement("iframe");
      const url = new URL(link.dataset.player);
      url.searchParams.set("autoplay", "1");
      player.src = url.href;
      player.title = link.textContent.trim();
      player.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
      player.className = "media-frame";
      link.replaceWith(player);
      player.focus();
    });
  });

  // A search result or link to one question opens it
  const openQuestion = () => {
    const target = document.getElementById(window.location.hash.slice(1));
    if (target && target.matches("details")) target.open = true;
  };
  openQuestion();
  window.addEventListener("hashchange", openQuestion);

  // Gallery lightbox
  const box = document.querySelector(".lightbox");
  if (box && typeof box.showModal === "function") {
    const img = box.querySelector("img");
    document.querySelectorAll("[data-lightbox]").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const thumb = link.querySelector("img");
        img.src = link.href;
        img.alt = thumb ? thumb.alt : "";
        box.showModal();
      });
    });
    box.addEventListener("click", (e) => {
      if (e.target === box || e.target === img) box.close();
    });
  }

  // Instant search. Without JavaScript the header link opens the /search page instead.
  const searchBox = document.querySelector(".search-dialog");
  const searchLink = document.querySelector(".search-open");
  if (searchBox && searchLink && typeof searchBox.showModal === "function") {
    const input = searchBox.querySelector("input");
    const list = searchBox.querySelector(".search-results");
    const status = searchBox.querySelector(".search-status");
    let timer;
    let request;

    const make = (tag, text, className) => {
      const node = document.createElement(tag);
      if (text) node.textContent = text;
      if (className) node.className = className;
      return node;
    };
    const show = (result) => {
      const link = make("a");
      link.href = result.url;
      if (result.photo) {
        const photo = make("img");
        photo.src = result.photo;
        photo.alt = "";
        photo.width = 72;
        photo.height = 50;
        link.append(photo);
      }
      const text = make("span", "", "search-text");
      text.append(make("small", result.kind), make("b", result.title), make("span", result.text));
      link.append(text);
      if (result.price) link.append(make("strong", result.price));
      link.addEventListener("click", () => searchBox.close());
      const item = make("li");
      item.append(link);
      return item;
    };
    const run = async () => {
      request?.abort(); // an older, slower answer must not replace a newer one
      const query = input.value.trim();
      if (!query) {
        list.replaceChildren();
        status.textContent = "";
        return;
      }
      request = new AbortController();
      try {
        const response = await fetch(`/search?q=${encodeURIComponent(query)}`, {
          headers: { accept: "application/json" },
          signal: request.signal,
        });
        if (!response.ok) throw new Error(response.status);
        const results = await response.json();
        list.replaceChildren(...results.map(show));
        status.textContent = results.length
          ? searchBox.dataset.count.replace("{count}", results.length)
          : searchBox.dataset.none;
      } catch (error) {
        if (error.name === "AbortError") return;
        list.replaceChildren();
        status.textContent = searchBox.dataset.error;
      }
    };

    searchLink.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      searchBox.showModal();
      input.select();
    });
    // Browsers use the first Escape to clear a search field; close straight away instead.
    input.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      searchBox.close();
    });
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(run, 180);
    });
    searchBox.querySelector(".search-close").addEventListener("click", () => searchBox.close());
    searchBox.addEventListener("click", (e) => {
      if (e.target === searchBox) searchBox.close();
    });
  }
});
