"use strict";

const themeRoot = document.documentElement;
const themeKey = "pattern-index-theme";
try {
  if (localStorage.getItem(themeKey) === "light") themeRoot.dataset.theme = "light";
} catch {
  // The current page can still change its theme.
}

document.addEventListener("DOMContentLoaded", () => {
  const button = document.querySelector("[data-theme-toggle]");
  const updateLabel = () => {
    const light = themeRoot.dataset.theme === "light";
    button.setAttribute("aria-pressed", String(light));
    button.textContent = light ? "Dark" : "Light";
    button.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
  };
  updateLabel();
  button.hidden = false;
  button.addEventListener("click", () => {
    themeRoot.dataset.theme = themeRoot.dataset.theme === "light" ? "dark" : "light";
    try {
      localStorage.setItem(themeKey, themeRoot.dataset.theme);
    } catch {
      // The preference remains active on this page.
    }
    updateLabel();
  });
});
