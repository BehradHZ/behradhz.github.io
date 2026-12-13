// A public, client-side portfolio easter egg, not an authentication boundary.
// Do not put private material behind this gate on GitHub Pages.
const form = document.querySelector("#unlock-form");
const password = document.querySelector("#password");
const status = document.querySelector("#unlock-status");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const accepted = password.value === "2006";
  password.value = "";
  if (accepted) {
    document.querySelector("#unlock-title").textContent = "Unlocked.";
    document.querySelector("#unlock-description").textContent = "The project is coming soon. Stay tuned.";
    form.hidden = true;
  } else {
    status.textContent = "Incorrect password. Try again.";
    status.hidden = false;
    password.focus();
  }
});
