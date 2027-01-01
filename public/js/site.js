document.addEventListener("DOMContentLoaded", () => {
  // Mobile menu
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  if (toggle && nav) {
    const setOpen = (open) => {
      nav.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "×" : "☰";
    };
    toggle.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
    nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });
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
