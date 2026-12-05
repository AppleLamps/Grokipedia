(function mountStars() {
  const root = document.getElementById("starfield");
  if (!root) return;
  const count = 28;
  for (let i = 0; i < count; i += 1) {
    const star = document.createElement("span");
    const size = Math.random() < 0.3 ? "star--md" : Math.random() < 0.15 ? "star--lg" : "";
    star.className = `star ${size}`.trim();
    star.style.left = `${Math.random() * 100}%`;
    star.style.top = `${Math.random() * 100}%`;
    star.style.animationDuration = `${3 + Math.random() * 3}s`;
    star.style.animationDelay = `${Math.random() * 3.5}s`;
    root.appendChild(star);
  }
})();