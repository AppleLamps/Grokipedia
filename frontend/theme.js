(function initTheme() {
  const html = document.documentElement;
  const stored = localStorage.getItem("theme");
  if (stored === "light") {
    html.classList.remove("dark");
  } else if (stored === "dark") {
    html.classList.add("dark");
  } else if (window.matchMedia("(prefers-color-scheme: light)").matches) {
    html.classList.remove("dark");
  } else {
    html.classList.add("dark");
  }

  const bar = document.querySelector('meta[name="theme-color"]');
  function syncBar() {
    if (!bar) return;
    bar.setAttribute(
      "content",
      html.classList.contains("dark") ? "#121212" : "#fafafa"
    );
  }
  syncBar();
  new MutationObserver(syncBar).observe(html, {
    attributes: true,
    attributeFilter: ["class"],
  });

  let switchTimer;
  function toggleTheme() {
    const isDark = html.classList.contains("dark");
    html.classList.add("theme-switching");
    if (isDark) {
      html.classList.remove("dark");
      localStorage.setItem("theme", "light");
    } else {
      html.classList.add("dark");
      localStorage.setItem("theme", "dark");
    }
    clearTimeout(switchTimer);
    switchTimer = setTimeout(() => html.classList.remove("theme-switching"), 60);
  }

  document.querySelectorAll(".theme-toggle").forEach((btn) => {
    btn.addEventListener("click", toggleTheme);
  });

  const header = document.getElementById("site-header");
  function onScroll() {
    if (!header) return;
    header.dataset.scrolled = window.scrollY > 8 ? "1" : "0";
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
})();